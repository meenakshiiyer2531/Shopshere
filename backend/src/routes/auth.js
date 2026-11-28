const express = require("express");
const crypto = require("crypto");
const config = require("../../config");
const db = require("../db");
const { createToken } = require("../middleware/auth");

const router = express.Router();

// POST /api/auth/login  { userId, password }  — admin only (uses config credentials, not DB)
router.post("/login", (req, res) => {
  const { userId, password } = req.body || {};
  if (userId === config.admin.userId && password === config.admin.password) {
    const token = crypto.randomBytes(16).toString("hex");
    return res.json({ ok: true, token, user: userId });
  }
  return res.status(401).json({ error: "Invalid user id or password." });
});

// POST /api/auth/supplier-login  { email, password }
router.post("/supplier-login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password)
    return res.status(400).json({ error: "Email and password are required." });
  try {
    const user = await db.getUserByEmail(email);
    const ok = user && user.role === "supplier" && await db.checkPassword(password, user.password);
    if (!ok) return res.status(401).json({ error: "Invalid email or password." });
    if (user.status !== "active") return res.status(403).json({ error: "Account is not active." });
    const token = createToken({ id: user.id, role: user.role, email: user.email, name: user.name });
    return res.json({ ok: true, token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/delivery-login  { email, password }
router.post("/delivery-login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password)
    return res.status(400).json({ error: "Email and password are required." });
  try {
    const user = await db.getUserByEmail(email);
    const ok = user && user.role === "delivery" && await db.checkPassword(password, user.password);
    if (!ok) return res.status(401).json({ error: "Invalid email or password." });
    if (user.status !== "active") return res.status(403).json({ error: "Account is not active." });
    const token = createToken({ id: user.id, role: user.role, email: user.email, name: user.name });
    return res.json({ ok: true, token, user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/register  { name, email, password, phone, address }
router.post("/register", async (req, res) => {
  const { name, email, password, phone, address } = req.body || {};
  if (!name || !email || !password)
    return res.status(400).json({ error: "Name, email and password are required." });
  try {
    const existing = await db.getUserByEmail(email);
    if (existing) return res.status(400).json({ error: "An account with this email already exists." });
    const id = crypto.randomUUID();
    const user = await db.createUser({ id, name, email, password, role: "buyer", phone, address });
    const token = createToken({ id: user.id, role: "buyer", email: user.email, name: user.name });
    return res.json({ ok: true, token, user: { id: user.id, name: user.name, email: user.email, phone: user.phone, address: user.address } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/reset-password  { email, newPassword }
router.post("/reset-password", async (req, res) => {
  const { email, newPassword } = req.body || {};
  if (!email || !newPassword)
    return res.status(400).json({ error: "Email and new password are required." });
  if (newPassword.length < 6)
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  try {
    const user = await db.getUserByEmail(email);
    if (!user) return res.status(404).json({ error: "No account found with that email." });
    await db.updateUserPassword(user.id, newPassword);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/profile  — requires buyer token
router.get("/profile", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  try {
    const user = await db.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    return res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone, address: user.address });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/auth/profile  { name, phone, address }  — requires buyer token
router.put("/profile", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  const { name, phone, address } = req.body || {};
  try {
    const updated = await db.updateUserProfile(req.user.id, { name, phone, address });
    if (!updated) return res.status(404).json({ error: "User not found." });
    return res.json({ id: updated.id, name: updated.name, email: updated.email, phone: updated.phone, address: updated.address });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// PUT /api/auth/change-password  { oldPassword, newPassword }  — requires buyer token
router.put("/change-password", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!oldPassword || !newPassword)
    return res.status(400).json({ error: "Old and new passwords are required." });
  if (newPassword.length < 6)
    return res.status(400).json({ error: "New password must be at least 6 characters." });
  try {
    const user = await db.getUserById(req.user.id);
    const ok = user && await db.checkPassword(oldPassword, user.password);
    if (!ok) return res.status(401).json({ error: "Current password is incorrect." });
    await db.updateUserPassword(user.id, newPassword);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/addresses — buyer's saved addresses
router.get("/addresses", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  try {
    const addrs = await db.getAddresses(req.user.id);
    return res.json(addrs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/addresses — add a new address
router.post("/addresses", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  const { label, door_no, street, area, district, state, pincode, is_default } = req.body || {};
  try {
    const addr = await db.addAddress(req.user.id, { label, door_no, street, area, district, state, pincode, is_default });
    return res.status(201).json(addr);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// DELETE /api/auth/addresses/:id — remove an address
router.delete("/addresses/:id", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  try {
    const ok = await db.removeAddress(req.params.id, req.user.id);
    if (!ok) return res.status(404).json({ error: "Address not found." });
    return res.status(204).end();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// PATCH /api/auth/addresses/:id/default — set as default address
router.patch("/addresses/:id/default", require("../middleware/auth").requireRole("buyer"), async (req, res) => {
  try {
    const addr = await db.setDefaultAddress(req.params.id, req.user.id);
    if (!addr) return res.status(404).json({ error: "Address not found." });
    return res.json(addr);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/user-login  { email, password }
// Handles all non-admin roles — returns role so frontend can redirect accordingly.
router.post("/user-login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password)
    return res.status(400).json({ error: "Email and password are required." });
  try {
    const user = await db.getUserByEmail(email);
    const ok = user && await db.checkPassword(password, user.password);
    if (!ok) return res.status(401).json({ error: "Invalid email or password." });
    if (user.status !== "active") return res.status(403).json({ error: "Account is not active." });
    const token = createToken({ id: user.id, role: user.role, email: user.email, name: user.name });
    return res.json({
      ok: true, role: user.role, token,
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, address: user.address },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
