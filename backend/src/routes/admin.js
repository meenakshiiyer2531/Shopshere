const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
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

// GET /api/admin/suppliers
router.get("/suppliers", async (_req, res) => {
  try {
    res.json(await db.getUsers("supplier"));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/suppliers  { name, email, phone, password }
// Admin provisions a supplier account with an assigned email + password.
router.post("/suppliers", async (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !password)
    return res.status(400).json({ error: "name, email, and password are required." });
  try {
    const user = await db.createUser({ id: makeId("u"), name, email, phone: phone || null, password, role: "supplier" });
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

// GET /api/admin/supplier-applications
router.get("/supplier-applications", async (_req, res) => {
  try {
    res.json(await db.getSupplierApplications());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/supplier-applications/:id  { action: 'approve'|'reject', password? }
// approve: uses approve_supplier_app stored procedure (atomic)
router.patch("/supplier-applications/:id", async (req, res) => {
  const { action, password } = req.body || {};
  if (!["approve", "reject"].includes(action))
    return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
  try {
    if (action === "reject") {
      const app = await db.updateApplicationStatus(req.params.id, "rejected");
      if (!app) return res.status(404).json({ error: "Application not found." });
      return res.json(app);
    }
    // approve — requires a password for the new supplier account
    if (!password || password.length < 6)
      return res.status(400).json({ error: "Password (min 6 chars) required to approve." });
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = await db.approveSupplierApp(req.params.id, makeId("u"), passwordHash);
    res.json({ ok: true, userId });
  } catch (err) {
    if (err.message.includes("not found")) return res.status(404).json({ error: err.message });
    if (err.message.includes("not pending")) return res.status(409).json({ error: err.message });
    if (err.code === "23505") return res.status(409).json({ error: "Email already has an account." });
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
