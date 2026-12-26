import { createHash, timingSafeEqual } from "node:crypto";

/**
 * PayHere (Sri Lanka) one-time checkout. Pure functions: no database, no
 * network. Docs: https://support.payhere.lk/api-&-mobile-sdk/payhere-checkout
 *
 * - Checkout: the browser POSTs a form to PayHere. The `hash` field proves the
 *   amount and order id came from us: MD5(merchant_id + order_id + amount +
 *   currency + MD5(secret).toUpperCase()).toUpperCase().
 * - Notification: PayHere POSTs to our `notify_url`. `md5sig` is MD5(merchant_id
 *   + order_id + payhere_amount + payhere_currency + status_code +
 *   MD5(secret).toUpperCase()).toUpperCase(). Only a notification with a valid
 *   signature may change a payment.
 */

export interface PayHereConfig {
  merchantId: string;
  merchantSecret: string;
  sandbox: boolean;
}

export const PAYHERE_CHECKOUT_URL = {
  live: "https://www.payhere.lk/pay/checkout",
  sandbox: "https://sandbox.payhere.lk/pay/checkout",
} as const;

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();

/** 150050 → "1500.50". PayHere wants a plain two-decimal number, no separators. */
export function formatAmount(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2);
}

export function checkoutHash(cfg: PayHereConfig, orderId: string, amountMinor: number, currency: string): string {
  return md5(cfg.merchantId + orderId + formatAmount(amountMinor) + currency + md5(cfg.merchantSecret));
}

export function checkoutUrl(cfg: PayHereConfig): string {
  return cfg.sandbox ? PAYHERE_CHECKOUT_URL.sandbox : PAYHERE_CHECKOUT_URL.live;
}

export interface CheckoutFields {
  orderId: string;
  items: string;
  amountMinor: number;
  currency: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
}

/** The hidden form fields the browser posts to PayHere. */
export function checkoutForm(cfg: PayHereConfig, f: CheckoutFields): Record<string, string> {
  return {
    merchant_id: cfg.merchantId,
    return_url: f.returnUrl,
    cancel_url: f.cancelUrl,
    notify_url: f.notifyUrl,
    order_id: f.orderId,
    items: f.items.slice(0, 250),
    currency: f.currency,
    amount: formatAmount(f.amountMinor),
    first_name: f.firstName,
    last_name: f.lastName,
    email: f.email,
    phone: f.phone,
    // PayHere requires these; the academy does not collect a postal address.
    address: "Not provided",
    city: "Not provided",
    country: "Sri Lanka",
    hash: checkoutHash(cfg, f.orderId, f.amountMinor, f.currency),
  };
}

/** Fields of PayHere's server-to-server notification that we use. */
export interface PayHereNotification {
  merchant_id: string;
  order_id: string;
  payment_id: string;
  payhere_amount: string;
  payhere_currency: string;
  status_code: string;
  md5sig: string;
  method?: string;
}

export function parseNotification(form: URLSearchParams): PayHereNotification | null {
  const get = (k: string) => form.get(k) ?? "";
  const n: PayHereNotification = {
    merchant_id: get("merchant_id"),
    order_id: get("order_id"),
    payment_id: get("payment_id"),
    payhere_amount: get("payhere_amount"),
    payhere_currency: get("payhere_currency"),
    status_code: get("status_code"),
    md5sig: get("md5sig"),
    method: form.get("method") ?? undefined,
  };
  return n.merchant_id && n.order_id && n.payhere_amount && n.payhere_currency && n.status_code && n.md5sig ? n : null;
}

export function verifyNotification(cfg: PayHereConfig, n: PayHereNotification): boolean {
  if (n.merchant_id !== cfg.merchantId) return false;
  const expected = md5(n.merchant_id + n.order_id + n.payhere_amount + n.payhere_currency + n.status_code + md5(cfg.merchantSecret));
  const a = Buffer.from(expected);
  const b = Buffer.from(n.md5sig.toUpperCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

export type PayHereOutcome = "SUCCEEDED" | "PENDING" | "CANCELLED" | "FAILED" | "CHARGEDBACK";

/** PayHere status_code: 2 success, 0 pending, -1 cancelled, -2 failed, -3 chargedback. */
export function outcomeOf(statusCode: string): PayHereOutcome | null {
  switch (statusCode) {
    case "2": return "SUCCEEDED";
    case "0": return "PENDING";
    case "-1": return "CANCELLED";
    case "-2": return "FAILED";
    case "-3": return "CHARGEDBACK";
    default: return null;
  }
}

/** PayHere's `method` code ("VISA", "MASTER", "EZCASH", "GENIE"...) mapped to ours. */
export function methodOf(method: string | undefined): "CARD" | "WALLET" | "OTHER" {
  const m = (method ?? "").toUpperCase();
  if (["VISA", "MASTER", "AMEX"].includes(m)) return "CARD";
  if (["EZCASH", "MCASH", "GENIE", "FRIMI"].includes(m)) return "WALLET";
  return "OTHER";
}

export function payhereConfig(e: { PAYHERE_MERCHANT_ID?: string; PAYHERE_MERCHANT_SECRET?: string; PAYHERE_SANDBOX?: string }): PayHereConfig | null {
  if (!e.PAYHERE_MERCHANT_ID || !e.PAYHERE_MERCHANT_SECRET) return null;
  return { merchantId: e.PAYHERE_MERCHANT_ID, merchantSecret: e.PAYHERE_MERCHANT_SECRET, sandbox: e.PAYHERE_SANDBOX !== "false" };
}
