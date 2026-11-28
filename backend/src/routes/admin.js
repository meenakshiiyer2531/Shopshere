const express = require("express");
const crypto = require("crypto");
const db = require("../db");

const router = express.Router();

function makeId(prefix) {
  return prefix + Math.random().toString(36).slice(2, 8);
}

// GET /api/admin/orders — all orders for the admin panel
router.get("/orders", async (_req, res) => {
  try {
    res.json(await db.getOrders());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/delivery-persons
router.get("/delivery-persons", async (req, res) => {
  try {
    const persons = await db.getUsers("delivery");
    res.json(persons);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/delivery-persons  { name, email, phone, password }
router.post("/delivery-persons", async (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !password)
    return res.status(400).json({ error: "name, email, and password are required." });
  try {
    const user = await db.createUser({ id: makeId("u"), name, email, phone: phone || null, password, role: "delivery" });
    const { password: _pw, ...safe } = user;
    res.status(201).json(safe);
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Email already in use." });
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/orders/:id/assign  { deliveryPersonId }
router.patch("/orders/:id/assign", async (req, res) => {
  const { deliveryPersonId } = req.body || {};
  if (!deliveryPersonId)
    return res.status(400).json({ error: "deliveryPersonId is required." });
  try {
    const order = await db.assignDeliveryPerson(req.params.id, deliveryPersonId);
    if (!order) return res.status(404).json({ error: "Order not found." });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
