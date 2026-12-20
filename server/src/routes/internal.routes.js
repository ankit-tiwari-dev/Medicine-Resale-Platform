import express from "express";
import { requireCronSecret, runExpireOrders } from "../controllers/internal.controller.js";

const router = express.Router();

router.use(requireCronSecret);
router.post("/jobs/expire-orders", runExpireOrders);

export default router;
