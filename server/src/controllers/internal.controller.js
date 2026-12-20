import crypto from "crypto";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { expireStaleOrders } from "../jobs/expireStaleOrders.js";

// Internal job endpoints are called by the scheduled GitHub Actions workflow with the x-cron-secret header.
export const requireCronSecret = (req, res, next) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
        return next(new ApiError(503, "Scheduled jobs are not configured"));
    }

    const provided = req.get("x-cron-secret") || "";
    // Hash both sides so the buffers have equal length and the comparison is constant-time.
    const expectedHash = crypto.createHash("sha256").update(secret).digest();
    const providedHash = crypto.createHash("sha256").update(provided).digest();
    if (!crypto.timingSafeEqual(expectedHash, providedHash)) {
        return next(new ApiError(401, "Invalid cron secret"));
    }

    return next();
};

export const runExpireOrders = asyncHandler(async (req, res) => {
    const cancelled = await expireStaleOrders();
    return res.status(200).json(
        new ApiResponse(200, { cancelled }, `Expired ${cancelled} unpaid order(s)`)
    );
});
