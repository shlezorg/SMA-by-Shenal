# 0005. PayHere with server-side verification

**Context.** Families pay in LKR with local cards; the current site charges in
USD. Options reviewed: PayHere (Lite: no monthly fee, about 3.9%; Plus: LKR
2,990/month, about 2.99%), WEBXPAY (about 2.5–2.8%), bank IPGs (setup and
annual fees).

**Decision.** PayHere Checkout for one-off fees and the Recurring API for
monthly subscriptions, plus manual bank-transfer payments verified by an admin.

**Rules.**
- Access is granted only on PayHere's server-to-server `notify_url` call with
  `status_code = 2` and a matching `md5sig`
  (`MD5(merchant_id + order_id + amount + currency + status_code + MD5(secret).upper()).upper()`).
- Every notification is stored in `payment_events` first, keyed for idempotency.
- Amount and currency are checked against our `payments` row.
- No card data is ever handled; credentials come from environment variables.

**Consequences.** Needs a Sri Lankan business account and domain approval in
the PayHere portal. Sandbox testing before go-live.
