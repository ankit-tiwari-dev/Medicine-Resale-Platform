import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/server.js";

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("GET /api/v1/health", () => {
  it("returns 200 and db 'up' when MongoDB answers a ping", async () => {
    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.db).toBe("up");
    expect(typeof res.body.uptime).toBe("number");
  });

  it("returns 503 and db 'down' when MongoDB is not connected", async () => {
    await mongoose.disconnect();

    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.db).toBe("down");

    await mongoose.connect(mongo.getUri());
  });
});
