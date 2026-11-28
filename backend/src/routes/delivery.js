const express = require("express");
const db = require("../db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const auth = requireRole("delivery");

const DELIVERY_STEPS = ["Assigned", "Picked Up", "Out for Delivery", "Delivered"];

// GET /api/delivery/orders — active (non-delivered) orders assigned to this person
router.get("/orders", auth, async (req, res) => {
  try {
    const orders = await db.getOrdersByDeliveryPerson(req.user.id, false);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/delivery/orders/:id/status — advance delivery status
router.patch("/orders/:id/status", auth, async (req, res) => {
  const { deliveryStatus } = req.body || {};
  if (!DELIVERY_STEPS.includes(deliveryStatus))
    return res.status(400).json({ error: `deliveryStatus must be one of: ${DELIVERY_STEPS.join(", ")}` });
  try {
    const order = await db.updateDeliveryStatus(req.params.id, deliveryStatus);
    if (!order) return res.status(404).json({ error: "Order not found." });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/delivery/history — completed deliveries by this person
router.get("/history", auth, async (req, res) => {
  try {
    const orders = await db.getOrdersByDeliveryPerson(req.user.id, true);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/delivery/profile
router.get("/profile", auth, async (req, res) => {
  try {
    const user = await db.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone || "" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/delivery/profile  { name, phone }
router.put("/profile", auth, async (req, res) => {
  const { name, phone } = req.body || {};
  try {
    const updated = await db.updateUserProfile(req.user.id, { name, phone });
    if (!updated) return res.status(404).json({ error: "User not found." });
    res.json({ id: updated.id, name: updated.name, email: updated.email, phone: updated.phone || "" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/delivery/change-password  { oldPassword, newPassword }
router.put("/change-password", auth, async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword)
    return res.status(400).json({ error: "oldPassword and newPassword are required." });
  if (newPassword.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  try {
    const bcrypt = require("bcrypt");
    const user = await db.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    const match = await bcrypt.compare(oldPassword, user.password);
    if (!match) return res.status(401).json({ error: "Current password is incorrect." });
    const hash = await bcrypt.hash(newPassword, 10);
    await db.updateUserPassword(req.user.id, hash);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
