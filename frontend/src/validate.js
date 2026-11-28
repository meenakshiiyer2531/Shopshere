export const rules = {
  required: (v, label = "This field") =>
    v && String(v).trim() ? "" : `${label} is required`,
  minLen: (v, n, label = "This field") =>
    String(v).trim().length >= n ? "" : `${label} must be at least ${n} characters`,
  email: (v) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())
      ? ""
      : "Enter a valid email address",
  phone: (v) =>
    /^[6-9]\d{9}$/.test(String(v).replace(/\s/g, ""))
      ? ""
      : "Enter a valid 10-digit Indian mobile number",
  pincode: (v) =>
    /^\d{6}$/.test(String(v).trim())
      ? ""
      : "Enter a valid 6-digit pincode",
  number: (v, label = "This field") =>
    !isNaN(v) && Number(v) > 0 ? "" : `${label} must be a positive number`,
  integer: (v, label = "This field") =>
    Number.isInteger(Number(v)) && Number(v) >= 0
      ? ""
      : `${label} must be a whole number (0 or more)`,
};

export function firstError(errs) {
  return Object.values(errs).find(Boolean) || "";
}
