import { jest } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import app from "../src/server.js";
import logger from "../src/utils/logger.js";
import { User } from "../src/models/user.model.js";
import { Otp } from "../src/models/otp.model.js";
import { Rider } from "../src/models/rider.model.js";

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await Promise.all([User.deleteMany({}), Otp.deleteMany({}), Rider.deleteMany({})]);
});

const register = (body) =>
  request(app)
    .post("/api/v1/auth/register")
    .send({ name: "Test Person", password: "password123", ...body });

// Tests never read the code from the server. They overwrite the pending record's hash
// with a code they choose, which is what a user holding the emailed code would have.
const setKnownOtp = async (email, code = "424242") => {
  await Otp.updateOne({ email }, { otp: await bcrypt.hash(code, 10) });
  return code;
};

const verify = (email, otp) => request(app).post("/api/v1/auth/verify-otp").send({ email, otp });

// Collects every string passed to the logger and console so a test can search them.
const captureLogs = () => {
  const lines = [];
  const grab = (...args) => {
    lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  };
  for (const level of ["info", "debug", "warn", "error", "verbose", "log"]) {
    if (typeof logger[level] === "function") jest.spyOn(logger, level).mockImplementation(grab);
  }
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    jest.spyOn(console, level).mockImplementation(grab);
  }
  return lines;
};

describe("registration roles", () => {
  it.each(["admin", "superadmin", "ADMIN", ["admin"]])("rejects role %p at signup", async (role) => {
    const email = "someone@x.io";
    const res = await register({ email, role });

    expect(res.status).toBe(400);
    expect(await Otp.findOne({ email })).toBeNull();
    expect(await User.countDocuments({ role: "admin" })).toBe(0);
  });

  it("defaults to the user role when none is given", async () => {
    const email = "plain@x.io";
    expect((await register({ email })).status).toBe(201);
    const code = await setKnownOtp(email);

    const res = await verify(email, code);

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("user");
  });

  it("still lets riders sign up and creates their rider profile", async () => {
    const email = "rider@x.io";
    expect((await register({ email, role: "rider" })).status).toBe(201);
    const code = await setKnownOtp(email);

    const res = await verify(email, code);

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("rider");
    const user = await User.findOne({ email });
    expect(await Rider.findOne({ userId: user._id })).not.toBeNull();
  });

  it("does not create an admin from a pending record that already holds the admin role", async () => {
    const email = "stale@x.io";
    await Otp.create({
      email,
      otp: await bcrypt.hash("111222", 10),
      otpExpires: Date.now() + 60_000,
      userData: { name: "Stale", password: await bcrypt.hash("password123", 10), role: "admin" },
    });

    const res = await verify(email, "111222");

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe("user");
    expect(await User.countDocuments({ role: "admin" })).toBe(0);
  });

  it("ignores a role sent to the profile update endpoint", async () => {
    const email = "profile@x.io";
    await register({ email });
    const code = await setKnownOtp(email);
    const { body } = await verify(email, code);

    const res = await request(app)
      .patch("/api/v1/auth/profile")
      .set("Authorization", `Bearer ${body.data.accessToken}`)
      .send({ name: "New Name", role: "admin" });

    expect(res.status).toBe(200);
    expect((await User.findOne({ email })).role).toBe("user");
  });

  it("keeps the admin user-management routes closed to non-admins", async () => {
    const email = "nonadmin@x.io";
    await register({ email });
    const code = await setKnownOtp(email);
    const { body } = await verify(email, code);

    const res = await request(app)
      .patch(`/api/v1/admin/user/${body.data.user.id}`)
      .set("Authorization", `Bearer ${body.data.accessToken}`)
      .send({ role: "admin" });

    expect(res.status).toBe(403);
    expect((await User.findOne({ email })).role).toBe("user");
  });
});

describe("OTP handling", () => {
  it("does not hand out a fixed code to testuser emails", async () => {
    const email = "testuser1@x.io";
    expect((await register({ email })).status).toBe(201);

    expect((await verify(email, "123456")).status).toBe(400);
    expect(await User.findOne({ email })).toBeNull();
  });

  it("never writes the code to the logs on register, resend or password reset", async () => {
    // Pin the generated codes so the test knows exactly what must not appear.
    const codes = ["735194", "862047", "590318"];
    let i = 0;
    jest.spyOn(crypto, "randomInt").mockImplementation(() => Number(codes[i++ % codes.length]));
    const lines = captureLogs();

    const email = "logs@x.io";
    expect((await register({ email })).status).toBe(201);
    expect((await request(app).post("/api/v1/auth/resend-otp").send({ email })).status).toBe(200);

    // Password reset path: needs a verified local account.
    await User.create({ email: "reset@x.io", name: "R", password: await bcrypt.hash("password123", 10), isVerified: true });
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "reset@x.io" });

    expect(i).toBeGreaterThanOrEqual(3);
    const all = lines.join("\n");
    for (const code of codes) expect(all).not.toContain(code);
  });

  it("rejects a code once it has been used", async () => {
    const email = "once@x.io";
    await register({ email });
    const code = await setKnownOtp(email);

    expect((await verify(email, code)).status).toBe(200);
    expect(await Otp.findOne({ email })).toBeNull();
    expect((await verify(email, code)).status).not.toBe(200);
  });

  it("rejects an expired code", async () => {
    const email = "expired@x.io";
    await register({ email });
    const code = await setKnownOtp(email);
    await Otp.updateOne({ email }, { otpExpires: Date.now() - 1000 });

    expect((await verify(email, code)).status).toBe(400);
  });
});
