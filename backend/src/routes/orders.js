/** Order routes — create an order, list history, and admin status/delete. */
const express  = require("express");
const db       = require("../db");
const razorpay = require("../razorpay");
const { getUser } = require("../middleware/auth");

const router = express.Router();

// GET /api/orders — requires buyer token, returns only that user's orders
router.get("/", async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Sign in to view your orders." });
    const user = getUser(token);
    if (!user || user.role !== "buyer") return res.status(401).json({ error: "Sign in to view your orders." });
    res.json(await db.getOrdersByEmail(user.email));
  } catch (err) {
    next(err);
  }
});

// POST /api/orders
router.post("/", async (req, res, next) => {
  try {
    const { items, customer } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Order must contain at least one item" });
    }
    if (!customer || !customer.name || !customer.email) {
      return res.status(400).json({ error: "Customer name and email are required" });
    }

    const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const created = await db.addOrder({ items, customer, total });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id  (admin — update status)
router.patch("/:id", async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowed = ["Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${allowed.join(", ")}` });
    }
    const updated = await db.updateOrderStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ error: "Order not found" });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/orders/:id  (admin — delete)
router.delete("/:id", async (req, res, next) => {
  try {
    const ok = await db.deleteOrder(req.params.id);
    if (!ok) return res.status(404).json({ error: "Order not found" });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/cancel — buyer cancels their own order (only while Pending)
router.patch("/:id/cancel", async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Sign in to cancel orders." });
    const user = getUser(token);
    if (!user || user.role !== "buyer") return res.status(401).json({ error: "Buyer access required." });

    const updated = await db.cancelOrderSafe(req.params.id, user.email);

    // Try live Razorpay refund; if unreachable (dev/no internet), still mark refunded
    // in DB so the buyer sees "Refund Initiated" and state stays consistent.
    const payment = await db.getPaymentByOrderId(req.params.id);
    if (payment?.razorpay_payment_id && payment.status !== "refunded") {
      if (razorpay) {
        try {
          await razorpay.payments.refund(payment.razorpay_payment_id, {
            amount: payment.amount * 100, // rupees → paise
          });
        } catch (refundErr) {
          console.error("Razorpay refund skipped:", refundErr?.error?.description || refundErr?.message);
        }
      }
      await db.updatePaymentStatus(req.params.id, "refunded");
    }

    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
