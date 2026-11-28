/** Thin API client wrapping fetch calls to the Express backend. */
const BASE = "/api";

async function handle(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  // Products
  listProducts: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return fetch(`${BASE}/products${qs ? `?${qs}` : ""}`).then(handle);
  },
  getProduct: (id) => fetch(`${BASE}/products/${id}`).then(handle),
  createProduct: (body) =>
    fetch(`${BASE}/products`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  updateProduct: (id, body) =>
    fetch(`${BASE}/products/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  deleteProduct: (id) =>
    fetch(`${BASE}/products/${id}`, { method: "DELETE" }).then(handle),

  // Orders — buyer sees only their own orders (requires user token)
  listOrders: () => fetch(`${BASE}/orders`, {
    headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
  }).then(handle),
  createOrder: (body) =>
    fetch(`${BASE}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  updateOrderStatus: (id, status) =>
    fetch(`${BASE}/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).then(handle),
  cancelOrder: (id) =>
    fetch(`${BASE}/orders/${id}/cancel`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),
  deleteOrder: (id) =>
    fetch(`${BASE}/orders/${id}`, { method: "DELETE" }).then(handle),

  // Payments (Razorpay)
  createPaymentOrder: (amount) =>
    fetch(`${BASE}/payment/order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount }),
    }).then(handle),
  verifyPayment: (body) =>
    fetch(`${BASE}/payment/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),

  // User login & registration (buyers)
  userLogin: (body) =>
    fetch(`${BASE}/auth/user-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  register: (body) =>
    fetch(`${BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  resetPassword: (body) =>
    fetch(`${BASE}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),
  getProfile: () =>
    fetch(`${BASE}/auth/profile`, {
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),
  updateProfile: (body) =>
    fetch(`${BASE}/auth/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
      body: JSON.stringify(body),
    }).then(handle),
  changePassword: (body) =>
    fetch(`${BASE}/auth/change-password`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
      body: JSON.stringify(body),
    }).then(handle),

  // Address book (normalized addresses table)
  getAddresses: () =>
    fetch(`${BASE}/auth/addresses`, {
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),
  addAddress: (body) =>
    fetch(`${BASE}/auth/addresses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
      body: JSON.stringify(body),
    }).then(handle),
  removeAddress: (id) =>
    fetch(`${BASE}/auth/addresses/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),
  setDefaultAddress: (id) =>
    fetch(`${BASE}/auth/addresses/${id}/default`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),

  // Admin login
  login: (body) =>
    fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),

  // Supplier login
  supplierLogin: (body) =>
    fetch(`${BASE}/auth/supplier-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),

  // Delivery login
  deliveryLogin: (body) =>
    fetch(`${BASE}/auth/delivery-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle),

  // Admin-scoped calls (no token validation on backend currently — matches existing pattern)
  admin: {
    getDeliveryPersons: () => fetch(`${BASE}/admin/delivery-persons`).then(handle),
    addDeliveryPerson: (body) => fetch(`${BASE}/admin/delivery-persons`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(handle),
    assignDeliveryPerson: (orderId, deliveryPersonId) => fetch(`${BASE}/admin/orders/${orderId}/assign`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deliveryPersonId }) }).then(handle),
    getOrders: () => fetch(`${BASE}/admin/orders`).then(handle),
    getApplications: () => fetch(`${BASE}/admin/supplier-applications`).then(handle),
    approveApplication: (id, password) => fetch(`${BASE}/admin/supplier-applications/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve", password }) }).then(handle),
    rejectApplication: (id) => fetch(`${BASE}/admin/supplier-applications/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reject" }) }).then(handle),
  },

  // Supplier-scoped calls (require Bearer token)
  supplier: {
    getProfile: () => fetch(`${BASE}/supplier/profile`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` } }).then(handle),
    updateProfile: (body) => fetch(`${BASE}/supplier/profile`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` }, body: JSON.stringify(body) }).then(handle),
    changePassword: (body) => fetch(`${BASE}/supplier/change-password`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` }, body: JSON.stringify(body) }).then(handle),
    getProducts: () => fetch(`${BASE}/supplier/products`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` } }).then(handle),
    addProduct: (body) => fetch(`${BASE}/supplier/products`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` }, body: JSON.stringify(body) }).then(handle),
    updateProduct: (id, body) => fetch(`${BASE}/supplier/products/${id}`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` }, body: JSON.stringify(body) }).then(handle),
    deleteProduct: (id) => fetch(`${BASE}/supplier/products/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` } }).then(handle),
    getOrders: () => fetch(`${BASE}/supplier/orders`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_supplier_token")}` } }).then(handle),
  },

  // Delivery-scoped calls (require Bearer token)
  delivery: {
    getProfile: () => fetch(`${BASE}/delivery/profile`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` } }).then(handle),
    updateProfile: (body) => fetch(`${BASE}/delivery/profile`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` }, body: JSON.stringify(body) }).then(handle),
    changePassword: (body) => fetch(`${BASE}/delivery/change-password`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` }, body: JSON.stringify(body) }).then(handle),
    getOrders: () => fetch(`${BASE}/delivery/orders`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` } }).then(handle),
    updateStatus: (id, deliveryStatus) => fetch(`${BASE}/delivery/orders/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` }, body: JSON.stringify({ deliveryStatus }) }).then(handle),
    getHistory: () => fetch(`${BASE}/delivery/history`, { headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_delivery_token")}` } }).then(handle),
  },

  reviews: {
    get: (productId) => {
      const token = sessionStorage.getItem("shopsphere_user_token");
      return fetch(`${BASE}/reviews/${productId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }).then(handle);
    },
    post: (productId, body) => fetch(`${BASE}/reviews/${productId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
      body: JSON.stringify(body),
    }).then(handle),
    put: (productId, body) => fetch(`${BASE}/reviews/${productId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
      body: JSON.stringify(body),
    }).then(handle),
    delete: (productId) => fetch(`${BASE}/reviews/${productId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("shopsphere_user_token")}` },
    }).then(handle),
  },

  // ShopSphere AI (glass-box AI layer)
  ai: {
    status: () => fetch(`${BASE}/ai/status`).then(handle),
    chat: (message) => {
      const token = sessionStorage.getItem("shopsphere_user_token");
      return fetch(`${BASE}/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message }),
      }).then(handle);
    },
    ask: (nl) =>
      fetch(`${BASE}/ai/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nl }),
      }).then(handle),
    vibe: (nl) =>
      fetch(`${BASE}/ai/vibe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nl }),
      }).then(handle),
    budget: (nl) =>
      fetch(`${BASE}/ai/budget`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nl }),
      }).then(handle),
    recommend: (productId, limit = 4) =>
      fetch(`${BASE}/ai/recommend?productId=${encodeURIComponent(productId)}&limit=${limit}`).then(handle),
    priceMeter: (productId) =>
      fetch(`${BASE}/ai/price-meter/${encodeURIComponent(productId)}`).then(handle),
    support: (message, orderId) =>
      fetch(`${BASE}/ai/support`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, orderId }),
      }).then(handle),
    feedback: (body) =>
      fetch(`${BASE}/ai/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(handle),
    log: (limit = 50) => fetch(`${BASE}/ai/log?limit=${limit}`).then(handle),
    tickets: (limit = 50) => fetch(`${BASE}/ai/tickets?limit=${limit}`).then(handle),
  },
};

// Load the Razorpay Checkout script once, on demand.
export function loadRazorpay() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// Format paise-free INR nicely, e.g. 8999 -> ₹8,999
export const inr = (n) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

// Build a two-letter monogram from a product name, e.g. "Aurora Wireless" -> "AW"
export const monogram = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

// Black Friday demo sale — a deterministic discount per product. The real
// (charged) price is unchanged; we derive an inflated "MRP" so the shown sale
// price equals the actual price, with a struck-through was-price and % off.
export function saleInfo(product) {
  const key = String(product?.id || product?.name || "");
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const pct = [20, 25, 30, 35, 40, 50][h % 6];
  const mrp = Math.round(Number(product.price) / (1 - pct / 100));
  return { pct, mrp, price: Number(product.price) };
}
