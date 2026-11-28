/** Shared Razorpay instance — imported by payment.js and orders.js. */
const Razorpay = require("razorpay");
const config   = require("../config");

const configured = Boolean(config.razorpay.keyId && config.razorpay.keySecret);

module.exports = configured
  ? new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret })
  : null;
