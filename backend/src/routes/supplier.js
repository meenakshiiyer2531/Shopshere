const express = require("express");
const db = require("../db");
const { requireRole } = require("../middleware/auth");

const router = express.Router();
const auth = requireRole("supplier");

// GET /api/supplier/products — their products only
router.get("/products", auth, async (req, res) => {
  try {
    const products = await db.getProductsBySupplier(req.user.id);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/supplier/products — add a product, auto-tagged with supplier_id
router.post("/products", auth, async (req, res) => {
  const { name, price, category, stock, description } = req.body || {};
  if (!name || !price || !category)
    return res.status(400).json({ error: "name, price, and category are required." });
  try {
    const product = await db.addProductForSupplier(
      { name, price: Number(price), category, stock: Number(stock) || 0, description: description || "" },
      req.user.id
    );
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supplier/products/:id — update only if owned by this supplier
router.put("/products/:id", auth, async (req, res) => {
  try {
    const product = await db.updateProductForSupplier(req.params.id, req.body, req.user.id);
    if (!product) return res.status(404).json({ error: "Product not found or not yours." });
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/supplier/products/:id — delete only if owned by this supplier
router.delete("/products/:id", auth, async (req, res) => {
  try {
    const ok = await db.deleteProductForSupplier(req.params.id, req.user.id);
    if (!ok) return res.status(404).json({ error: "Product not found or not yours." });
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supplier/orders — orders containing this supplier's products
router.get("/orders", auth, async (req, res) => {
  try {
    const myProducts = await db.getProductsBySupplier(req.user.id);
    const ids = myProducts.map((p) => p.id);
    const orders = await db.getOrdersByProductIds(ids);
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supplier/profile
router.get("/profile", auth, async (req, res) => {
  try {
    const user = await db.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone || "" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supplier/profile  { name, phone }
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

// PUT /api/supplier/change-password  { oldPassword, newPassword }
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
