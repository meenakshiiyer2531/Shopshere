import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, inr } from "../api.js";

const USER_TOKEN_KEY = "shopsphere_user_token";

// Steps are keyed by delivery_status value
const STEPS = [
  { key: "Pending",          label: "Order Placed" },
  { key: "Assigned",         label: "Confirmed & Packed" },
  { key: "Picked Up",        label: "Picked Up" },
  { key: "Out for Delivery", label: "Out for Delivery" },
  { key: "Delivered",        label: "Delivered" },
];
const STEP_KEYS = STEPS.map((s) => s.key);

function stepIndex(deliveryStatus) {
  const idx = STEP_KEYS.indexOf(deliveryStatus);
  return idx === -1 ? 0 : idx;
}

function OrderStepper({ deliveryStatus }) {
  const current = stepIndex(deliveryStatus || "Pending");
  return (
    <div className="order-stepper">
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={step.key} className="stepper-step">
            <div className={`stepper-node ${done ? "done" : active ? "active" : ""}`}>
              {done ? "✓" : i + 1}
            </div>
            <div className={`stepper-label ${active ? "stepper-label-active" : done ? "stepper-label-done" : ""}`}>
              {step.label}
            </div>
            {i < STEPS.length - 1 && (
              <div className={`stepper-line ${done ? "done" : ""}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function OrderCard({ o, cancel, cancelling }) {
  const cancelled  = o.status === "Cancelled";
  const delivered  = o.status === "Delivered" || o.delivery_status === "Delivered";
  const canCancel  = !cancelled && !delivered && ["Pending","Assigned"].includes(o.delivery_status || "Pending");
  const paidAndCancelled = cancelled && o.payment?.paymentId;

  return (
    <div className={`order-card ${cancelled ? "order-card-cancelled" : ""}`}>
      <div className="order-head">
        <div>
          <strong>#{o.id}</strong>
          <span className="muted"> · {new Date(o.date).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {paidAndCancelled && (
            <span className="status-badge" data-status="Refund Initiated">Refund Initiated</span>
          )}
          <span className="status-badge" data-status={cancelled ? "Cancelled" : delivered ? "Delivered" : (o.delivery_status || o.status)}>
            {cancelled ? "Cancelled" : delivered ? "Delivered" : (o.delivery_status || o.status)}
          </span>
          {canCancel && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => cancel(o.id)}
              disabled={cancelling === o.id}
              style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
            >
              {cancelling === o.id ? "Cancelling…" : "Cancel"}
            </button>
          )}
        </div>
      </div>

      {!cancelled && <OrderStepper deliveryStatus={o.delivery_status || "Pending"} />}

      {paidAndCancelled && (
        <div style={{ fontSize: "0.82rem", padding: "8px 20px", color: "var(--accent)", background: "rgba(224,85,43,0.06)", borderBottom: "1px solid rgba(224,85,43,0.12)", display: "flex", alignItems: "center", gap: 6 }}>
          <span>↩</span> Refund will be credited within 5–7 business days.
        </div>
      )}

      <div className="order-items">
        {o.items.map((i) => (
          <span key={i.id} className="order-chip">{i.name} × {i.qty}</span>
        ))}
      </div>
      <div className="order-foot">
        <span className="muted">
          {o.customer?.name}
          {o.payment?.paymentId && ` · Paid`}
        </span>
        <div style={{ textAlign: "right" }}>
          {o.delivery_name && !cancelled && (
            <div className="muted" style={{ fontSize: "0.82rem", marginBottom: 4 }}>
              🚚 {o.delivery_name}{o.delivery_phone ? ` · ${o.delivery_phone}` : ""}
            </div>
          )}
          <strong>{inr(o.total)}</strong>
        </div>
      </div>
    </div>
  );
}

export default function Orders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(null);

  const isLoggedIn = !!sessionStorage.getItem(USER_TOKEN_KEY);

  const load = () => {
    if (!isLoggedIn) { setLoading(false); return; }
    api.listOrders()
      .then(setOrders)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [isLoggedIn]);

  const cancel = async (orderId) => {
    if (!confirm("Cancel this order?")) return;
    setCancelling(orderId);
    try {
      await api.cancelOrder(orderId);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(null);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="empty">
        <h2>Sign in to view your orders</h2>
        <p>Your order history is tied to your account.</p>
        <button className="btn btn-primary btn-lg" onClick={() => navigate("/login?next=/orders")}>
          Sign in
        </button>
      </div>
    );
  }

  if (loading) return <div className="state">Loading orders…</div>;
  if (error) return <div className="state state-error">{error}</div>;

  if (orders.length === 0) {
    return (
      <div className="empty">
        <h2>No orders yet</h2>
        <p>Your placed orders will appear here.</p>
        <Link to="/" className="btn btn-primary btn-lg">Start shopping</Link>
      </div>
    );
  }

  const active  = orders.filter((o) => !["Delivered","Cancelled"].includes(o.status));
  const past    = orders.filter((o) =>  ["Delivered","Cancelled"].includes(o.status));

  return (
    <div className="orders">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <h1 className="orders-heading">Track Orders</h1>
        <button className="btn btn-ghost btn-sm" onClick={load}>↻ Refresh</button>
      </div>

      {active.length === 0 && past.length > 0 && (
        <p className="muted" style={{ marginBottom: 20 }}>All your orders have been completed or cancelled.</p>
      )}

      {active.map((o) => <OrderCard key={o.id} o={o} cancel={cancel} cancelling={cancelling} />)}

      {past.length > 0 && (
        <>
          <h2 style={{ fontSize: "1rem", fontWeight: 600, margin: "28px 0 12px", color: "var(--muted)" }}>
            Past Orders
          </h2>
          {past.map((o) => <OrderCard key={o.id} o={o} cancel={cancel} cancelling={cancelling} />)}
        </>
      )}
    </div>
  );
}
