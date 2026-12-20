import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Order } from "../models/order.model.js";
import { Medicine } from "../models/medicine.model.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import mongoose from "mongoose";

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

const maskValue = (value = "", keep = 6) => {
    if (!value || typeof value !== "string") return "N/A";
    if (value.length <= keep * 2) return `${value.slice(0, 2)}...${value.slice(-2)}`;
    return `${value.slice(0, keep)}...${value.slice(-keep)}`;
};

// Constant-time comparison of two hex strings, so the check does not leak how many characters matched.
const signaturesMatch = (expectedHex, providedHex) => {
    if (typeof providedHex !== "string" || !/^[0-9a-f]+$/i.test(providedHex)) return false;
    const expected = Buffer.from(expectedHex, "hex");
    const provided = Buffer.from(providedHex, "hex");
    return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
};

// The buyer paid but the order can no longer be fulfilled (an item was sold to someone else, or the
// order expired). Cancel it, record the payment so it can be refunded, and free the buyer's reservations.
const flagOrderForRefund = async (order, paymentId) => {
    await Order.updateOne(
        { _id: order._id, paymentStatus: { $ne: "completed" }, status: { $ne: "cancelled" } },
        { $push: { statusHistory: { status: "cancelled", at: new Date(), by: "payment" } } }
    );
    await Order.updateOne(
        { _id: order._id, paymentStatus: { $ne: "completed" } },
        { $set: { status: "cancelled", paymentStatus: "refund_pending", razorpayPaymentId: paymentId } }
    );
    await Medicine.updateMany(
        { _id: { $in: order.orderItems.map((item) => item.medicineId) }, status: "listed", reservedBy: order.buyerId },
        { $unset: { reservedBy: 1, reservedUntil: 1 } }
    );
};

const SOLD_OUT_MESSAGE = "Sorry, an item in this order is no longer available. Your payment will be refunded.";

export const createPaymentOrder = asyncHandler(async (req, res) => {
    const { orderId, currency = "INR" } = req.body;

    if (!orderId) {
        throw new ApiError(400, "Order ID is required");
    }

    const orderRecord = await Order.findById(orderId);
    if (!orderRecord) {
        throw new ApiError(404, "Order not found");
    }

    if (orderRecord.buyerId.toString() !== req.user._id.toString()) {
        throw new ApiError(403, "You are not authorized to pay for this order");
    }

    if (orderRecord.status !== "pending" || orderRecord.paymentStatus !== "pending") {
        throw new ApiError(409, "This order can no longer be paid");
    }

    // Validate order amount
    if (!orderRecord.amount || isNaN(orderRecord.amount) || orderRecord.amount <= 0) {
        throw new ApiError(400, "Invalid order amount");
    }

    const options = {
        amount: Math.round(orderRecord.amount * 100), // amount in the smallest currency unit (paise)
        currency,
        receipt: `${orderId}_${Date.now()}`.substring(0, 40) // Ensure it doesn't exceed 40 chars
    };

    try {
        if (process.env.NODE_ENV === 'test') {
            orderRecord.razorpayOrderId = "test_order_id";
            await orderRecord.save();
            return res.status(200).json(
                new ApiResponse(200, { id: "test_order_id", amount: options.amount }, "Payment order created successfully")
            );
        }
        const razorpayOrder = await razorpay.orders.create(options);

        // Bind Razorpay Order ID to DB Order
        orderRecord.razorpayOrderId = razorpayOrder.id;
        await orderRecord.save();

        return res.status(200).json(
            new ApiResponse(200, razorpayOrder, "Payment order created successfully")
        );
    } catch (error) {
        console.error("Razorpay Error:", JSON.stringify(error, null, 2));
        const errorMessage = error.error?.description || error.message || "Unknown Razorpay error";
        throw new ApiError(500, "Could not create Razorpay order: " + errorMessage);
    }
});

export const verifyPayment = asyncHandler(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_db_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        throw new ApiError(400, "All payment details are required");
    }

    const body = razorpay_order_id + "|" + razorpay_payment_id;

    const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(body.toString())
        .digest("hex");

    const isAuthentic = signaturesMatch(expectedSignature, razorpay_signature);

    if (!isAuthentic) {
        // Debug-only signal for local troubleshooting; does not expose full signature.
        console.warn("[PAYMENT_VERIFY] Signature mismatch", {
            orderDbId: order_db_id || "N/A",
            razorpayOrderId: razorpay_order_id || "N/A",
            razorpayPaymentId: razorpay_payment_id || "N/A",
            providedSignature: maskValue(razorpay_signature),
            expectedSignature: maskValue(expectedSignature)
        });
        throw new ApiError(400, "Invalid payment signature");
    }

    if (!order_db_id) {
        throw new ApiError(400, "order_db_id is required for verification");
    }

    const order = await Order.findOne({
        _id: order_db_id,
        buyerId: req.user._id
    });

    if (!order) {
        throw new ApiError(404, "Order not found or unauthorized");
    }

    // --- CRITICAL SECURITY CHECK ---
    if (order.razorpayOrderId !== razorpay_order_id) {
        throw new ApiError(400, "Payment signature does not match this internal order");
    }

    // Idempotency guard: repeated callbacks should not mutate order repeatedly.
    if (order.paymentStatus === "completed") {
        return res.status(200).json(
            new ApiResponse(200, { success: true, alreadyVerified: true }, "Payment already verified")
        );
    }

    // The order expired or was cancelled before the payment arrived.
    if (order.status !== "pending" || order.paymentStatus !== "pending") {
        await flagOrderForRefund(order, razorpay_payment_id);
        throw new ApiError(409, SOLD_OUT_MESSAGE);
    }

    // Claim the order and its medicines in one transaction. Each medicine is sold only if it is still
    // listed and not held by another buyer's live reservation, so a late payment cannot take an item
    // that someone else has reserved or bought in the meantime.
    const SOLD_OUT = "SOLD_OUT";
    let claimed = null;
    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            claimed = await Order.findOneAndUpdate(
                {
                    _id: order._id,
                    buyerId: req.user._id,
                    razorpayOrderId: razorpay_order_id,
                    status: "pending",
                    paymentStatus: "pending"
                },
                {
                    $set: {
                        status: "paid",
                        paymentStatus: "completed",
                        razorpayPaymentId: razorpay_payment_id,
                        razorpaySignature: razorpay_signature
                    },
                    $push: { statusHistory: { status: "paid", at: new Date(), by: "payment" } }
                },
                { session, new: true }
            );
            if (!claimed) return;

            const now = new Date();
            for (const item of claimed.orderItems) {
                const medicine = await Medicine.findOneAndUpdate(
                    {
                        _id: item.medicineId,
                        status: "listed",
                        $or: [
                            { reservedBy: req.user._id },
                            { reservedBy: null },
                            { reservedUntil: { $lt: now } }
                        ]
                    },
                    {
                        $set: {
                            status: "sold",
                            buyerId: req.user._id,
                            paymentStatus: "paid"
                        },
                        $unset: {
                            reservedBy: 1,
                            reservedUntil: 1
                        }
                    },
                    { session }
                );
                if (!medicine) {
                    // Throwing aborts the transaction, which rolls back the order claim too.
                    throw new Error(SOLD_OUT);
                }
            }
        });
    } catch (error) {
        if (error.message !== SOLD_OUT) throw error;
        await flagOrderForRefund(order, razorpay_payment_id);
        throw new ApiError(409, SOLD_OUT_MESSAGE);
    } finally {
        await session.endSession();
    }

    if (!claimed) {
        // Another request changed the order between the read above and the claim.
        const current = await Order.findById(order._id);
        if (current?.paymentStatus === "completed") {
            return res.status(200).json(
                new ApiResponse(200, { success: true, alreadyVerified: true }, "Payment already verified")
            );
        }
        await flagOrderForRefund(order, razorpay_payment_id);
        throw new ApiError(409, SOLD_OUT_MESSAGE);
    }

    return res.status(200).json(
        new ApiResponse(200, { success: true }, "Payment verified successfully")
    );
});
