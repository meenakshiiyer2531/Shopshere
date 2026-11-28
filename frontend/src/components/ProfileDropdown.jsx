import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";

function getSession() {
  if (sessionStorage.getItem("shopsphere_user_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_user") || "{}");
    return { role: "buyer", label: "Buyer", tokenKey: "shopsphere_user_token", userKey: "shopsphere_user", user: u };
  }
  if (sessionStorage.getItem("shopsphere_supplier_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_supplier_user") || "{}");
    return { role: "supplier", label: "Supplier", tokenKey: "shopsphere_supplier_token", userKey: "shopsphere_supplier_user", user: u };
  }
  if (sessionStorage.getItem("shopsphere_delivery_token")) {
    const u = JSON.parse(sessionStorage.getItem("shopsphere_delivery_user") || "{}");
    return { role: "delivery", label: "Delivery", tokenKey: "shopsphere_delivery_token", userKey: "shopsphere_delivery_user", user: u };
  }
  if (sessionStorage.getItem("shopsphere_admin")) {
    return { role: "admin", label: "Admin", tokenKey: null, userKey: "shopsphere_admin", user: { name: "Admin" } };
  }
  return null;
}

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function profileApi(role) {
  if (role === "buyer") return { get: api.getProfile, put: api.updateProfile };
  if (role === "supplier") return { get: api.supplier.getProfile, put: api.supplier.updateProfile };
  if (role === "delivery") return { get: api.delivery.getProfile, put: api.delivery.updateProfile };
  return null;
}

export default function ProfileDropdown({ notify }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(getSession);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    const sync = () => setSession(getSession());
    window.addEventListener("sessionchange", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("sessionchange", sync); window.removeEventListener("storage", sync); };
  }, []);

  // Load profile when dropdown opens
  useEffect(() => {
    if (!open || !session) return;
    const pApi = profileApi(session.role);
    if (!pApi) return;
    setName(session.user.name || "");
    setEmail(session.user.email || "");
    setPhone(session.user.phone || "");
    pApi.get().then((u) => {
      setName(u.name || "");
      setEmail(u.email || "");
      setPhone(u.phone || "");
    }).catch(() => {});
    setErr("");
    setSaved(false);
  }, [open, session]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  if (!session) return null;

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setErr("Name cannot be empty."); return; }
    setSaving(true); setErr("");
    try {
      const pApi = profileApi(session.role);
      const updated = await pApi.put({ name: name.trim(), phone });
      // Update sessionStorage so Navbar re-reads it
      const stored = JSON.parse(sessionStorage.getItem(session.userKey) || "{}");
      sessionStorage.setItem(session.userKey, JSON.stringify({ ...stored, name: updated.name, phone: updated.phone }));
      window.dispatchEvent(new Event("sessionchange"));
      setSaved(true);
      notify?.("Profile updated");
    } catch (e) {
      setErr(e.message || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const signOut = () => {
    if (session.tokenKey) sessionStorage.removeItem(session.tokenKey);
    sessionStorage.removeItem(session.userKey);
    window.dispatchEvent(new Event("sessionchange"));
    setOpen(false);
    setSession(null);
    notify?.("Signed out");
    navigate("/");
  };

  return (
    <div ref={panelRef} style={{ position: "relative" }}>
      <button
        className="profile-icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Profile"
        aria-expanded={open}
      >
        {initials(session.user.name)}
      </button>

      {open && (
        <div className="profile-dropdown">
          <div className="profile-dropdown-head">
            <div className="profile-dropdown-avatar">{initials(name || session.user.name)}</div>
            <div>
              <div className="profile-dropdown-name">{name || session.user.name}</div>
              <span className="profile-dropdown-role">{session.label}</span>
            </div>
          </div>

          {session.role === "admin" ? (
            <a href="/admin" className="btn btn-primary profile-dropdown-save" style={{ textAlign: "center", textDecoration: "none", display: "block" }}>
              Go to Admin Panel
            </a>
          ) : (
            <form className="profile-dropdown-form" onSubmit={save}>
              <label>
                <span>Name</span>
                <input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} placeholder="Your name" required />
              </label>
              <label>
                <span>Email</span>
                <input value={email} disabled style={{ opacity: 0.55, cursor: "not-allowed" }} />
              </label>
              <label>
                <span>Mobile</span>
                <input value={phone} onChange={(e) => { setPhone(e.target.value); setSaved(false); }} placeholder="Mobile number" type="tel" />
              </label>
              {err && <p className="profile-dropdown-err">{err}</p>}
              {saved && <p className="profile-dropdown-ok">Saved!</p>}
              <button type="submit" className="btn btn-primary profile-dropdown-save" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </form>
          )}

          <hr className="profile-dropdown-sep" />

          <button className="profile-dropdown-signout" onClick={signOut}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
