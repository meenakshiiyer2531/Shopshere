const express = require("express");
const db = require("../db");
const { getUser } = require("../middleware/auth");

const router = express.Router();

function buyerFromReq(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const user = getUser(auth.slice(7));
  return user?.role === "buyer" ? user : null;
}

// GET /api/reviews/:productId — public; includes caller's own review when buyer token present
router.get("/:productId", async (req, res) => {
  try {
    const reviews = await db.getReviews(req.params.productId);
    const caller = buyerFromReq(req);
    const myReview = caller ? (await db.getMyReview(req.params.productId, caller.id)) : null;
    res.json({ reviews, myReview });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reviews/:productId — buyer who purchased the product
router.post("/:productId", async (req, res) => {
  const user = buyerFromReq(req);
  if (!user) return res.status(401).json({ error: "Buyer login required." });

  const { rating, body } = req.body || {};
  if (!rating || rating < 1 || rating > 5)
    return res.status(400).json({ error: "Rating must be 1–5." });

  try {
    const ordered = await db.hasOrdered(user.email, req.params.productId);
    if (!ordered)
      return res.status(403).json({ error: "You need to purchase this product before reviewing it." });

    const review = await db.addReview(req.params.productId, user.id, { rating, body });
    res.status(201).json(review);
  } catch (err) {
    if (err.code === "23505")
      return res.status(409).json({ error: "You have already reviewed this product." });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/reviews/:productId — update own review
router.put("/:productId", async (req, res) => {
  const user = buyerFromReq(req);
  if (!user) return res.status(401).json({ error: "Buyer login required." });

  const { rating, body } = req.body || {};
  if (!rating || rating < 1 || rating > 5)
    return res.status(400).json({ error: "Rating must be 1–5." });

  try {
    const review = await db.updateReview(req.params.productId, user.id, { rating, body });
    if (!review) return res.status(404).json({ error: "Review not found." });
    res.json(review);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/reviews/:productId — delete own review
router.delete("/:productId", async (req, res) => {
  const user = buyerFromReq(req);
  if (!user) return res.status(401).json({ error: "Buyer login required." });

  try {
    await db.deleteReview(req.params.productId, user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
