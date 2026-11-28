import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { rules } from "../validate.js";
import PasswordInput from "../components/PasswordInput.jsx";
import { STATES_DISTRICTS, DEFAULT_STATE, DEFAULT_DISTRICT } from "../data/states.js";

const ADDR_BLANK = {
  label: "Home", doorNo: "", street: "", area: "", pincode: "",
  state: DEFAULT_STATE, district: DEFAULT_DISTRICT,
};

export function parseAddresses(raw) {
  try {
    const p = JSON.parse(raw);
    if (Array.isArray(p)) return p;
    if (p && typeof p.doorNo !== "undefined") return [{ label: "Home", ...p }];
  } catch {}
  return [];
}

function getSession() {
  if (sessionStorage.getItem("shopsphere_user_token"))
    return { role: "buyer", label: "Buyer", tokenKey: "shopsphere_user_token", userKey: "shopsphere_user" };
  if (sessionStorage.getItem("shopsphere_supplier_token"))
    return { role: "supplier", label: "Supplier", tokenKey: "shopsphere_supplier_token", userKey: "shopsphere_supplier_user" };
  if (sessionStorage.getItem("shopsphere_delivery_token"))
    return { role: "delivery", label: "Delivery Partner", tokenKey: "shopsphere_delivery_token", userKey: "shopsphere_delivery_user" };
  if (sessionStorage.getItem("shopsphere_admin"))
    return { role: "admin", label: "Admin", tokenKey: null, userKey: "shopsphere_admin" };
  return null;
}

function profileApiFor(role) {
  if (role === "buyer")    return { get: api.getProfile,          put: api.updateProfile,          changePwd: api.changePassword };
  if (role === "supplier") return { get: api.supplier.getProfile, put: api.supplier.updateProfile, changePwd: api.supplier.changePassword };
  if (role === "delivery") return { get: api.delivery.getProfile, put: api.delivery.updateProfile, changePwd: api.delivery.changePassword };
  return null;
}

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

/* ---------- Pencil SVG ---------- */
function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

/* ---------- Inline-editable field ---------- */
function EditableField({ label, value, onSave, type = "text", placeholder, disabled = false, multiLine = false }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const startEdit = () => { setDraft(value || ""); setErr(""); setEditing(true); };
  const cancel    = () => { setEditing(false); setErr(""); };

  const save = async () => {
    setSaving(true);
    setErr("");
    try {
      await onSave(draft.trim());
      setEditing(false);
    } catch (e) {
      setErr(e.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !multiLine) save();
    if (e.key === "Escape") cancel();
  };

  return (
    <div className="pf-field">
      <div className="pf-field-label">{label}</div>
      {!editing ? (
        <div className="pf-field-row">
          <span className={`pf-field-value${!value ? " pf-field-empty" : ""}`}>
            {value || "Not set"}
          </span>
          {!disabled && (
            <button className="pf-pencil" onClick={startEdit} aria-label={`Edit ${label}`}>
              <PencilIcon />
            </button>
          )}
        </div>
      ) : (
        <div className="pf-field-edit">
          {multiLine ? (
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder={placeholder} rows={3} autoFocus />
          ) : (
            <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} type={type} placeholder={placeholder} autoFocus />
          )}
          <div className="pf-field-actions">
            <button className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={cancel} disabled={saving}>Cancel</button>
          </div>
          {err && <span className="field-error">{err}</span>}
        </div>
      )}
    </div>
  );
}

/* ---------- Change password section ---------- */
function ChangePasswordSection({ changePwd, notify }) {
  const [open, setOpen]       = useState(false);
  const [form, setForm]       = useState({ oldPassword: "", newPassword: "", confirm: "" });
  const [errs, setErrs]       = useState({});
  const [err, setErr]         = useState("");
  const [saving, setSaving]   = useState(false);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  function validate() {
    const e = {};
    e.oldPassword = rules.required(form.oldPassword, "Current password");
    e.newPassword = rules.required(form.newPassword, "New password") || rules.minLen(form.newPassword, 6, "New password");
    e.confirm = rules.required(form.confirm, "Confirm password") ||
      (form.confirm !== form.newPassword ? "Passwords do not match" : "");
    setErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!validate()) return;
    setSaving(true);
    try {
      await changePwd({ oldPassword: form.oldPassword, newPassword: form.newPassword });
      setForm({ oldPassword: "", newPassword: "", confirm: "" });
      setOpen(false);
      notify("Password updated!");
    } catch (ex) {
      setErr(ex.message || "Failed to update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pf-section">
      <div className="pf-section-head">
        <div className="pf-section-title">Password</div>
        <button className="pf-pencil" onClick={() => setOpen((o) => !o)} aria-label="Change password">
          <PencilIcon />
        </button>
      </div>

      {!open && (
        <div className="pf-field-row" style={{ paddingTop: 0 }}>
          <span className="pf-field-value">••••••••</span>
        </div>
      )}

      {open && (
        <form className="form pf-pwd-form" onSubmit={submit} noValidate>
          <label>
            Current password
            <PasswordInput value={form.oldPassword} onChange={set("oldPassword")} autoComplete="current-password" className={errs.oldPassword ? "input-error" : ""} />
            {errs.oldPassword && <span className="field-error">{errs.oldPassword}</span>}
          </label>
          <label>
            New password
            <PasswordInput value={form.newPassword} onChange={set("newPassword")} autoComplete="new-password" placeholder="Min. 6 characters" className={errs.newPassword ? "input-error" : ""} />
            {errs.newPassword && <span className="field-error">{errs.newPassword}</span>}
          </label>
          <label>
            Confirm new password
            <PasswordInput value={form.confirm} onChange={set("confirm")} autoComplete="new-password" className={errs.confirm ? "input-error" : ""} />
            {errs.confirm && <span className="field-error">{errs.confirm}</span>}
          </label>
          {err && <div className="state state-error">{err}</div>}
          <div className="row-btns">
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Update password"}</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setForm({ oldPassword: "", newPassword: "", confirm: "" }); setErrs({}); setErr(""); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ---------- Addresses section (buyer only) ---------- */
function AddressesSection({ addresses, setAddresses, saveAddresses, notify }) {
  const [addingAddr, setAddingAddr] = useState(false);
  const [addrForm, setAddrForm]     = useState(ADDR_BLANK);
  const [addrErrs, setAddrErrs]     = useState({});
  const [err, setErr]               = useState("");

  const setAddr = (k) => (e) => {
    setAddrForm((p) => ({ ...p, [k]: e.target.value }));
    if (addrErrs[k]) setAddrErrs((p) => ({ ...p, [k]: "" }));
  };
  const handleAddrState = (e) => {
    const s = e.target.value;
    setAddrForm((p) => ({ ...p, state: s, district: STATES_DISTRICTS[s][0] }));
  };

  function validateAddr() {
    const e = {};
    e.label   = rules.required(addrForm.label, "Label");
    e.doorNo  = rules.required(addrForm.doorNo, "Door No");
    e.street  = rules.required(addrForm.street, "Street") || rules.minLen(addrForm.street, 2, "Street");
    e.area    = rules.required(addrForm.area, "Area") || rules.minLen(addrForm.area, 2, "Area");
    e.pincode = rules.required(addrForm.pincode, "Pincode") || rules.pincode(addrForm.pincode);
    setAddrErrs(e);
    return !Object.values(e).some(Boolean);
  }

  const saveNew = async (e) => {
    e.preventDefault();
    setErr("");
    if (!validateAddr()) return;
    const updated = [...addresses, addrForm];
    try {
      const res = await saveAddresses(updated);
      setAddresses(parseAddresses(res.address));
      setAddrForm(ADDR_BLANK);
      setAddingAddr(false);
      notify("Address saved!");
    } catch (ex) {
      setErr(ex.message);
    }
  };

  const remove = async (idx) => {
    const updated = addresses.filter((_, i) => i !== idx);
    try {
      const res = await saveAddresses(updated);
      setAddresses(parseAddresses(res.address));
      notify("Address removed.");
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <div className="pf-section">
      <div className="pf-section-head">
        <div className="pf-section-title">Saved addresses</div>
        {!addingAddr && (
          <button className="btn btn-ghost btn-sm" onClick={() => setAddingAddr(true)}>+ Add address</button>
        )}
      </div>

      {err && <div className="state state-error">{err}</div>}

      {addresses.length === 0 && !addingAddr && (
        <p className="muted" style={{ fontSize: "0.875rem" }}>No saved addresses yet.</p>
      )}

      {addresses.map((a, i) => (
        <div key={i} className="addr-saved-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <strong className="addr-saved-label">{a.label}</strong>
            <button className="link-btn danger" style={{ fontSize: "0.78rem" }} onClick={() => remove(i)}>Remove</button>
          </div>
          <div className="muted" style={{ fontSize: "0.85rem", marginTop: 4, lineHeight: 1.5 }}>
            {a.doorNo}, {a.street}, {a.area}<br />
            {a.district}, {a.state} – {a.pincode}
          </div>
        </div>
      ))}

      {addingAddr && (
        <form className="form" onSubmit={saveNew} noValidate style={{ marginTop: 12, padding: "16px", background: "var(--surface)", borderRadius: 10, border: "1px solid var(--border)" }}>
          <label>
            Label (e.g. Home, Office)
            <input value={addrForm.label} onChange={setAddr("label")} placeholder="Home" className={addrErrs.label ? "input-error" : ""} />
            {addrErrs.label && <span className="field-error">{addrErrs.label}</span>}
          </label>
          <div className="form-row">
            <label>
              Door No / Flat No
              <input value={addrForm.doorNo} onChange={setAddr("doorNo")} placeholder="12A" className={addrErrs.doorNo ? "input-error" : ""} />
              {addrErrs.doorNo && <span className="field-error">{addrErrs.doorNo}</span>}
            </label>
            <label style={{ flex: 2 }}>
              Street
              <input value={addrForm.street} onChange={setAddr("street")} placeholder="Anna Salai" className={addrErrs.street ? "input-error" : ""} />
              {addrErrs.street && <span className="field-error">{addrErrs.street}</span>}
            </label>
          </div>
          <label>
            Area / Locality
            <input value={addrForm.area} onChange={setAddr("area")} placeholder="Teynampet" className={addrErrs.area ? "input-error" : ""} />
            {addrErrs.area && <span className="field-error">{addrErrs.area}</span>}
          </label>
          <div className="form-row">
            <label>
              State
              <select value={addrForm.state} onChange={handleAddrState}>
                {Object.keys(STATES_DISTRICTS).sort().map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label>
              District
              <select value={addrForm.district} onChange={setAddr("district")}>
                {(STATES_DISTRICTS[addrForm.state] || []).map((d) => <option key={d}>{d}</option>)}
              </select>
            </label>
          </div>
          <div className="form-row">
            <label style={{ maxWidth: 180 }}>
              Pincode
              <input value={addrForm.pincode} onChange={setAddr("pincode")} placeholder="600001" maxLength={6} className={addrErrs.pincode ? "input-error" : ""} />
              {addrErrs.pincode && <span className="field-error">{addrErrs.pincode}</span>}
            </label>
          </div>
          <div className="row-btns">
            <button type="submit" className="btn btn-primary">Save address</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setAddingAddr(false); setAddrForm(ADDR_BLANK); setAddrErrs({}); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

/* ---------- Main page ---------- */
export default function Profile({ notify }) {
  const navigate  = useNavigate();
  const session   = getSession();
  const pApi      = session ? profileApiFor(session.role) : null;

  const [name,      setName]      = useState("");
  const [email,     setEmail]     = useState("");
  const [phone,     setPhone]     = useState("");
  const [addresses, setAddresses] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [err,       setErr]       = useState("");

  useEffect(() => {
    if (!session) { navigate("/login?next=/profile", { replace: true }); return; }
    if (session.role === "admin") { navigate("/admin", { replace: true }); return; }

    pApi.get()
      .then((u) => {
        setName(u.name  || "");
        setEmail(u.email || "");
        setPhone(u.phone || "");
        if (session.role === "buyer") setAddresses(parseAddresses(u.address));
      })
      .catch(() => setErr("Could not load profile."))
      .finally(() => setLoading(false));
  }, []);

  const saveField = async (field, value) => {
    const payload = { name, phone };
    payload[field] = value;
    if (session.role === "buyer") payload.address = JSON.stringify(addresses);
    const updated = await pApi.put(payload);
    if (field === "name")  setName(updated.name  || "");
    if (field === "phone") setPhone(updated.phone || "");
    const stored = JSON.parse(sessionStorage.getItem(session.userKey) || "{}");
    sessionStorage.setItem(session.userKey, JSON.stringify({ ...stored, name: updated.name, phone: updated.phone }));
    window.dispatchEvent(new Event("sessionchange"));
    notify("Profile updated");
  };

  const saveAddresses = async (addrs) => {
    const updated = await pApi.put({ name, phone, address: JSON.stringify(addrs) });
    const stored  = JSON.parse(sessionStorage.getItem(session.userKey) || "{}");
    sessionStorage.setItem(session.userKey, JSON.stringify({ ...stored, address: updated.address }));
    return updated;
  };

  const signOut = () => {
    if (session.tokenKey) sessionStorage.removeItem(session.tokenKey);
    sessionStorage.removeItem(session.userKey);
    localStorage.removeItem("shopsphere_cart");
    window.dispatchEvent(new Event("sessionchange"));
    notify("Signed out");
    navigate("/");
  };

  if (loading) return <div className="empty"><p>Loading…</p></div>;

  if (!session || err) {
    return (
      <div className="empty">
        {err && <p>{err}</p>}
        <button className="btn btn-primary btn-lg" onClick={() => navigate("/login")}>Sign in</button>
      </div>
    );
  }

  return (
    <div className="pf-wrap">
      <div className="pf-card">
        {/* Cover photo banner */}
        <div className="pf-cover" data-role={session.role} />

        {/* Identity block floats over cover bottom */}
        <div className="pf-identity">
          <div className="pf-avatar" data-role={session.role}>{initials(name)}</div>
          <div className="pf-hero-name">{name || "—"}</div>
          <div className="pf-hero-role">{session.label}</div>
        </div>

        <div className="pf-body">
          {/* Personal details */}
          <div className="pf-section">
            <div className="pf-section-title">Personal details</div>

            <EditableField
              label="Full name"
              value={name}
              placeholder="Your full name"
              onSave={(v) => {
                if (!v) throw new Error("Name cannot be empty.");
                return saveField("name", v);
              }}
            />

            <div className="pf-field">
              <div className="pf-field-label">Email</div>
              <div className="pf-field-row">
                <span className="pf-field-value">{email}</span>
                <span className="pf-field-lock" title="Email cannot be changed">🔒</span>
              </div>
            </div>

            <EditableField
              label="Mobile number"
              value={phone}
              placeholder="9876543210"
              type="tel"
              onSave={(v) => {
                const e = rules.phone(v);
                if (e) throw new Error(e);
                return saveField("phone", v);
              }}
            />
          </div>

          {/* Password */}
          <ChangePasswordSection changePwd={pApi.changePwd} notify={notify} />

          {/* Addresses — buyer only */}
          {session.role === "buyer" && (
            <AddressesSection
              addresses={addresses}
              setAddresses={setAddresses}
              saveAddresses={saveAddresses}
              notify={notify}
            />
          )}
        </div>

        {/* Sign out */}
        <div className="pf-signout-row">
          <button className="btn pf-signout-btn" onClick={signOut}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
