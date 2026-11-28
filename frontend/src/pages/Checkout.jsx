import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, inr, loadRazorpay } from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import { rules } from "../validate.js";
import { STATES_DISTRICTS, DEFAULT_STATE, DEFAULT_DISTRICT } from "../data/states.js";
import { parseAddresses } from "./Profile.jsx";

const USER_KEY = "shopsphere_user";
const USER_TOKEN_KEY = "shopsphere_user_token";

function getStoredUser() {
  try { return JSON.parse(sessionStorage.getItem(USER_KEY)); } catch { return null; }
}


function F({ err }) {
  return err ? <span className="field-error">{err}</span> : null;
}

export default function Checkout({ notify }) {
  const { items, total, clear } = useCart();
  const navigate = useNavigate();
  const storedUser = getStoredUser();
  const addr = parseAddresses(storedUser?.address || "");
  const [selectedAddrIdx, setSelectedAddrIdx] = useState(addr.length > 0 ? 0 : -1);

  const [form, setForm] = useState(() => {
    const a = addr[0];
    return {
      name:     storedUser?.name     || "",
      email:    storedUser?.email    || "",
      phone:    storedUser?.phone    || "",
      doorNo:   a?.doorNo   || "",
      street:   a?.street   || "",
      area:     a?.area     || "",
      pincode:  a?.pincode  || "",
      state:    a?.state    || DEFAULT_STATE,
      district: a?.district || DEFAULT_DISTRICT,
    };
  });
  const [placing, setPlacing] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState("");
  const [errs, setErrs] = useState({});

  const shipping = total >= 4999 ? 0 : 99;
  const grandTotal = total + shipping;

  const set = (k) => (e) => {
    const v = e.target.value;
    setForm(prev => ({ ...prev, [k]: v }));
    if (errs[k]) setErrs(prev => ({ ...prev, [k]: "" }));
  };

  const handleStateChange = (e) => {
    const newState = e.target.value;
    setForm(prev => ({ ...prev, state: newState, district: STATES_DISTRICTS[newState][0] }));
  };

  function validate() {
    const e = {};
    e.name    = rules.required(form.name, "Full name") || rules.minLen(form.name, 2, "Full name");
    e.email   = rules.required(form.email, "Email") || rules.email(form.email);
    e.phone   = rules.required(form.phone, "Phone") || rules.phone(form.phone);
    e.doorNo  = rules.required(form.doorNo, "Door No");
    e.street  = rules.required(form.street, "Street") || rules.minLen(form.street, 2, "Street");
    e.area    = rules.required(form.area, "Area") || rules.minLen(form.area, 2, "Area");
    e.pincode = rules.required(form.pincode, "Pincode") || rules.pincode(form.pincode);
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const pay = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setPlacing(true);

    const addressLine = [form.doorNo, form.street, form.area].join(", ");
    const customer = {
      name: form.name, email: form.email, phone: form.phone,
      address: addressLine,
      city: form.district,
      state: form.state,
      pincode: form.pincode,
    };

    try {
      const stockErrors = [];
      await Promise.all(
        items.map(async (item) => {
          const p = await api.getProduct(item.id);
          if (!p) {
            stockErrors.push(`"${item.name}" is no longer available.`);
          } else if (p.stock < item.qty) {
            stockErrors.push(`Only ${p.stock} unit${p.stock === 1 ? "" : "s"} of "${p.name}" in stock — please update your cart.`);
          }
        })
      );
      if (stockErrors.length > 0) {
        setError(stockErrors[0]);
        setPlacing(false);
        return;
      }

      const ok = await loadRazorpay();
      if (!ok) throw new Error("Could not load Razorpay. Check your connection.");

      const rzpOrder = await api.createPaymentOrder(grandTotal);

      const options = {
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: "ShopSphere",
        description: `Order of ${items.length} item(s)`,
        order_id: rzpOrder.orderId,
        prefill: { name: form.name, email: form.email, contact: form.phone },
        notes: { address: `${addressLine}, ${form.district}, ${form.state} - ${form.pincode}` },
        theme: { color: "#7c5cff" },
        handler: async (response) => {
          try {
            const { order } = await api.verifyPayment({ ...response, items, customer });
            clear();
            setDone(order);
            notify("Payment successful");
          } catch (err) {
            setError(err.message);
          } finally {
            setPlacing(false);
          }
        },
        modal: {
          ondismiss: () => { setPlacing(false); setError("Payment cancelled."); },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (resp) => {
        setPlacing(false);
        setError(resp.error?.description || "Payment failed.");
      });
      rzp.open();
    } catch (err) {
      setError(err.message);
      setPlacing(false);
    }
  };

  if (done) {
    return (
      <div className="empty">
        <h2>Thank you, {done.customer.name.split(" ")[0]}!</h2>
        <p>Your order <strong>#{done.id}</strong> for <strong>{inr(done.total)}</strong> is confirmed and paid.</p>
        {done.payment && <p className="muted">Payment ID: {done.payment.paymentId}</p>}
        <div className="row-btns">
          <button className="btn btn-primary btn-lg" onClick={() => navigate("/orders")}>View my orders</button>
          <button className="btn btn-ghost btn-lg" onClick={() => navigate("/")}>Keep shopping</button>
        </div>
      </div>
    );
  }

  if (!sessionStorage.getItem(USER_TOKEN_KEY)) {
    return (
      <div className="empty">
        <h2>Sign in to checkout</h2>
        <p>You need an account to place an order.</p>
        <button className="btn btn-primary btn-lg" onClick={() => navigate("/login?next=/checkout")}>
          Sign in or create account
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty">
        <h2>Nothing to check out</h2>
        <button className="btn btn-primary btn-lg" onClick={() => navigate("/")}>Browse products</button>
      </div>
    );
  }

  return (
    <div className="checkout">
      <h1>Checkout</h1>
      <div className="checkout-grid">
        <form className="form" onSubmit={pay} noValidate>
          {addr.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <h3 style={{ marginBottom: 10 }}>Saved addresses</h3>
              {addr.map((a, i) => (
                <label key={i} className={`addr-pick-card ${selectedAddrIdx === i ? "addr-pick-selected" : ""}`}>
                  <input
                    type="radio"
                    name="savedAddr"
                    checked={selectedAddrIdx === i}
                    onChange={() => {
                      setSelectedAddrIdx(i);
                      setForm(prev => ({
                        ...prev,
                        doorNo: a.doorNo, street: a.street, area: a.area,
                        pincode: a.pincode, state: a.state, district: a.district,
                      }));
                    }}
                    style={{ marginRight: 10 }}
                  />
                  <div>
                    <strong>{a.label}</strong>
                    <div className="muted" style={{ fontSize: "0.82rem" }}>
                      {a.doorNo}, {a.street}, {a.area}, {a.district}, {a.state} – {a.pincode}
                    </div>
                  </div>
                </label>
              ))}
              <label className={`addr-pick-card ${selectedAddrIdx === -1 ? "addr-pick-selected" : ""}`}>
                <input
                  type="radio"
                  name="savedAddr"
                  checked={selectedAddrIdx === -1}
                  onChange={() => {
                    setSelectedAddrIdx(-1);
                    setForm(prev => ({ ...prev, doorNo: "", street: "", area: "", pincode: "", state: DEFAULT_STATE, district: STATES_DISTRICTS[DEFAULT_STATE][0] }));
                  }}
                  style={{ marginRight: 10 }}
                />
                <div><strong>Enter a different address</strong></div>
              </label>
            </div>
          )}

          <h3>Shipping details</h3>
          <label>
            Full name
            <input value={form.name} onChange={set("name")} placeholder="Your full name" className={errs.name ? "input-error" : ""} />
            <F err={errs.name} />
          </label>
          <div className="form-row">
            <label>
              Email
              <input type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" className={errs.email ? "input-error" : ""} />
              <F err={errs.email} />
            </label>
            <label>
              Phone
              <input value={form.phone} onChange={set("phone")} placeholder="9876543210" className={errs.phone ? "input-error" : ""} />
              <F err={errs.phone} />
            </label>
          </div>

          <div className="addr-section">
            <span className="addr-section-label">Delivery address</span>
            <div className="form-row">
              <label>
                Door No / Flat No
                <input value={form.doorNo} onChange={set("doorNo")} placeholder="12A" className={errs.doorNo ? "input-error" : ""} />
                <F err={errs.doorNo} />
              </label>
              <label style={{ flex: 2 }}>
                Street
                <input value={form.street} onChange={set("street")} placeholder="Anna Salai" className={errs.street ? "input-error" : ""} />
                <F err={errs.street} />
              </label>
            </div>
            <label>
              Area / Locality
              <input value={form.area} onChange={set("area")} placeholder="Teynampet" className={errs.area ? "input-error" : ""} />
              <F err={errs.area} />
            </label>
            <div className="form-row">
              <label>
                State
                <select value={form.state} onChange={handleStateChange}>
                  {Object.keys(STATES_DISTRICTS).sort().map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label>
                District
                <select value={form.district} onChange={set("district")}>
                  {(STATES_DISTRICTS[form.state] || []).map((d) => <option key={d}>{d}</option>)}
                </select>
              </label>
            </div>
            <div className="form-row">
              <label style={{ maxWidth: 180 }}>
                Pincode
                <input value={form.pincode} onChange={set("pincode")} placeholder="600001" maxLength={6} className={errs.pincode ? "input-error" : ""} />
                <F err={errs.pincode} />
              </label>
            </div>
          </div>

          {error && <div className="state state-error">{error}</div>}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={placing}>
            {placing ? "Processing…" : `Pay ${inr(grandTotal)} with Razorpay`}
          </button>
          <p className="muted center">
            Secure test payment via Razorpay · use card 4111 1111 1111 1111, any future expiry & CVV.
          </p>
        </form>

        <aside className="summary">
          <h3>Order summary</h3>
          {items.map((i) => (
            <div key={i.id} className="summary-row">
              <span>{i.name} × {i.qty}</span>
              <span>{inr(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="summary-row">
            <span>Shipping</span>
            <span>{shipping === 0 ? "Free" : inr(shipping)}</span>
          </div>
          <div className="summary-row summary-total">
            <span>Total</span>
            <span>{inr(grandTotal)}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
