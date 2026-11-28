import { useEffect, useState } from "react";
import { api, inr, monogram } from "../api.js";
import { rules } from "../validate.js";
import PasswordInput from "../components/PasswordInput.jsx";

const BLANK = {
  name: "",
  price: "",
  category: "Electronics",
  stock: "",
  description: "",
  image_url: "",
};
const CATEGORIES = ["Electronics", "Fashion", "Home", "Books", "Beauty", "Sports", "Toys", "Grocery"];
const STATUSES = ["Confirmed", "Processing", "Shipped", "Delivered", "Cancelled", "Refund Initiated"];
const AUTH_KEY = "shopsphere_admin";

export default function Admin({ notify }) {
  const [authed, setAuthed] = useState(
    () => sessionStorage.getItem(AUTH_KEY) === "1"
  );

  if (!authed)
    return <AdminLogin onSuccess={() => setAuthed(true)} notify={notify} />;
  return <AdminPanel notify={notify} onSignOut={() => setAuthed(false)} />;
}

/* ---------- Login gate ---------- */
function AdminLogin({ onSuccess, notify }) {
  const [form, setForm] = useState({ userId: "", password: "" });
  const [errs, setErrs] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: "" });
  };

  function validate() {
    const e = {};
    e.userId = rules.required(form.userId, "User ID");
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
      await api.login({ userId: form.userId, password: form.password });
      sessionStorage.setItem(AUTH_KEY, "1");
      window.dispatchEvent(new Event("sessionchange"));
      notify("Signed in as admin");
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand" aria-hidden="true">
        <div className="auth-brand-inner">
          <div className="auth-brand-logo">ShopSphere<span>.in</span></div>
          <p className="auth-brand-tagline">Manage the<br />entire store<br />effortlessly.</p>
          <ul className="auth-brand-list">
            <li>✦ Full product catalogue control</li>
            <li>✦ Oversee &amp; manage all orders</li>
            <li>✦ Assign delivery partners instantly</li>
            <li>✦ Approve supplier applications</li>
          </ul>
        </div>
      </div>
      <div className="auth-card">
        <h1 style={{ fontSize: "1.6rem", fontWeight: 700, margin: 0 }}>Admin sign in</h1>
        <p className="sub" style={{ color: "var(--muted)", marginTop: 4 }}>Admin access is required to manage the store.</p>
        <form onSubmit={submit} className="form" noValidate>
          <label>
            User ID
            <input value={form.userId} onChange={set("userId")} autoComplete="username" className={errs.userId ? "input-error" : ""} />
            {errs.userId && <span className="field-error">{errs.userId}</span>}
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
          Demo credentials — User ID: <strong>admin</strong>, Password: <strong>1234</strong>
        </p>
      </div>
    </div>
  );
}

/* ---------- Dashboard shell ---------- */
function AdminPanel({ notify, onSignOut }) {
  const [tab, setTab] = useState("products");
  const [stockPreset, setStockPreset] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [deliveryPersons, setDeliveryPersons] = useState([]);
  const [error, setError] = useState("");

  const goProducts = (filter = null) => {
    setTab("products");
    setStockPreset(filter);
    setTimeout(() => document.getElementById("admin-list-anchor")?.scrollIntoView({ behavior: "smooth" }), 80);
  };
  const goOrders = () => {
    setTab("orders");
    setTimeout(() => document.getElementById("admin-list-anchor")?.scrollIntoView({ behavior: "smooth" }), 80);
  };

  const loadProducts = () =>
    api.listProducts().then(setProducts).catch((e) => setError(e.message));
  const loadOrders = () =>
    api.admin.getOrders().then(setOrders).catch((e) => setError(e.message));
  const loadDeliveryPersons = () =>
    api.admin.getDeliveryPersons().then(setDeliveryPersons).catch(() => {});

  useEffect(() => {
    loadProducts();
    loadOrders();
    loadDeliveryPersons();
  }, []);

  const signOut = () => {
    sessionStorage.removeItem(AUTH_KEY);
    localStorage.removeItem("shopsphere_cart");
    window.dispatchEvent(new Event("sessionchange"));
    onSignOut();
  };

  const revenue = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const lowStockCount = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
  const outOfStockCount = products.filter((p) => p.stock === 0).length;

  return (
    <div className="admin">
      <div className="admin-head">
        <h1>Admin dashboard</h1>
        <button className="btn btn-ghost btn-sm" onClick={signOut} style={{ display:"flex", alignItems:"center", gap:6 }}>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Sign out
        </button>
      </div>

      <div className="stat-grid">
        <button className="stat-card stat-card-btn" onClick={() => goProducts()}>
          <div className="stat-num">{products.length}</div>
          <div className="stat-label">Products listed</div>
        </button>
        <button className="stat-card stat-card-btn" onClick={goOrders}>
          <div className="stat-num">{orders.length}</div>
          <div className="stat-label">Orders recorded</div>
        </button>
        <button className="stat-card stat-card-btn" onClick={goOrders}>
          <div className="stat-num accent">{inr(revenue)}</div>
          <div className="stat-label">Revenue (excl. cancelled)</div>
        </button>
        <button className="stat-card stat-card-warn stat-card-btn" onClick={() => goProducts("low")}>
          <div className="stat-num warn">{lowStockCount}</div>
          <div className="stat-label">Low stock (1–5 left)</div>
        </button>
        <button className="stat-card stat-card-danger stat-card-btn" onClick={() => goProducts("out")}>
          <div className="stat-num danger">{outOfStockCount}</div>
          <div className="stat-label">Out of stock</div>
        </button>
      </div>

      <div className="admin-tabs">
        <button
          className={`admin-tab ${tab === "products" ? "active" : ""}`}
          onClick={() => setTab("products")}
        >
          Products <span className="tab-count">{products.length}</span>
        </button>
        <button
          className={`admin-tab ${tab === "orders" ? "active" : ""}`}
          onClick={() => setTab("orders")}
        >
          Orders <span className="tab-count">{orders.length}</span>
        </button>
        <button
          className={`admin-tab ${tab === "delivery" ? "active" : ""}`}
          onClick={() => setTab("delivery")}
        >
          Delivery <span className="tab-count">{deliveryPersons.length}</span>
        </button>
      </div>

      {error && <div className="state state-error">{error}</div>}

      {tab === "products" && (
        <ProductsTab
          products={products}
          notify={notify}
          reload={loadProducts}
          setError={setError}
          stockPreset={stockPreset}
        />
      )}
      {tab === "orders" && (
        <OrdersTab
          orders={orders}
          deliveryPersons={deliveryPersons}
          notify={notify}
          reload={loadOrders}
          setError={setError}
        />
      )}
      {tab === "delivery" && (
        <DeliveryTab
          persons={deliveryPersons}
          notify={notify}
          reload={loadDeliveryPersons}
          setError={setError}
        />
      )}
    </div>
  );
}

/* ---------- Products CRUD ---------- */
function ProductsTab({ products, notify, reload, setError, stockPreset }) {
  const [form, setForm] = useState(BLANK);
  const [editingId, setEditingId] = useState(null);
  const [errs, setErrs] = useState({});
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [stockFilter, setStockFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [stockEdits, setStockEdits] = useState({});

  useEffect(() => { if (stockPreset) setStockFilter(stockPreset); }, [stockPreset]);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: "" });
  };

  const reset = () => { setForm(BLANK); setEditingId(null); setErrs({}); };

  function validate() {
    const e = {};
    e.name = rules.required(form.name, "Name");
    e.price = rules.required(form.price, "Price") || rules.number(form.price, "Price");
    e.stock = rules.required(form.stock, "Stock") || rules.integer(form.stock, "Stock");
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    try {
      if (editingId) {
        await api.updateProduct(editingId, form);
        notify(`Updated "${form.name}"`);
      } else {
        await api.createProduct(form);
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
      await api.deleteProduct(p.id);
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
      await api.updateProduct(p.id, { ...p, stock: newStock });
      notify(`Stock updated: "${p.name}" → ${newStock}`);
      setStockEdits((s) => { const n = { ...s }; delete n[p.id]; return n; });
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const filtered = products.filter((p) => {
    const matchSearch = !search.trim() || p.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = catFilter === "All" || p.category === catFilter;
    const matchStock =
      stockFilter === "all" ? true :
      stockFilter === "out" ? p.stock === 0 :
      stockFilter === "low" ? p.stock > 0 && p.stock <= 5 :
      p.stock > 5;
    const matchSupplier =
      supplierFilter === "all" ? true :
      supplierFilter === "none" ? !p.supplier_id :
      p.supplier_id === supplierFilter;
    return matchSearch && matchCat && matchStock && matchSupplier;
  });

  // Unique suppliers for filter dropdown
  const supplierOptions = Array.from(
    new Map(products.filter((p) => p.supplier_id).map((p) => [p.supplier_id, p.supplier_name || p.supplier_id])).entries()
  );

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
          <label>
            Category
            <select value={form.category} onChange={set("category")}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label>
          Description
          <textarea rows={2} value={form.description} onChange={set("description")} />
        </label>
        <label>
          Image URL <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
          <input value={form.image_url} onChange={set("image_url")} placeholder="https://…" />
        </label>
        <div className="row-btns">
          <button type="submit" className="btn btn-primary">{editingId ? "Save changes" : "Add product"}</button>
          {editingId && <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>}
        </div>
      </form>

      {/* ── Filter bar ── */}
      <div id="admin-list-anchor" className="admin-filter-bar">
        <input
          className="admin-search-input"
          placeholder="🔍  Search products…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="admin-filter-select">
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} className="admin-filter-select">
          <option value="all">All stock</option>
          <option value="out">Out of stock (0)</option>
          <option value="low">Low stock (1–5)</option>
          <option value="ok">In stock (&gt;5)</option>
        </select>
        <select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} className="admin-filter-select">
          <option value="all">All suppliers</option>
          <option value="none">No supplier (admin)</option>
          {supplierOptions.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <span className="muted" style={{ fontSize: "0.82rem", alignSelf: "center" }}>
          {filtered.length} / {products.length} products
        </span>
      </div>

      <div className="admin-table">
        <div className="admin-tr admin-th admin-th-products">
          <span>Product</span>
          <span>Supplier</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span></span>
        </div>
        {filtered.length === 0 && (
          <div className="admin-tr muted" style={{ padding: "16px" }}>No products match your filters.</div>
        )}
        {filtered.map((p) => {
          const editing = p.id in stockEdits;
          const stockVal = editing ? stockEdits[p.id] : p.stock;
          const isLow = p.stock > 0 && p.stock <= 5;
          const isOut = p.stock === 0;
          return (
            <div key={p.id} className="admin-tr admin-tr-products">
              <span className="admin-name">
                <span className="admin-mono">{monogram(p.name)}</span> {p.name}
              </span>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                {p.supplier_name || <em style={{ opacity: 0.5 }}>Admin</em>}
              </span>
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

/* ---------- Orders management ---------- */
function OrdersTab({ orders, deliveryPersons, notify, reload, setError }) {
  const changeStatus = async (o, status) => {
    try {
      await api.updateOrderStatus(o.id, status);
      notify(`Order ${o.id} → ${status}`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const assign = async (o, deliveryPersonId) => {
    if (!deliveryPersonId) return;
    try {
      await api.admin.assignDeliveryPerson(o.id, deliveryPersonId);
      notify(`Assigned delivery person to order ${o.id}`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const del = async (o) => {
    if (!confirm(`Delete order ${o.id}?`)) return;
    try {
      await api.deleteOrder(o.id);
      notify(`Deleted order ${o.id}`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const cancel = async (o) => {
    if (!confirm(`Cancel order #${o.id}? A refund will be initiated if the order was paid.`)) return;
    try {
      await api.updateOrderStatus(o.id, "Cancelled");
      notify(`Order #${o.id} cancelled — refund initiated`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!orders.length) {
    return (
      <div className="empty">
        <h2>No orders yet</h2>
        <p>Orders placed by customers will appear here as they come in.</p>
      </div>
    );
  }

  return (
    <div id="admin-list-anchor" className="orders">
      {orders.map((o) => {
        const items = Array.isArray(o.items) ? o.items : [];
        const customer = o.customer || {};
        return (
          <div key={o.id} className={`order-card ${o.status === "Cancelled" ? "order-card-cancelled" : ""}`}>
            <div className="order-head">
              <span>
                <strong>#{o.id}</strong> &middot;{" "}
                {new Date(o.date).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {o.status === "Cancelled" && o.payment?.paymentId && (
                  <span className="status-badge" data-status="Refund Initiated">Refund Initiated</span>
                )}
                <span className="status-badge" data-status={o.status}>
                  {o.status}
                </span>
              </div>
            </div>

            <div className="order-items">
              {items.map((it, i) => (
                <span key={i} className="order-chip">
                  {it.name} × {it.qty}
                </span>
              ))}
            </div>

            <div className="order-foot">
              <div>
                {customer.name && (
                  <div className="muted">
                    {customer.name}
                    {customer.email ? ` · ${customer.email}` : ""}
                  </div>
                )}
                <strong>{inr(o.total)}</strong>
                {o.delivery_status && o.delivery_status !== "Pending" && (
                  <div className="muted" style={{ marginTop: 4 }}>
                    Delivery: <span className="status-badge" data-status={o.delivery_status}>{o.delivery_status}</span>
                  </div>
                )}
                {o.delivery_name && (
                  <div className="muted" style={{ marginTop: 2, fontSize: "0.82rem" }}>
                    Partner: {o.delivery_name}{o.delivery_phone ? ` · ${o.delivery_phone}` : ""}
                  </div>
                )}
              </div>
              <div className="order-controls">
                {/* Lock reassignment once delivery partner has picked up */}
                {deliveryPersons.length > 0 && !["Picked Up","Out for Delivery","Delivered"].includes(o.delivery_status) && o.status !== "Cancelled" && (
                  <select
                    className="status-select"
                    value={o.delivery_person_id || ""}
                    onChange={(e) => assign(o, e.target.value)}
                  >
                    <option value="">
                      {o.delivery_person_id ? "Reassign delivery…" : "Assign delivery…"}
                    </option>
                    {deliveryPersons.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
                {o.status !== "Cancelled" && o.status !== "Delivered" && (
                  <button className="link-btn danger" onClick={() => cancel(o)}>
                    Cancel order
                  </button>
                )}
                <button className="link-btn" style={{ opacity: 0.45, fontSize: "0.78rem" }} onClick={() => del(o)}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Delivery Persons tab ---------- */
function DeliveryTab({ persons, notify, reload, setError }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (errs[k]) setErrs({ ...errs, [k]: "" });
  };

  function validate() {
    const e = {};
    e.name = rules.required(form.name, "Name") || rules.minLen(form.name, 2, "Name");
    e.email = rules.required(form.email, "Email") || rules.email(form.email);
    e.password = rules.required(form.password, "Password") || rules.minLen(form.password, 6, "Password");
    e.confirm = rules.required(form.confirm, "Confirm password") ||
      (form.confirm !== form.password ? "Passwords do not match" : "");
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      await api.admin.addDeliveryPerson(form);
      notify(`Created delivery account for ${form.name}`);
      setForm({ name: "", email: "", phone: "", password: "", confirm: "" });
      setErrs({});
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form className="form admin-form" onSubmit={submit} noValidate>
        <h3>Add delivery partner</h3>
        <div className="form-row">
          <label>
            Name
            <input value={form.name} onChange={set("name")} className={errs.name ? "input-error" : ""} />
            {errs.name && <span className="field-error">{errs.name}</span>}
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={set("email")} className={errs.email ? "input-error" : ""} />
            {errs.email && <span className="field-error">{errs.email}</span>}
          </label>
          <label>
            Mobile number
            <input type="tel" value={form.phone} onChange={set("phone")} placeholder="e.g. 9876543210" />
          </label>
          <label>
            Password
            <PasswordInput value={form.password} onChange={set("password")} className={errs.password ? "input-error" : ""} />
            {errs.password && <span className="field-error">{errs.password}</span>}
          </label>
          <label>
            Confirm password
            <PasswordInput value={form.confirm} onChange={set("confirm")} className={errs.confirm ? "input-error" : ""} />
            {errs.confirm && <span className="field-error">{errs.confirm}</span>}
          </label>
        </div>
        <div className="row-btns">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </div>
      </form>

      <div className="admin-table">
        <div className="admin-tr admin-th">
          <span>Name</span><span>Email</span><span>Status</span><span>Joined</span>
        </div>
        {persons.length === 0 && <div className="admin-tr">No delivery partners yet.</div>}
        {persons.map((p) => (
          <div key={p.id} className="admin-tr">
            <span><strong>{p.name}</strong></span>
            <span>{p.email}</span>
            <span><span className="status-badge" data-status={p.status === "active" ? "Delivered" : "Cancelled"}>{p.status}</span></span>
            <span className="muted">{new Date(p.created_at).toLocaleDateString("en-IN")}</span>
          </div>
        ))}
      </div>
    </>
  );
}
