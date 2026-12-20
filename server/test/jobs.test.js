import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/server.js";
import { User } from "../src/models/user.model.js";
import { Medicine } from "../src/models/medicine.model.js";
import { Order } from "../src/models/order.model.js";
import { expireStaleOrders } from "../src/jobs/expireStaleOrders.js";

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

afterEach(async () => {
  delete process.env.CRON_SECRET;
  await Promise.all([User.deleteMany({}), Medicine.deleteMany({}), Order.deleteMany({})]);
});

const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000);

const makeUser = (email) => User.create({ email, name: email.split("@")[0] });

const makeMedicine = (sellerId, extra = {}) =>
  Medicine.create({ sellerId, image: "https://example.invalid/m.jpg", price: 100, stock: 1, status: "listed", ...extra });

// Mongoose sets createdAt itself, so the age is written straight to the collection afterwards.
const makeOrder = async (buyerId, sellerId, medicineId, ageMinutes, extra = {}) => {
  const order = await Order.create({
    buyerId,
    sellerId,
    orderItems: [{ medicineId, price: 100, quantity: 1 }],
    amount: 100,
    status: "pending",
    statusHistory: [{ status: "pending", by: "system" }],
    ...extra,
  });
  await Order.collection.updateOne({ _id: order._id }, { $set: { createdAt: minutesAgo(ageMinutes) } });
  return order;
};

describe("expireStaleOrders", () => {
  it("cancels unpaid orders older than 30 minutes and frees the buyer's reservations", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: buyer._id, reservedUntil: minutesAgo(5) });
    const order = await makeOrder(buyer._id, seller._id, med._id, 35);

    expect(await expireStaleOrders()).toBe(1);

    const [o, m] = await Promise.all([Order.findById(order._id), Medicine.findById(med._id)]);
    expect(o.status).toBe("cancelled");
    expect(o.statusHistory.at(-1).status).toBe("cancelled");
    expect(o.statusHistory.at(-1).by).toBe("system");
    expect(m.status).toBe("listed");
    expect(m.reservedBy).toBeUndefined();
    expect(m.reservedUntil).toBeUndefined();
  });

  it("leaves recent, paid and already-cancelled orders alone", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const [m1, m2, m3] = await Promise.all([makeMedicine(seller._id), makeMedicine(seller._id), makeMedicine(seller._id)]);
    const recent = await makeOrder(buyer._id, seller._id, m1._id, 10);
    const paid = await makeOrder(buyer._id, seller._id, m2._id, 60, { status: "paid", paymentStatus: "completed" });
    const cancelled = await makeOrder(buyer._id, seller._id, m3._id, 60, { status: "cancelled" });

    expect(await expireStaleOrders()).toBe(0);

    expect((await Order.findById(recent._id)).status).toBe("pending");
    expect((await Order.findById(paid._id)).status).toBe("paid");
    expect((await Order.findById(cancelled._id)).statusHistory).toHaveLength(1);
  });

  it("does not clear a reservation that another buyer now holds", async () => {
    const [seller, buyer, other] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io"), makeUser("o@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: other._id, reservedUntil: new Date(Date.now() + 60_000) });
    await makeOrder(buyer._id, seller._id, med._id, 45);

    expect(await expireStaleOrders()).toBe(1);

    expect((await Medicine.findById(med._id)).reservedBy.toString()).toBe(other._id.toString());
  });
});

describe("POST /api/v1/internal/jobs/expire-orders", () => {
  const url = "/api/v1/internal/jobs/expire-orders";

  it("returns 503 when CRON_SECRET is not configured", async () => {
    const res = await request(app).post(url).set("x-cron-secret", "anything");
    expect(res.status).toBe(503);
  });

  it("returns 401 when the header is missing or wrong", async () => {
    process.env.CRON_SECRET = "s3cret-value";
    expect((await request(app).post(url)).status).toBe(401);
    expect((await request(app).post(url).set("x-cron-secret", "wrong")).status).toBe(401);
  });

  it("runs the job with the right secret and reports the count", async () => {
    process.env.CRON_SECRET = "s3cret-value";
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: buyer._id, reservedUntil: minutesAgo(1) });
    const order = await makeOrder(buyer._id, seller._id, med._id, 40);

    const res = await request(app).post(url).set("x-cron-secret", "s3cret-value");

    expect(res.status).toBe(200);
    expect(res.body.data.cancelled).toBe(1);
    expect((await Order.findById(order._id)).status).toBe("cancelled");
  });
});
