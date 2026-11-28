import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { api } from "../api.js";
import { rules } from "../validate.js";
import PasswordInput from "../components/PasswordInput.jsx";
import { STATES_DISTRICTS, DEFAULT_STATE, DEFAULT_DISTRICT } from "../data/states.js";

const USER_TOKEN_KEY = "shopsphere_user_token";
const USER_KEY = "shopsphere_user";

const BLANK = {
  name: "", email: "", password: "", confirm: "", phone: "",
  doorNo: "", street: "", area: "", pincode: "",
  state: DEFAULT_STATE, district: DEFAULT_DISTRICT,
};

function F({ err }) {
  return err ? <span className="field-error">{err}</span> : null;
}

export default function Login({ notify }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get("next") || "/";

  const [tab, setTab] = useState("login");
  const [form, setForm] = useState(BLANK);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Forgot password state
  const [forgotForm, setForgotForm] = useState({ email: "", newPassword: "", confirm: "" });
  const [forgotErrs, setForgotErrs] = useState({});
  const [forgotDone, setForgotDone] = useState(false);

  const set = (k) => (e) => {
    const v = e.target.value;
    setForm(prev => ({ ...prev, [k]: v }));
    if (errs[k]) setErrs(prev => ({ ...prev, [k]: "" }));
  };

  const setFP = (k) => (e) => {
    const v = e.target.value;
    setForgotForm(prev => ({ ...prev, [k]: v }));
    if (forgotErrs[k]) setForgotErrs(prev => ({ ...prev, [k]: "" }));
  };

  const handleStateChange = (e) => {
    const newState = e.target.value;
    setForm(prev => ({ ...prev, state: newState, district: STATES_DISTRICTS[newState][0] }));
  };

  function validate() {
    const e = {};
    if (tab === "register") {
      e.name    = rules.required(form.name, "Name") || rules.minLen(form.name, 2, "Name");
      e.phone   = rules.required(form.phone, "Mobile number") || rules.phone(form.phone);
      e.doorNo  = rules.required(form.doorNo, "Door No");
      e.street  = rules.required(form.street, "Street") || rules.minLen(form.street, 2, "Street");
      e.area    = rules.required(form.area, "Area") || rules.minLen(form.area, 2, "Area");
      e.pincode = rules.required(form.pincode, "Pincode") || rules.pincode(form.pincode);
    }
    e.email    = rules.required(form.email, "Email") || (tab === "register" ? rules.email(form.email) : "");
    e.password = rules.required(form.password, "Password") || (tab === "register" ? rules.minLen(form.password, 6, "Password") : "");
    if (tab === "register") {
      e.confirm = rules.required(form.confirm, "Confirm password") ||
        (form.confirm !== form.password ? "Passwords do not match" : "");
    }
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  function validateForgot() {
    const e = {};
    e.email       = rules.required(forgotForm.email, "Email") || rules.email(forgotForm.email);
    e.newPassword = rules.required(forgotForm.newPassword, "New password") || rules.minLen(forgotForm.newPassword, 6, "New password");
    e.confirm     = rules.required(forgotForm.confirm, "Confirm password") ||
      (forgotForm.confirm !== forgotForm.newPassword ? "Passwords do not match" : "");
    setForgotErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;
    setBusy(true);
    try {
      if (tab === "login") {
        // One sign-in for every role. Try the account directory first; if the
        // credentials aren't a buyer/supplier/delivery, fall back to admin.
        let data;
        try {
          data = await api.userLogin({ email: form.email, password: form.password });
        } catch (userErr) {
          try {
            const adm = await api.login({ userId: form.email, password: form.password });
            sessionStorage.removeItem(USER_TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);
            sessionStorage.removeItem("shopsphere_supplier_token");
            sessionStorage.removeItem("shopsphere_supplier_user");
            sessionStorage.removeItem("shopsphere_delivery_token");
            sessionStorage.removeItem("shopsphere_delivery_user");
            sessionStorage.setItem("shopsphere_admin", "1");
            sessionStorage.setItem("shopsphere_admin_token", adm.token);
            window.dispatchEvent(new Event("sessionchange"));
            notify("Welcome, Admin!");
            navigate("/admin", { replace: true });
            return;
          } catch {
            throw userErr; // surface the original "Invalid email or password."
          }
        }

        if (data.role === "supplier") {
          sessionStorage.removeItem(USER_TOKEN_KEY);
          sessionStorage.removeItem(USER_KEY);
          sessionStorage.removeItem("shopsphere_delivery_token");
          sessionStorage.removeItem("shopsphere_delivery_user");
          sessionStorage.removeItem("shopsphere_admin");
          sessionStorage.setItem("shopsphere_supplier_token", data.token);
          sessionStorage.setItem("shopsphere_supplier_user", JSON.stringify(data.user));
          window.dispatchEvent(new Event("sessionchange"));
          notify(`Welcome, ${data.user.name.split(" ")[0]}!`);
          navigate("/supplier", { replace: true });
          return;
        }
        if (data.role === "delivery") {
          sessionStorage.removeItem(USER_TOKEN_KEY);
          sessionStorage.removeItem(USER_KEY);
          sessionStorage.removeItem("shopsphere_supplier_token");
          sessionStorage.removeItem("shopsphere_supplier_user");
          sessionStorage.removeItem("shopsphere_admin");
          sessionStorage.setItem("shopsphere_delivery_token", data.token);
          sessionStorage.setItem("shopsphere_delivery_user", JSON.stringify(data.user));
          window.dispatchEvent(new Event("sessionchange"));
          notify(`Welcome, ${data.user.name.split(" ")[0]}!`);
          navigate("/delivery", { replace: true });
          return;
        }

        // buyer
        sessionStorage.removeItem("shopsphere_supplier_token");
        sessionStorage.removeItem("shopsphere_supplier_user");
        sessionStorage.removeItem("shopsphere_delivery_token");
        sessionStorage.removeItem("shopsphere_delivery_user");
        sessionStorage.removeItem("shopsphere_admin");
        sessionStorage.setItem(USER_TOKEN_KEY, data.token);
        sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
        notify(`Welcome back, ${data.user.name.split(" ")[0]}!`);
        window.dispatchEvent(new Event("sessionchange"));
        navigate(next, { replace: true });
        return;
      }

      // register (buyer)
      const address = JSON.stringify({
        doorNo: form.doorNo, street: form.street, area: form.area,
        district: form.district, state: form.state, pincode: form.pincode,
      });
      const data = await api.register({ name: form.name, email: form.email, password: form.password, phone: form.phone, address });
      sessionStorage.removeItem("shopsphere_supplier_token");
      sessionStorage.removeItem("shopsphere_supplier_user");
      sessionStorage.removeItem("shopsphere_delivery_token");
      sessionStorage.removeItem("shopsphere_delivery_user");
      sessionStorage.removeItem("shopsphere_admin");
      sessionStorage.setItem(USER_TOKEN_KEY, data.token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
      notify(`Account created! Welcome, ${data.user.name.split(" ")[0]}!`);
      window.dispatchEvent(new Event("sessionchange"));
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    setError("");
    if (!validateForgot()) return;
    setBusy(true);
    try {
      await api.resetPassword({ email: forgotForm.email, newPassword: forgotForm.newPassword });
      setForgotDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const switchTab = (t) => { setTab(t); setForm(BLANK); setErrs({}); setError(""); setForgotDone(false); setForgotForm({ email: "", newPassword: "", confirm: "" }); setForgotErrs({}); };

  const demoLogin = async () => {
    setError("");
    setBusy(true);
    try {
      const data = await api.userLogin({ email: "demo", password: "demo" });
      sessionStorage.removeItem("shopsphere_supplier_token");
      sessionStorage.removeItem("shopsphere_supplier_user");
      sessionStorage.removeItem("shopsphere_delivery_token");
      sessionStorage.removeItem("shopsphere_delivery_user");
      sessionStorage.removeItem("shopsphere_admin");
      sessionStorage.setItem(USER_TOKEN_KEY, data.token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
      window.dispatchEvent(new Event("sessionchange"));
      notify(`Welcome, ${data.user.name.split(" ")[0]}!`);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Left brand panel (desktop only) */}
      <div className="auth-brand" aria-hidden="true">
        <div className="auth-brand-inner">
          <div className="auth-brand-logo">ShopSphere<span>.in</span></div>
          <p className="auth-brand-tagline">Great deals,<br />delivered fast.</p>
          <ul className="auth-brand-list">
            <li>✦ 10,000+ products across 9 categories</li>
            <li>✦ Free delivery on orders over ₹4,999</li>
            <li>✦ Secure payments via Razorpay</li>
            <li>✦ Real-time order tracking</li>
          </ul>
        </div>
      </div>

      <div className="auth-card">
        <Link to="/" className="auth-logo">
          ShopSphere<span style={{ color: "var(--accent)", fontStyle: "italic", fontSize: "1rem" }}>.in</span>
        </Link>
        <div className="auth-tabs">
          <button className={`auth-tab ${tab === "login" ? "active" : ""}`} onClick={() => switchTab("login")}>Sign in</button>
          <button className={`auth-tab ${tab === "register" ? "active" : ""}`} onClick={() => switchTab("register")}>Create account</button>
        </div>

        {/* ---- Forgot password view ---- */}
        {tab === "forgot" ? (
          forgotDone ? (
            <div style={{ textAlign: "center", padding: "24px 0" }}>
              <div style={{ fontSize: "2.5rem", marginBottom: 12 }}>✓</div>
              <h3 style={{ marginBottom: 8 }}>Password reset!</h3>
              <p className="muted" style={{ marginBottom: 24 }}>Your password has been updated. You can now sign in with your new password.</p>
              <button className="btn btn-primary btn-lg btn-block" onClick={() => switchTab("login")}>Go to Sign in</button>
            </div>
          ) : (
            <>
              <h3 style={{ marginBottom: 4 }}>Reset password</h3>
              <p className="muted" style={{ marginBottom: 20, fontSize: "0.875rem" }}>Enter your email and choose a new password.</p>
              <form onSubmit={submitForgot} className="form" noValidate>
                <label>
                  Email
                  <input type="email" value={forgotForm.email} onChange={setFP("email")} placeholder="you@example.com" autoComplete="email" className={forgotErrs.email ? "input-error" : ""} />
                  <F err={forgotErrs.email} />
                </label>
                <label>
                  New password
                  <PasswordInput value={forgotForm.newPassword} onChange={setFP("newPassword")} placeholder="Min. 6 characters" autoComplete="new-password" className={forgotErrs.newPassword ? "input-error" : ""} />
                  <F err={forgotErrs.newPassword} />
                </label>
                <label>
                  Confirm new password
                  <PasswordInput value={forgotForm.confirm} onChange={setFP("confirm")} placeholder="Re-enter your password" autoComplete="new-password" className={forgotErrs.confirm ? "input-error" : ""} />
                  <F err={forgotErrs.confirm} />
                </label>
                {error && <div className="state state-error">{error}</div>}
                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
                  {busy ? "Please wait…" : "Reset password"}
                </button>
              </form>
              <p className="auth-switch"><button className="link-btn" onClick={() => switchTab("login")}>← Back to Sign in</button></p>
            </>
          )
        ) : (
          /* ---- Login / Register view ---- */
          <>
            <form onSubmit={submit} className="form" noValidate>
              {tab === "register" && (
                <label>
                  Full name
                  <input value={form.name} onChange={set("name")} placeholder="Your full name" autoComplete="name" className={errs.name ? "input-error" : ""} />
                  <F err={errs.name} />
                </label>
              )}
              <label>
                Email
                <input type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" autoComplete="email" className={errs.email ? "input-error" : ""} />
                <F err={errs.email} />
              </label>
              <label>
                Password
                <PasswordInput value={form.password} onChange={set("password")} placeholder={tab === "login" ? "Enter your password" : "Min. 6 characters"} autoComplete={tab === "login" ? "current-password" : "new-password"} className={errs.password ? "input-error" : ""} />
                <F err={errs.password} />
                {tab === "login" && (
                  <button type="button" className="link-btn forgot-link" onClick={() => { setError(""); setTab("forgot"); }}>
                    Forgot password?
                  </button>
                )}
              </label>

              {tab === "register" && (
                <>
                  <label>
                    Confirm password
                    <PasswordInput value={form.confirm} onChange={set("confirm")} placeholder="Re-enter your password" autoComplete="new-password" className={errs.confirm ? "input-error" : ""} />
                    <F err={errs.confirm} />
                  </label>
                  <label>
                    Mobile number
                    <input value={form.phone} onChange={set("phone")} placeholder="9876543210" autoComplete="tel" className={errs.phone ? "input-error" : ""} />
                    <F err={errs.phone} />
                  </label>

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
                </>
              )}

              {error && <div className="state state-error">{error}</div>}

              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
                {busy ? "Please wait…" : tab === "login" ? "Sign in" : "Create account"}
              </button>
            </form>

            {tab === "login" && (
              <button type="button" className="btn btn-demo btn-block" onClick={demoLogin} disabled={busy}>
                ▶ Try the live demo (one click)
              </button>
            )}

            {tab === "login" ? (
              <p className="auth-switch">New here? <button className="link-btn" onClick={() => switchTab("register")}>Create an account</button></p>
            ) : (
              <p className="auth-switch">Already have an account? <button className="link-btn" onClick={() => switchTab("login")}>Sign in</button></p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
