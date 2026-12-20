import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import crypto from "crypto";
import app from "../src/server.js";
import { User } from "../src/models/user.model.js";
import { Medicine } from "../src/models/medicine.model.js";
import { Order } from "../src/models/order.model.js";
import { generateAccessToken } from "../src/utils/generateJWT.js";

// Transactions need a replica set, so this uses MongoMemoryReplSet rather than MongoMemoryServer.
let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet.stop();
});

afterEach(async () => {
  await Promise.all([User.deleteMany({}), Medicine.deleteMany({}), Order.deleteMany({})]);
});

const sign = (orderId, paymentId) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

const makeUser = (email) => User.create({ email, name: email.split("@")[0] });

const makeMedicine = (sellerId, extra = {}) =>
  Medicine.create({ sellerId, image: "https://example.invalid/m.jpg", price: 100, stock: 1, status: "listed", ...extra });

const makeOrder = (buyerId, sellerId, medicineId, extra = {}) =>
  Order.create({
    buyerId,
    sellerId,
    orderItems: [{ medicineId, price: 100, quantity: 1 }],
    amount: 100,
    status: "pending",
    razorpayOrderId: "order_rzp_1",
    statusHistory: [{ status: "pending", by: "system" }],
    ...extra,
  });

const verify = (user, order, paymentId = "pay_1") =>
  request(app)
    .post("/api/v1/payment/verify")
    .set("Authorization", `Bearer ${generateAccessToken(user._id)}`)
    .send({
      razorpay_order_id: order.razorpayOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sign(order.razorpayOrderId, paymentId),
      order_db_id: order._id.toString(),
    });

describe("POST /api/v1/payment/verify", () => {
  it("marks the order paid and the medicine sold when the buyer still holds the reservation", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: buyer._id, reservedUntil: new Date(Date.now() + 60_000) });
    const order = await makeOrder(buyer._id, seller._id, med._id);

    const res = await verify(buyer, order);

    expect(res.status).toBe(200);
    const [o, m] = await Promise.all([Order.findById(order._id), Medicine.findById(med._id)]);
    expect(o.status).toBe("paid");
    expect(o.paymentStatus).toBe("completed");
    expect(m.status).toBe("sold");
    expect(m.buyerId.toString()).toBe(buyer._id.toString());
  });

  it("does not sell a medicine twice: a late payment after another buyer took it is flagged for refund", async () => {
    const [seller, late, other] = await Promise.all([makeUser("s@x.io"), makeUser("late@x.io"), makeUser("o@x.io")]);
    // The late buyer's reservation expired and another buyer has already bought the medicine.
    const med = await makeMedicine(seller._id, { status: "sold", buyerId: other._id, paymentStatus: "paid" });
    const order = await makeOrder(late._id, seller._id, med._id);

    const res = await verify(late, order);

    expect(res.status).toBe(409);
    const [o, m] = await Promise.all([Order.findById(order._id), Medicine.findById(med._id)]);
    expect(m.buyerId.toString()).toBe(other._id.toString());
    expect(o.status).toBe("cancelled");
    expect(o.paymentStatus).toBe("refund_pending");
    expect(o.razorpayPaymentId).toBe("pay_1");
  });

  it("does not sell a medicine that another buyer currently has reserved", async () => {
    const [seller, late, other] = await Promise.all([makeUser("s@x.io"), makeUser("late@x.io"), makeUser("o@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: other._id, reservedUntil: new Date(Date.now() + 60_000) });
    const order = await makeOrder(late._id, seller._id, med._id);

    const res = await verify(late, order);

    expect(res.status).toBe(409);
    const m = await Medicine.findById(med._id);
    expect(m.status).toBe("listed");
    expect(m.reservedBy.toString()).toBe(other._id.toString());
  });

  it("flags a payment for an order that was already cancelled as expired", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id);
    const order = await makeOrder(buyer._id, seller._id, med._id, { status: "cancelled" });

    const res = await verify(buyer, order);

    expect(res.status).toBe(409);
    const [o, m] = await Promise.all([Order.findById(order._id), Medicine.findById(med._id)]);
    expect(o.paymentStatus).toBe("refund_pending");
    expect(m.status).toBe("listed");
  });

  it("is idempotent: verifying a paid order again changes nothing", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id, { reservedBy: buyer._id, reservedUntil: new Date(Date.now() + 60_000) });
    const order = await makeOrder(buyer._id, seller._id, med._id);

    expect((await verify(buyer, order)).status).toBe(200);
    const again = await verify(buyer, order);

    expect(again.status).toBe(200);
    expect(again.body.data.alreadyVerified).toBe(true);
  });

  it("rejects a forged signature", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id);
    const order = await makeOrder(buyer._id, seller._id, med._id);

    const res = await request(app)
      .post("/api/v1/payment/verify")
      .set("Authorization", `Bearer ${generateAccessToken(buyer._id)}`)
      .send({
        razorpay_order_id: order.razorpayOrderId,
        razorpay_payment_id: "pay_1",
        razorpay_signature: "0".repeat(64),
        order_db_id: order._id.toString(),
      });

    expect(res.status).toBe(400);
    expect((await Order.findById(order._id)).paymentStatus).toBe("pending");
  });
});

describe("POST /api/v1/payment/create-order", () => {
  it("refuses to take payment for an order that is no longer pending", async () => {
    const [seller, buyer] = await Promise.all([makeUser("s@x.io"), makeUser("b@x.io")]);
    const med = await makeMedicine(seller._id);
    const order = await makeOrder(buyer._id, seller._id, med._id, { status: "cancelled" });

    const res = await request(app)
      .post("/api/v1/payment/create-order")
      .set("Authorization", `Bearer ${generateAccessToken(buyer._id)}`)
      .send({ orderId: order._id.toString() });

    expect(res.status).toBe(409);
  });
});
