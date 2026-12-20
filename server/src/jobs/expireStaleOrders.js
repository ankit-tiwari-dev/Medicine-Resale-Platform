import { Order } from "../models/order.model.js";
import { Medicine } from "../models/medicine.model.js";

// Matches the 30-minute reservation that createOrder puts on each medicine.
export const ORDER_PAYMENT_WINDOW_MS = 30 * 60 * 1000;

// Cancels orders that were never paid within the payment window and frees the medicines
// their buyers had reserved. Returns how many orders were cancelled.
export const expireStaleOrders = async (now = new Date()) => {
    const cutoff = new Date(now.getTime() - ORDER_PAYMENT_WINDOW_MS);
    const staleOrders = await Order.find({
        status: "pending",
        paymentStatus: "pending",
        createdAt: { $lt: cutoff }
    }).select("_id buyerId orderItems.medicineId");

    let cancelled = 0;
    for (const order of staleOrders) {
        // Re-check the state in the update itself, so an order paid in the meantime is left alone.
        const result = await Order.updateOne(
            { _id: order._id, status: "pending", paymentStatus: "pending" },
            {
                $set: { status: "cancelled" },
                $push: { statusHistory: { status: "cancelled", at: now, by: "system" } }
            }
        );
        if (result.modifiedCount === 0) continue;
        cancelled += 1;

        await Medicine.updateMany(
            {
                _id: { $in: order.orderItems.map((item) => item.medicineId) },
                status: "listed",
                reservedBy: order.buyerId
            },
            { $unset: { reservedBy: 1, reservedUntil: 1 } }
        );
    }

    return cancelled;
};
