/**
 * db.js — Postgres (Neon) data-access layer.
 *
 * All persistence goes through this module. Every method is async and returns
 * plain objects shaped exactly like the old file-based layer, so the route
 * handlers only needed to add `await`. Storage is now a real DBMS (Neon
 * Postgres) instead of db.json.
 */
const pool = require("./pool");
const bcrypt = require("bcrypt");
const SALT_ROUNDS = 10;

// Generate a short unique id with a prefix, e.g. "p" -> "p1a2b3c".
function makeId(prefix) {
  return prefix + Math.random().toString(36).slice(2, 8);
}

// Remove the internal full-text column before sending rows to clients.
function scrub(rows) {
  for (const r of rows) delete r.search_vector;
  return rows;
}

module.exports = {
  // ---- Products ----
  async getProducts() {
    const { rows } = await pool.query(
      `SELECT p.*, u.name AS supplier_name
       FROM products p
       LEFT JOIN users u ON u.id = p.supplier_id
       ORDER BY p.created_at ASC, p.id ASC`
    );
    return scrub(rows);
  },

  async getProduct(id) {
    const { rows } = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
    return scrub(rows)[0] || null;
  },

  async addProduct(product) {
    const id = makeId("p");
    const { rows } = await pool.query(
      `INSERT INTO products (id, name, price, category, stock, rating, description, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        id,
        product.name,
        product.price,
        product.category,
        product.stock ?? 0,
        product.rating ?? 0,
        product.description ?? "",
        product.image_url ?? null,
      ]
    );
    return rows[0];
  },

  async updateProduct(id, patch) {
    const fields = ["name", "price", "category", "stock", "rating", "description", "image_url"];
    const sets = [];
    const values = [];
    let i = 1;
    for (const f of fields) {
      if (patch[f] !== undefined) {
        sets.push(`${f} = $${i++}`);
        values.push(patch[f]);
      }
    }
    if (sets.length === 0) return this.getProduct(id);
    values.push(id);
    const { rows } = await pool.query(
      `UPDATE products SET ${sets.join(", ")} WHERE id = $${i} RETURNING *`,
      values
    );
    return rows[0] || null;
  },

  async deleteProduct(id) {
    const { rowCount } = await pool.query("DELETE FROM products WHERE id = $1", [id]);
    return rowCount > 0;
  },

  async decrementStock(id, qty) {
    await pool.query(
      "UPDATE products SET stock = GREATEST(stock - $1, 0) WHERE id = $2",
      [qty, id]
    );
  },

  // ---- Orders ----
  async getOrders() {
    const { rows } = await pool.query(
      `SELECT o.*, u.name AS delivery_name, u.phone AS delivery_phone
       FROM orders o
       LEFT JOIN users u ON u.id = o.delivery_person_id
       ORDER BY o.date DESC`
    );
    return rows;
  },

  async getOrdersByEmail(email) {
    const { rows } = await pool.query(
      `SELECT o.*,
              u.name AS delivery_name, u.phone AS delivery_phone,
              CASE WHEN p.id IS NOT NULL THEN
                jsonb_build_object(
                  'paymentId', p.razorpay_payment_id,
                  'amount',    p.amount,
                  'status',    p.status
                )
              ELSE NULL END AS payment
       FROM orders o
       LEFT JOIN users    u ON u.id      = o.delivery_person_id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.customer->>'email' = $1
       ORDER BY o.date DESC`,
      [email]
    );
    return rows;
  },

  async addOrder(order) {
    const id = makeId("o");
    const { rows } = await pool.query(
      `INSERT INTO orders (id, items, customer, total, status, date)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING *`,
      [
        id,
        JSON.stringify(order.items),
        JSON.stringify(order.customer),
        order.total,
        order.status || "Confirmed",
      ]
    );
    return rows[0];
  },

  async updateOrderStatus(id, status) {
    const { rows } = await pool.query(
      "UPDATE orders SET status = $1 WHERE id = $2 RETURNING *",
      [status, id]
    );
    return rows[0] || null;
  },

  async deleteOrder(id) {
    const { rowCount } = await pool.query("DELETE FROM orders WHERE id = $1", [id]);
    return rowCount > 0;
  },

  // ---- AI layer ----

  /**
   * Run a trusted, already-parameterised SELECT built by src/ai/intent.js.
   * The SQL text is produced only by our own query builder; all user/model
   * input arrives via `params`, never interpolated into the string.
   */
  async runSelect(text, params) {
    const { rows } = await pool.query(text, params);
    return scrub(rows);
  },

  // Does the products table have the full-text search_vector column? Cached.
  _ftsChecked: undefined,
  async hasFts() {
    if (this._ftsChecked !== undefined) return this._ftsChecked;
    try {
      const { rows } = await pool.query(
        `SELECT 1 FROM information_schema.columns
         WHERE table_name = 'products' AND column_name = 'search_vector'`
      );
      this._ftsChecked = rows.length > 0;
    } catch {
      this._ftsChecked = false;
    }
    return this._ftsChecked;
  },

  // F4 — Fair-Price Meter: percentile of a product's price within its category
  // using a SQL window function, plus category min/avg/max.
  priceMeterSql:
    `WITH ranked AS (\n` +
    `  SELECT id, category, price,\n` +
    `         PERCENT_RANK() OVER (PARTITION BY category ORDER BY price) AS pr\n` +
    `  FROM products\n` +
    `),\n` +
    `agg AS (\n` +
    `  SELECT category, MIN(price) min_p, ROUND(AVG(price)) avg_p,\n` +
    `         MAX(price) max_p, COUNT(*) n\n` +
    `  FROM products GROUP BY category\n` +
    `)\n` +
    `SELECT r.price, r.category, r.pr, a.min_p, a.avg_p, a.max_p, a.n\n` +
    `FROM ranked r JOIN agg a ON a.category = r.category\n` +
    `WHERE r.id = $1`,
  async priceMeter(productId) {
    const { rows } = await pool.query(this.priceMeterSql, [productId]);
    return rows[0] || null;
  },

  // F3 — Taste DNA: products frequently bought in the same orders as productId,
  // mined from the orders.items JSONB array with a self-referential subquery.
  coPurchaseSql:
    `SELECT p.*, cp.freq\n` +
    `FROM (\n` +
    `  SELECT elem->>'id' AS pid, COUNT(*)::int AS freq\n` +
    `  FROM orders o, jsonb_array_elements(o.items) AS elem\n` +
    `  WHERE o.id IN (\n` +
    `    SELECT o2.id FROM orders o2, jsonb_array_elements(o2.items) e2\n` +
    `    WHERE e2->>'id' = $1\n` +
    `  ) AND elem->>'id' <> $1\n` +
    `  GROUP BY elem->>'id'\n` +
    `) cp JOIN products p ON p.id = cp.pid\n` +
    `ORDER BY cp.freq DESC, p.rating DESC NULLS LAST\n` +
    `LIMIT $2`,
  async coPurchase(productId, limit = 4) {
    const { rows } = await pool.query(this.coPurchaseSql, [productId, limit]);
    return scrub(rows);
  },

  // Cold-start recommendation fallback: top-rated products (optionally in a
  // category), excluding one product.
  async topRated({ category, excludeId, limit = 4 }) {
    const params = [];
    const where = [];
    if (category) {
      params.push(category);
      where.push(`category = $${params.length}`);
    }
    if (excludeId) {
      params.push(excludeId);
      where.push(`id <> $${params.length}`);
    }
    params.push(limit);
    const { rows } = await pool.query(
      `SELECT * FROM products` +
        (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
        ` ORDER BY rating DESC NULLS LAST, price ASC LIMIT $${params.length}`,
      params
    );
    return scrub(rows);
  },

  // F2 — Budget basket candidates within a per-item price ceiling.
  async budgetCandidates({ category, maxPrice, limit = 60 }) {
    const params = [];
    const where = [];
    if (category) {
      params.push(category);
      where.push(`category = $${params.length}`);
    }
    if (maxPrice != null) {
      params.push(maxPrice);
      where.push(`price <= $${params.length}`);
    }
    params.push(limit);
    const { rows } = await pool.query(
      `SELECT * FROM products` +
        (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
        ` ORDER BY rating DESC NULLS LAST, price ASC LIMIT $${params.length}`,
      params
    );
    return scrub(rows);
  },

  // Audit/analytics: record every AI interaction. Never throws into the request
  // path (the table may not exist yet on an un-migrated database).
  async logAiQuery(entry) {
    try {
      await pool.query(
        `INSERT INTO ai_query_log (feature, nl_text, intent, generated_sql, result_count, engine)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          entry.feature,
          entry.nl_text || null,
          entry.intent ? JSON.stringify(entry.intent) : null,
          entry.generated_sql || null,
          entry.result_count ?? null,
          entry.engine || null,
        ]
      );
    } catch (err) {
      if (process.env.AI_DEBUG) console.warn("ai_query_log insert skipped:", err.message);
    }
  },

  async getAiLog(limit = 50) {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM ai_query_log ORDER BY created_at DESC LIMIT $1`,
        [limit]
      );
      return rows;
    } catch {
      return [];
    }
  },

  // ---- Customer care (AI support assistant) ----

  async getOrder(id) {
    const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1", [id]);
    return rows[0] || null;
  },

  async createTicket(entry) {
    const { rows } = await pool.query(
      `INSERT INTO support_ticket (order_id, topic, message, resolution, status, refund_amount)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        entry.order_id || null,
        entry.topic,
        entry.message || null,
        entry.resolution || null,
        entry.status || "Open",
        entry.refund_amount ?? null,
      ]
    );
    return rows[0];
  },

  async getTickets(limit = 50) {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM support_ticket ORDER BY created_at DESC LIMIT $1`,
        [limit]
      );
      return rows;
    } catch {
      return [];
    }
  },

  // ---- Users (suppliers & delivery persons) ----

  async getUserByEmail(email) {
    const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    return rows[0] || null;
  },

  async checkPassword(plainText, hash) {
    return bcrypt.compare(plainText, hash);
  },

  async getUserById(id) {
    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
    return rows[0] || null;
  },

  async updateUserProfile(id, { name, phone, address }) {
    const { rows } = await pool.query(
      `UPDATE users SET name = COALESCE($1, name), phone = COALESCE($2, phone),
       address = COALESCE($3, address) WHERE id = $4 RETURNING *`,
      [name || null, phone || null, address || null, id]
    );
    return rows[0] || null;
  },

  async updateUserPassword(id, newPassword) {
    const hashed = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.query("UPDATE users SET password = $1 WHERE id = $2", [hashed, id]);
  },

  async createUser({ id, name, email, password, role, phone, address }) {
    const hashed = await bcrypt.hash(password, SALT_ROUNDS);
    const { rows } = await pool.query(
      `INSERT INTO users (id, name, email, password, role, phone, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [id, name, email, hashed, role, phone || null, address || null]
    );
    return rows[0];
  },

  async getUsers(role) {
    const { rows } = await pool.query(
      "SELECT id, name, email, role, status, created_at FROM users WHERE role = $1 ORDER BY created_at DESC",
      [role]
    );
    return rows;
  },

  // ---- Supplier applications ----

  async createApplication({ id, name, email, business_name, reason }) {
    const { rows } = await pool.query(
      `INSERT INTO supplier_applications (id, name, email, business_name, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, name, email, business_name, reason || null]
    );
    return rows[0];
  },

  async getSupplierApplications(status) {
    const { rows } = status
      ? await pool.query(
          "SELECT * FROM supplier_applications WHERE status = $1 ORDER BY created_at DESC",
          [status]
        )
      : await pool.query(
          "SELECT * FROM supplier_applications ORDER BY created_at DESC"
        );
    return rows;
  },

  async updateApplicationStatus(id, status) {
    const { rows } = await pool.query(
      "UPDATE supplier_applications SET status = $1 WHERE id = $2 RETURNING *",
      [status, id]
    );
    return rows[0] || null;
  },

  // ---- Supplier product methods ----

  async getProductsBySupplier(supplierId) {
    const { rows } = await pool.query(
      "SELECT * FROM products WHERE supplier_id = $1 ORDER BY created_at DESC",
      [supplierId]
    );
    return scrub(rows);
  },

  async addProductForSupplier(product, supplierId) {
    const id = makeId("p");
    const { rows } = await pool.query(
      `INSERT INTO products (id, name, price, category, stock, rating, description, image_url, supplier_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        id,
        product.name,
        product.price,
        product.category,
        product.stock ?? 0,
        product.rating ?? 0,
        product.description ?? "",
        product.image_url ?? null,
        supplierId,
      ]
    );
    return scrub(rows)[0];
  },

  async updateProductForSupplier(id, patch, supplierId) {
    const fields = ["name", "price", "category", "stock", "rating", "description", "image_url"];
    const sets = [];
    const values = [];
    let i = 1;
    for (const f of fields) {
      if (patch[f] !== undefined) {
        sets.push(`${f} = $${i++}`);
        values.push(patch[f]);
      }
    }
    if (sets.length === 0) return this.getProduct(id);
    values.push(id, supplierId);
    const { rows } = await pool.query(
      `UPDATE products SET ${sets.join(", ")} WHERE id = $${i} AND supplier_id = $${i + 1} RETURNING *`,
      values
    );
    return rows[0] || null;
  },

  async deleteProductForSupplier(id, supplierId) {
    const { rowCount } = await pool.query(
      "DELETE FROM products WHERE id = $1 AND supplier_id = $2",
      [id, supplierId]
    );
    return rowCount > 0;
  },

  async getOrdersByProductIds(productIds) {
    if (!productIds.length) return [];
    const { rows } = await pool.query(
      `SELECT DISTINCT o.* FROM orders o, jsonb_array_elements(o.items) elem
       WHERE elem->>'id' = ANY($1::text[])
       ORDER BY o.date DESC`,
      [productIds]
    );
    return rows;
  },

  // ---- Delivery methods ----

  async getOrdersByDeliveryPerson(deliveryPersonId, delivered = false) {
    const { rows } = delivered
      ? await pool.query(
          `SELECT * FROM orders WHERE delivery_person_id = $1 AND delivery_status = 'Delivered'
           ORDER BY date DESC`,
          [deliveryPersonId]
        )
      : await pool.query(
          `SELECT * FROM orders WHERE delivery_person_id = $1 AND delivery_status != 'Delivered'
           ORDER BY date DESC`,
          [deliveryPersonId]
        );
    return rows;
  },

  async updateDeliveryStatus(orderId, deliveryStatus) {
    const extraSets = deliveryStatus === "Delivered" ? ", status = 'Delivered'" : "";
    const { rows } = await pool.query(
      `UPDATE orders SET delivery_status = $1${extraSets} WHERE id = $2 RETURNING *`,
      [deliveryStatus, orderId]
    );
    return rows[0] || null;
  },

  async assignDeliveryPerson(orderId, deliveryPersonId) {
    const { rows } = await pool.query(
      `UPDATE orders SET delivery_person_id = $1, delivery_status = 'Assigned',
       status = 'Processing' WHERE id = $2 RETURNING *`,
      [deliveryPersonId, orderId]
    );
    return rows[0] || null;
  },

  async cancelOrder(orderId, userEmail) {
    const { rows } = await pool.query(
      `UPDATE orders SET status = 'Cancelled'
       WHERE id = $1
         AND delivery_status IN ('Pending', 'Assigned')
         AND customer->>'email' = $2
       RETURNING *`,
      [orderId, userEmail]
    );
    if (!rows.length) throw new Error("Cannot cancel: order not found, already picked up, or not yours.");
    return rows[0];
  },

  /* ── Reviews ── */

  async hasOrdered(email, productId) {
    const { rows } = await pool.query(
      `SELECT EXISTS (
         SELECT 1 FROM orders o, jsonb_array_elements(o.items) elem
         WHERE o.customer->>'email' = $1
           AND elem->>'id' = $2
       ) AS ordered`,
      [email, productId]
    );
    return rows[0]?.ordered === true;
  },

  async getReviews(productId) {
    const { rows } = await pool.query(
      `SELECT r.id, r.product_id, r.user_id, r.rating, r.body, r.created_at, r.updated_at,
              u.name AS reviewer_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1
       ORDER BY r.created_at DESC`,
      [productId]
    );
    return rows;
  },

  async getMyReview(productId, userId) {
    const { rows } = await pool.query(
      `SELECT * FROM reviews WHERE product_id = $1 AND user_id = $2`,
      [productId, userId]
    );
    return rows[0] || null;
  },

  async addReview(productId, userId, { rating, body }) {
    const { rows } = await pool.query(
      `INSERT INTO reviews (product_id, user_id, rating, body)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [productId, userId, rating, body || null]
    );
    await this._recomputeRating(productId);
    return rows[0];
  },

  async updateReview(productId, userId, { rating, body }) {
    const { rows } = await pool.query(
      `UPDATE reviews SET rating = $1, body = $2, updated_at = NOW()
       WHERE product_id = $3 AND user_id = $4 RETURNING *`,
      [rating, body || null, productId, userId]
    );
    await this._recomputeRating(productId);
    return rows[0] || null;
  },

  async deleteReview(productId, userId) {
    await pool.query(
      `DELETE FROM reviews WHERE product_id = $1 AND user_id = $2`,
      [productId, userId]
    );
    await this._recomputeRating(productId);
  },

  async _recomputeRating(productId) {
    await pool.query(
      `UPDATE products SET
         rating       = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE product_id = $1), 0),
         review_count = (SELECT COUNT(*) FROM reviews WHERE product_id = $1)
       WHERE id = $1`,
      [productId]
    );
  },

  // ---- Addresses (buyer address book) ----

  async getAddresses(userId) {
    const { rows } = await pool.query(
      `SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at ASC`,
      [userId]
    );
    return rows;
  },

  async addAddress(userId, { label, door_no, street, area, district, state, pincode, is_default }) {
    if (is_default) {
      await pool.query(`UPDATE addresses SET is_default = FALSE WHERE user_id = $1`, [userId]);
    }
    const { rows } = await pool.query(
      `INSERT INTO addresses (user_id, label, door_no, street, area, district, state, pincode, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [userId, label || null, door_no || null, street || null, area || null,
       district || null, state || null, pincode || null, is_default || false]
    );
    return rows[0];
  },

  async removeAddress(id, userId) {
    const { rowCount } = await pool.query(
      `DELETE FROM addresses WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    return rowCount > 0;
  },

  async setDefaultAddress(id, userId) {
    await pool.query(`UPDATE addresses SET is_default = FALSE WHERE user_id = $1`, [userId]);
    const { rows } = await pool.query(
      `UPDATE addresses SET is_default = TRUE WHERE id = $1 AND user_id = $2 RETURNING *`,
      [id, userId]
    );
    return rows[0] || null;
  },

  // ---- Stored-procedure wrappers ----

  // Atomic: stock-lock → order insert → order_items → payment → stock decrement.
  // payment = { razorpayOrderId, razorpayPaymentId, currency } or null.
  async placeOrderSP(items, customer, total, payment) {
    const { rows } = await pool.query(
      `SELECT place_order($1::jsonb, $2::jsonb, $3::integer, $4::jsonb) AS order_id`,
      [JSON.stringify(items), JSON.stringify(customer), total,
       payment ? JSON.stringify(payment) : null]
    );
    // Return full order row
    const orderId = rows[0].order_id;
    const { rows: orderRows } = await pool.query(
      `SELECT o.*, u.name AS delivery_name, u.phone AS delivery_phone
       FROM orders o
       LEFT JOIN users u ON u.id = o.delivery_person_id
       WHERE o.id = $1`,
      [orderId]
    );
    return orderRows[0];
  },

  // Atomic: ownership check → status = Cancelled → stock restore.
  // userEmail = null to skip ownership check (admin use).
  async cancelOrderSafe(orderId, userEmail) {
    await pool.query(
      `SELECT cancel_order_safe($1, $2)`,
      [orderId, userEmail || null]
    );
    const { rows } = await pool.query(
      `SELECT o.*, u.name AS delivery_name, u.phone AS delivery_phone
       FROM orders o
       LEFT JOIN users u ON u.id = o.delivery_person_id
       WHERE o.id = $1`,
      [orderId]
    );
    return rows[0] || null;
  },

  async getPaymentByOrderId(orderId) {
    const { rows } = await pool.query(
      `SELECT * FROM payments WHERE order_id = $1 LIMIT 1`,
      [orderId]
    );
    return rows[0] || null;
  },

  async updatePaymentStatus(orderId, status) {
    await pool.query(
      `UPDATE payments SET status = $2 WHERE order_id = $1`,
      [orderId, status]
    );
  },

  // Atomic: mark application approved + insert supplier user.
  // Caller must bcrypt the password before passing.
  async approveSupplierApp(appId, userId, passwordHash) {
    const { rows } = await pool.query(
      `SELECT approve_supplier_app($1, $2, $3) AS user_id`,
      [appId, userId, passwordHash]
    );
    return rows[0].user_id;
  },
};
