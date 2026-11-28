import { useEffect, useState } from "react";
import { api, inr, monogram } from "../api.js";
import { rules } from "../validate.js";
import PasswordInput from "../components/PasswordInput.jsx";

const BLANK = { name: "", price: "", category: "Electronics", stock: "", description: "", image_url: "" };
const CATEGORIES = ["Electronics", "Fashion", "Home", "Books", "Beauty", "Sports", "Toys", "Grocery"];
const TOKEN_KEY = "shopsphere_supplier_token";
const USER_KEY = "shopsphere_supplier_user";

export default function Supplier({ notify }) {
  const [authed, setAuthed] = useState(() => !!sessionStorage.getItem(TOKEN_KEY));

  if (!authed)
    return <SupplierLogin onSuccess={() => setAuthed(true)} notify={notify} />;
  return <SupplierPanel notify={notify} onSignOut={() => setAuthed(false)} />;
}

/* ---------- Login ---------- */
function SupplierLogin({ onSuccess, notify }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: "" });
  };

  function validate() {
    const e = {};
    e.email = rules.required(form.email, "Email") || rules.email(form.email);
    e.password = rules.required(form.password, "Password");
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await api.supplierLogin({ email: form.email, password: form.password });
      sessionStorage.removeItem("shopsphere_user_token");
      sessionStorage.removeItem("shopsphere_user");
      sessionStorage.removeItem("shopsphere_delivery_token");
      sessionStorage.removeItem("shopsphere_delivery_user");
      sessionStorage.setItem(TOKEN_KEY, res.token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(res.user));
      window.dispatchEvent(new Event("sessionchange"));
      notify("Signed in as supplier");
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand" data-role="supplier" aria-hidden="true">
        <div className="auth-brand-inner">
          <div className="auth-brand-logo">ShopSphere<span>.in</span></div>
          <p className="auth-brand-tagline">List it.<br />Sell it.<br />Grow it.</p>
          <ul className="auth-brand-list">
            <li>✦ Add &amp; manage your product catalogue</li>
            <li>✦ Track every order containing your items</li>
            <li>✦ Monitor revenue excluding cancellations</li>
            <li>✦ Apply from the homepage to get started</li>
          </ul>
        </div>
      </div>
      <div className="auth-card">
        <h1 style={{ fontSize: "1.6rem", fontWeight: 700, margin: 0 }}>Supplier sign in</h1>
        <p className="sub" style={{ color: "var(--muted)", marginTop: 4 }}>Manage your products and track orders.</p>
        <form onSubmit={submit} className="form" noValidate>
          <label>
            Email
            <input type="email" value={form.email} onChange={set("email")} autoComplete="email" className={errs.email ? "input-error" : ""} />
            {errs.email && <span className="field-error">{errs.email}</span>}
          </label>
          <label>
            Password
            <PasswordInput value={form.password} onChange={set("password")} autoComplete="current-password" className={errs.password ? "input-error" : ""} />
            {errs.password && <span className="field-error">{errs.password}</span>}
          </label>
          {error && <div className="state state-error">{error}</div>}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="auth-switch" style={{ marginTop: 8 }}>
          Don&rsquo;t have an account?{" "}
          <a href="/" className="link-btn">Apply from the homepage</a>
        </p>
      </div>
    </div>
  );
}

/* ---------- Dashboard ---------- */
function SupplierPanel({ notify, onSignOut }) {
  const [tab, setTab] = useState("products");
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const user = JSON.parse(sessionStorage.getItem(USER_KEY) || "{}");

  const loadProducts = () => api.supplier.getProducts().then(setProducts).catch((e) => setError(e.message));
  const loadOrders = () => api.supplier.getOrders().then(setOrders).catch((e) => setError(e.message));

  useEffect(() => { loadProducts(); loadOrders(); }, []);

  const signOut = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event("sessionchange"));
    onSignOut();
  };

  const revenue = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  return (
    <div className="admin">
      <div className="admin-head">
        <h1>Supplier dashboard</h1>
      </div>

      <div className="stat-grid">
        <button className="stat-card stat-card-btn" onClick={() => setTab("products")}>
          <div className="stat-num">{products.length}</div>
          <div className="stat-label">My products</div>
        </button>
        <button className="stat-card stat-card-btn" onClick={() => setTab("orders")}>
          <div className="stat-num">{orders.length}</div>
          <div className="stat-label">Orders with my products</div>
        </button>
        <div className="stat-card">
          <div className="stat-num accent">{inr(revenue)}</div>
          <div className="stat-label">Revenue (excl. cancelled)</div>
        </div>
      </div>

      <div className="admin-tabs">
        <button className={`admin-tab ${tab === "products" ? "active" : ""}`} onClick={() => setTab("products")}>
          My Products <span className="tab-count">{products.length}</span>
        </button>
        <button className={`admin-tab ${tab === "orders" ? "active" : ""}`} onClick={() => setTab("orders")}>
          My Orders <span className="tab-count">{orders.length}</span>
        </button>
      </div>

      {error && <div className="state state-error">{error}</div>}

      {tab === "products" && (
        <SupplierProductsTab products={products} notify={notify} reload={loadProducts} setError={setError} />
      )}
      {tab === "orders" && <SupplierOrdersTab orders={orders} />}
    </div>
  );
}

/* ---------- Products tab ---------- */
function SupplierProductsTab({ products, notify, reload, setError }) {
  const [form, setForm] = useState(BLANK);
  const [editingId, setEditingId] = useState(null);
  const [errs, setErrs] = useState({});
  const [stockEdits, setStockEdits] = useState({});

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: "" });
  };

  const reset = () => { setForm(BLANK); setEditingId(null); setErrs({}); };

  function validate() {
    const e = {};
    e.name = rules.required(form.name, "Name") || rules.minLen(form.name, 2, "Name");
    e.price = rules.required(form.price, "Price") || rules.number(form.price, "Price");
    e.stock = rules.required(form.stock, "Stock") || rules.integer(form.stock, "Stock");
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setError("");
    try {
      if (editingId) {
        await api.supplier.updateProduct(editingId, form);
        notify(`Updated "${form.name}"`);
      } else {
        await api.supplier.addProduct(form);
        notify(`Added "${form.name}"`);
      }
      reset();
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const edit = (p) => {
    setEditingId(p.id);
    setForm({ name: p.name, price: p.price, category: p.category, stock: p.stock, description: p.description, image_url: p.image_url || "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const del = async (p) => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    try {
      await api.supplier.deleteProduct(p.id);
      notify(`Deleted "${p.name}"`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const saveStock = async (p) => {
    const newStock = parseInt(stockEdits[p.id], 10);
    if (isNaN(newStock) || newStock < 0) return;
    try {
      await api.supplier.updateProduct(p.id, { ...p, stock: newStock });
      notify(`Stock updated: "${p.name}" → ${newStock}`);
      setStockEdits((s) => { const n = { ...s }; delete n[p.id]; return n; });
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <form className="form admin-form" onSubmit={submit} noValidate>
        <h3>{editingId ? "Edit product" : "Add new product"}</h3>
        <label>
          Name
          <input value={form.name} onChange={set("name")} className={errs.name ? "input-error" : ""} />
          {errs.name && <span className="field-error">{errs.name}</span>}
        </label>
        <div className="form-row">
          <label>
            Price (₹)
            <input type="number" min="0" value={form.price} onChange={set("price")} className={errs.price ? "input-error" : ""} />
            {errs.price && <span className="field-error">{errs.price}</span>}
          </label>
          <label>
            Stock
            <input type="number" min="0" value={form.stock} onChange={set("stock")} className={errs.stock ? "input-error" : ""} />
            {errs.stock && <span className="field-error">{errs.stock}</span>}
          </label>
          <label>Category
            <select value={form.category} onChange={set("category")}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label>Description <textarea rows={2} value={form.description} onChange={set("description")} /></label>
        <label>
          Image URL <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
          <input value={form.image_url} onChange={set("image_url")} placeholder="https://…" />
        </label>
        <div className="row-btns">
          <button type="submit" className="btn btn-primary">{editingId ? "Save changes" : "Add product"}</button>
          {editingId && <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>}
        </div>
      </form>

      <div className="admin-table">
        <div className="admin-tr admin-th admin-th-products">
          <span>Product</span><span>Category</span><span>Price</span><span>Stock</span><span></span>
        </div>
        {products.length === 0 && <div className="admin-tr">No products yet. Add your first product above.</div>}
        {products.map((p) => {
          const editing = p.id in stockEdits;
          const stockVal = editing ? stockEdits[p.id] : p.stock;
          const isLow = p.stock > 0 && p.stock <= 5;
          const isOut = p.stock === 0;
          return (
            <div key={p.id} className="admin-tr admin-tr-products">
              <span className="admin-name"><span className="admin-mono">{monogram(p.name)}</span> {p.name}</span>
              <span>{p.category}</span>
              <span>{inr(p.price)}</span>
              <span className="admin-stock-cell">
                <span className={`stock-pill ${isOut ? "stock-out" : isLow ? "stock-low" : ""}`}>{p.stock}</span>
                <span className="admin-stock-controls">
                  <button className="stock-btn" title="Decrease stock"
                    onClick={() => setStockEdits((s) => ({ ...s, [p.id]: Math.max(0, (s[p.id] ?? p.stock) - 1) }))}>−</button>
                  <input
                    className="stock-input"
                    type="number" min="0"
                    value={stockVal}
                    onChange={(e) => setStockEdits((s) => ({ ...s, [p.id]: e.target.value }))}
                  />
                  <button className="stock-btn" title="Increase stock"
                    onClick={() => setStockEdits((s) => ({ ...s, [p.id]: (s[p.id] ?? p.stock) + 1 }))}>+</button>
                  {editing && (
                    <button className="stock-btn stock-save" onClick={() => saveStock(p)}>✓</button>
                  )}
                </span>
              </span>
              <span className="admin-actions">
                <button className="link-btn" onClick={() => edit(p)}>Edit</button>
                <button className="link-btn danger" onClick={() => del(p)}>Delete</button>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Orders tab ---------- */
function SupplierOrdersTab({ orders }) {
  if (!orders.length)
    return <div className="empty"><h2>No orders yet</h2><p>Orders containing your products will appear here.</p></div>;

  return (
    <div className="orders">
      {orders.map((o) => {
        const items = Array.isArray(o.items) ? o.items : [];
        const customer = o.customer || {};
        return (
          <div key={o.id} className="order-card">
            <div className="order-head">
              <span><strong>#{o.id}</strong> &middot; {new Date(o.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              <span className="status-badge" data-status={o.status}>{o.status}</span>
            </div>
            <div className="order-items">
              {items.map((it, i) => <span key={i} className="order-chip">{it.name} × {it.qty}</span>)}
            </div>
            <div className="order-foot">
              <div>
                {customer.name && <div className="muted">{customer.name}{customer.email ? ` · ${customer.email}` : ""}</div>}
                <strong>{inr(o.total)}</strong>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
