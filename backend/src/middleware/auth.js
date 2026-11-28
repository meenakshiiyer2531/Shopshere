/**
 * auth.js — signed token helpers for supplier/delivery/buyer routes.
 *
 * Tokens are self-contained: payload.signature (HMAC-SHA256).
 * No server-side state → survives backend restarts.
 */
const crypto = require("crypto");

if (!process.env.TOKEN_SECRET) {
  console.warn("⚠️  TOKEN_SECRET not set — using insecure fallback. Set it in backend/.env for production.");
}
const SECRET = process.env.TOKEN_SECRET || "shopsphere-dev-secret-key";

function createToken(user) {
  const payload = Buffer.from(JSON.stringify(user)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
}

// Kept for compatibility — no-op; callers should switch to createToken.
function setToken(_token, _user) {}
function getUser(token) { return verifyToken(token); }

function requireRole(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Authentication required." });

    const user = verifyToken(token);
    if (!user) return res.status(401).json({ error: "Invalid or expired token." });
    if (!roles.includes(user.role))
      return res.status(403).json({ error: "Insufficient permissions." });

    req.user = user;
    next();
  };
}

module.exports = { createToken, setToken, getUser, requireRole };
