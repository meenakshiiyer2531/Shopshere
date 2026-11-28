import { useEffect, useState } from "react";
import { api, inr } from "../api.js";
import { rules } from "../validate.js";
import PasswordInput from "../components/PasswordInput.jsx";

const TOKEN_KEY = "shopsphere_delivery_token";
const USER_KEY = "shopsphere_delivery_user";

const STEPS = [
  { key: "Pending",          label: "Order Placed" },
  { key: "Assigned",         label: "Assigned" },
  { key: "Picked Up",        label: "Picked Up" },
  { key: "Out for Delivery", label: "Out for Delivery" },
  { key: "Delivered",        label: "Delivered" },
];
const STEP_KEYS = STEPS.map((s) => s.key);

function stepIndex(ds) {
  const i = STEP_KEYS.indexOf(ds);
  return i === -1 ? 0 : i;
}

function OrderStepper({ deliveryStatus }) {
  const current = stepIndex(deliveryStatus || "Assigned");
  return (
    <div className="order-stepper">
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={step.key} className="stepper-step">
            <div className={`stepper-node ${done ? "done" : active ? "active" : ""}`}>{done ? "✓" : i + 1}</div>
            <div className={`stepper-label ${active ? "stepper-label-active" : done ? "stepper-label-done" : ""}`}>{step.label}</div>
            {i < STEPS.length - 1 && <div className={`stepper-line ${done ? "done" : ""}`} />}
          </div>
        );
      })}
    </div>
  );
}

const NEXT_STATUS = {
  Assigned: "Picked Up",
  "Picked Up": "Out for Delivery",
  "Out for Delivery": "Delivered",
};

export default function Delivery({ notify }) {
  const [authed, setAuthed] = useState(() => !!sessionStorage.getItem(TOKEN_KEY));

  if (!authed)
    return <DeliveryLogin onSuccess={() => setAuthed(true)} notify={notify} />;
  return <DeliveryPanel notify={notify} onSignOut={() => setAuthed(false)} />;
}

/* ---------- Login ---------- */
function DeliveryLogin({ onSuccess, notify }) {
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
      const res = await api.deliveryLogin({ email: form.email, password: form.password });
      sessionStorage.removeItem("shopsphere_user_token");
      sessionStorage.removeItem("shopsphere_user");
      sessionStorage.removeItem("shopsphere_supplier_token");
      sessionStorage.removeItem("shopsphere_supplier_user");
      sessionStorage.setItem(TOKEN_KEY, res.token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(res.user));
      window.dispatchEvent(new Event("sessionchange"));
      notify("Signed in as delivery partner");
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand" data-role="delivery" aria-hidden="true">
        <div className="auth-brand-inner">
          <div className="auth-brand-logo">ShopSphere<span>.in</span></div>
          <p className="auth-brand-tagline">Move it.<br />Track it.<br />Deliver it.</p>
          <ul className="auth-brand-list">
            <li>✦ View all your assigned deliveries</li>
            <li>✦ Update delivery status in real time</li>
            <li>✦ See buyer address &amp; phone instantly</li>
            <li>✦ Track your full delivery history</li>
          </ul>
        </div>
      </div>
      <div className="auth-card">
        <h1 style={{ fontSize: "1.6rem", fontWeight: 700, margin: 0 }}>Delivery partner sign in</h1>
        <p className="sub" style={{ color: "var(--muted)", marginTop: 4 }}>View and update your assigned deliveries.</p>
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
        <p className="auth-switch" style={{ marginTop: 8 }}>Accounts are created by the ShopSphere admin team.</p>
      </div>
    </div>
  );
}

/* ---------- Dashboard ---------- */
function DeliveryPanel({ notify, onSignOut }) {
  const [tab, setTab] = useState("active");
  const [active, setActive] = useState([]);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const user = JSON.parse(sessionStorage.getItem(USER_KEY) || "{}");

  const loadActive = () => api.delivery.getOrders().then(setActive).catch((e) => setError(e.message));
  const loadHistory = () => api.delivery.getHistory().then(setHistory).catch((e) => setError(e.message));

  useEffect(() => { loadActive(); loadHistory(); }, []);

  const signOut = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event("sessionchange"));
    onSignOut();
  };

  const advance = async (order) => {
    const next = NEXT_STATUS[order.delivery_status];
    if (!next) return;
    try {
      await api.delivery.updateStatus(order.id, next);
      notify(`Order #${order.id} → ${next}`);
      loadActive();
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="admin">
      <div className="admin-head">
        <h1>Delivery dashboard</h1>
      </div>

      <div className="stat-grid">
        <button className="stat-card stat-card-btn" onClick={() => setTab("active")}>
          <div className="stat-num">{active.length}</div>
          <div className="stat-label">Active deliveries</div>
        </button>
        <button className="stat-card stat-card-btn" onClick={() => setTab("history")}>
          <div className="stat-num">{history.length}</div>
          <div className="stat-label">Completed deliveries</div>
        </button>
      </div>

      <div className="admin-tabs">
        <button className={`admin-tab ${tab === "active" ? "active" : ""}`} onClick={() => setTab("active")}>
          Active <span className="tab-count">{active.length}</span>
        </button>
        <button className={`admin-tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>
          History <span className="tab-count">{history.length}</span>
        </button>
      </div>

      {error && <div className="state state-error">{error}</div>}

      {tab === "active" && <ActiveDeliveries orders={active} onAdvance={advance} />}
      {tab === "history" && <DeliveryHistory orders={history} />}
    </div>
  );
}

/* ---------- Active deliveries ---------- */
function ActiveDeliveries({ orders, onAdvance }) {
  if (!orders.length)
    return <div className="empty"><h2>No active deliveries</h2><p>Assigned orders will appear here.</p></div>;

  return (
    <div className="orders">
      {orders.map((o) => {
        const items = Array.isArray(o.items) ? o.items : [];
        const customer = o.customer || {};
        const nextStep = NEXT_STATUS[o.delivery_status];
        return (
          <div key={o.id} className="order-card">
            <div className="order-head">
              <span><strong>#{o.id}</strong> &middot; {new Date(o.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              <span className="status-badge" data-status={o.delivery_status}>{o.delivery_status}</span>
            </div>

            <OrderStepper deliveryStatus={o.delivery_status} />

            <div className="order-items">
              {items.map((it, i) => <span key={i} className="order-chip">{it.name} × {it.qty}</span>)}
            </div>

            <div className="order-foot">
              <div>
                <div className="muted" style={{ marginBottom: 4 }}>
                  <strong>Deliver to:</strong> {customer.name}
                  {customer.phone && <span> · 📞 <strong>{customer.phone}</strong></span>}
                </div>
                {customer.address && (
                  <div className="muted">
                    📍 {[
                      customer.address,
                      customer.city,
                      customer.state,
                      customer.pincode,
                    ].filter(Boolean).join(", ")}
                  </div>
                )}
                <strong style={{ display: "block", marginTop: 6 }}>{inr(o.total)}</strong>
              </div>
              {nextStep && (
                <button className="btn btn-primary" onClick={() => onAdvance(o)}>
                  Mark {nextStep}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Delivery history ---------- */
function DeliveryHistory({ orders }) {
  if (!orders.length)
    return <div className="empty"><h2>No completed deliveries yet</h2><p>Delivered orders will appear here.</p></div>;

  return (
    <div className="orders">
      {orders.map((o) => {
        const items = Array.isArray(o.items) ? o.items : [];
        const customer = o.customer || {};
        return (
          <div key={o.id} className="order-card order-card-cancelled" style={{ opacity: 0.85 }}>
            <div className="order-head">
              <span><strong>#{o.id}</strong> &middot; {new Date(o.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              <span className="status-badge" data-status="Delivered">Delivered</span>
            </div>
            <div className="order-items">
              {items.map((it, i) => <span key={i} className="order-chip">{it.name} × {it.qty}</span>)}
            </div>
            <div className="order-foot">
              <div>
                <div className="muted" style={{ fontSize: "0.85rem" }}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ""}</div>
                <strong>{inr(o.total)}</strong>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
