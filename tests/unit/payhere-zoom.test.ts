import { createHash, createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { checkoutForm, checkoutHash, formatAmount, methodOf, outcomeOf, parseNotification, payhereConfig, verifyNotification } from "@/modules/billing/payhere";
import { periodEnd } from "@/modules/billing/payments";
import { colomboToDate } from "@/modules/live/classes";
import { validationResponse, verifyWebhook, ZoomApiError, ZoomClient } from "@/modules/live/zoom";

const md5 = (s: string) => createHash("md5").update(s).digest("hex").toUpperCase();
const cfg = { merchantId: "1211149", merchantSecret: "test-secret-value", sandbox: true };

describe("PayHere signatures", () => {
  it("formats amounts with two decimals and no separators", () => {
    expect(formatAmount(150050)).toBe("1500.50");
    expect(formatAmount(100000)).toBe("1000.00");
  });

  it("signs the checkout exactly as PayHere documents", () => {
    const expected = md5("1211149" + "SMA-1" + "1000.00" + "LKR" + md5("test-secret-value"));
    expect(checkoutHash(cfg, "SMA-1", 100000, "LKR")).toBe(expected);
    const form = checkoutForm(cfg, { orderId: "SMA-1", items: "x", amountMinor: 100000, currency: "LKR", firstName: "A", lastName: "B", email: "a@b.test", phone: "0771234567", returnUrl: "https://x/r", cancelUrl: "https://x/c", notifyUrl: "https://x/n" });
    expect(form.hash).toBe(expected);
    expect(form.amount).toBe("1000.00");
  });

  function notification(over: Record<string, string> = {}) {
    const f = { merchant_id: "1211149", order_id: "SMA-1", payment_id: "320032", payhere_amount: "1000.00", payhere_currency: "LKR", status_code: "2", ...over };
    const md5sig = md5(f.merchant_id + f.order_id + f.payhere_amount + f.payhere_currency + f.status_code + md5("test-secret-value"));
    return parseNotification(new URLSearchParams({ ...f, md5sig, method: "VISA" }))!;
  }

  it("accepts a correctly signed notification and rejects tampering", () => {
    expect(verifyNotification(cfg, notification())).toBe(true);
    const tampered = { ...notification(), payhere_amount: "1.00" };
    expect(verifyNotification(cfg, tampered)).toBe(false);
    expect(verifyNotification(cfg, { ...notification(), md5sig: "0".repeat(32) })).toBe(false);
    expect(verifyNotification({ ...cfg, merchantSecret: "other-secret-value" }, notification())).toBe(false);
    expect(verifyNotification({ ...cfg, merchantId: "999" }, notification())).toBe(false);
  });

  it("ignores messages missing required fields", () => {
    expect(parseNotification(new URLSearchParams({ order_id: "x" }))).toBeNull();
  });

  it("maps status codes and methods", () => {
    expect(["2", "0", "-1", "-2", "-3", "9"].map(outcomeOf)).toEqual(["SUCCEEDED", "PENDING", "CANCELLED", "FAILED", "CHARGEDBACK", null]);
    expect(methodOf("VISA")).toBe("CARD");
    expect(methodOf("EZCASH")).toBe("WALLET");
    expect(methodOf(undefined)).toBe("OTHER");
  });

  it("is sandbox unless PAYHERE_SANDBOX=false, and off without credentials", () => {
    expect(payhereConfig({})).toBeNull();
    expect(payhereConfig({ PAYHERE_MERCHANT_ID: "1", PAYHERE_MERCHANT_SECRET: "12345678" })?.sandbox).toBe(true);
    expect(payhereConfig({ PAYHERE_MERCHANT_ID: "1", PAYHERE_MERCHANT_SECRET: "12345678", PAYHERE_SANDBOX: "false" })?.sandbox).toBe(false);
  });
});

describe("billing periods", () => {
  it("adds weeks, months and years; clamps month ends; one-time has no end", () => {
    const d = (s: string) => new Date(s);
    expect(periodEnd(d("2026-01-10T00:00:00Z"), "WEEK", 2)?.toISOString()).toBe("2026-01-24T00:00:00.000Z");
    expect(periodEnd(d("2026-01-31T00:00:00Z"), "MONTH", 1)?.toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(periodEnd(d("2026-11-15T00:00:00Z"), "MONTH", 3)?.toISOString()).toBe("2027-02-15T00:00:00.000Z");
    expect(periodEnd(d("2026-05-01T00:00:00Z"), "YEAR", 1)?.toISOString()).toBe("2027-05-01T00:00:00.000Z");
    expect(periodEnd(d("2026-05-01T00:00:00Z"), "ONE_TIME", 1)).toBeNull();
  });
});

describe("live class times", () => {
  it("reads typed date and time as Sri Lanka time (UTC+5:30)", () => {
    expect(colomboToDate("2027-03-01", "18:30").toISOString()).toBe("2027-03-01T13:00:00.000Z");
  });
});

describe("Zoom client (fake HTTP, no real Zoom)", () => {
  const zc = { accountId: "acc", clientId: "cid", clientSecret: "sec" };
  function fakeFetch(handlers: Record<string, (init: RequestInit) => Response>) {
    return vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
      const u = String(url);
      const key = Object.keys(handlers).find((k) => `${init.method ?? "GET"} ${u}`.startsWith(k));
      if (!key) throw new Error(`unexpected request ${init.method} ${u}`);
      return handlers[key]!(init);
    }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("signs in with server-to-server OAuth once, then creates a meeting", async () => {
    const f = fakeFetch({
      "POST https://zoom.us/oauth/token?grant_type=account_credentials&account_id=acc": (init) => {
        expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("cid:sec").toString("base64")}`);
        return json({ access_token: "tok", expires_in: 3600 });
      },
      "POST https://api.zoom.us/v2/users/me/meetings": (init) => {
        expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
        const body = JSON.parse(String(init.body));
        expect(body).toMatchObject({ topic: "Maths", type: 2, start_time: "2027-03-01T13:00:00Z", duration: 60, timezone: "Asia/Colombo" });
        return json({ id: 123456789, join_url: "https://zoom.us/j/123456789?pwd=x", password: "abc123" }, 201);
      },
    });
    const z = new ZoomClient(zc, f);
    const m = await z.create({ topic: "Maths", startsAt: new Date("2027-03-01T13:00:00Z"), durationMin: 60 });
    await z.create({ topic: "Maths", startsAt: new Date("2027-03-01T13:00:00Z"), durationMin: 60 });
    expect(m).toEqual({ id: "123456789", joinUrl: "https://zoom.us/j/123456789?pwd=x", passcode: "abc123" });
    expect(f.mock.calls.filter((c: unknown[]) => String(c[0]).includes("oauth/token"))).toHaveLength(1);
  });

  it("reports sign-in and API failures in plain words", async () => {
    const bad = new ZoomClient(zc, fakeFetch({ "POST https://zoom.us/oauth": () => json({ reason: "Invalid client_id or client_secret" }, 400) }));
    await expect(bad.create({ topic: "x", startsAt: new Date(), durationMin: 30 })).rejects.toThrow(/Zoom sign-in failed: Invalid client_id/);
    const apiFail = new ZoomClient(zc, fakeFetch({
      "POST https://zoom.us/oauth": () => json({ access_token: "t", expires_in: 3600 }),
      "POST https://api.zoom.us": () => json({ message: "Invalid access token scopes" }, 400),
    }));
    await expect(apiFail.create({ topic: "x", startsAt: new Date(), durationMin: 30 })).rejects.toBeInstanceOf(ZoomApiError);
  });

  it("treats deleting an already-deleted meeting as success", async () => {
    const z = new ZoomClient(zc, fakeFetch({
      "POST https://zoom.us/oauth": () => json({ access_token: "t", expires_in: 3600 }),
      "DELETE https://api.zoom.us/v2/meetings/42": () => json({ message: "Meeting does not exist" }, 404),
    }));
    await expect(z.remove("42")).resolves.toBeUndefined();
  });
});

describe("Zoom webhook signatures", () => {
  const secret = "zoom-webhook-secret";
  const sign = (body: string, ts: string) => `v0=${createHmac("sha256", secret).update(`v0:${ts}:${body}`).digest("hex")}`;
  const now = Date.UTC(2027, 0, 1, 12, 0, 0);
  const ts = String(now / 1000);

  it("accepts a good signature and rejects bad, missing or replayed ones", () => {
    const body = '{"event":"meeting.ended"}';
    expect(verifyWebhook(secret, body, ts, sign(body, ts), now)).toBe(true);
    expect(verifyWebhook(secret, body + " ", ts, sign(body, ts), now)).toBe(false);
    expect(verifyWebhook(secret, body, ts, null, now)).toBe(false);
    expect(verifyWebhook("other", body, ts, sign(body, ts), now)).toBe(false);
    expect(verifyWebhook(secret, body, ts, sign(body, ts), now + 10 * 60_000)).toBe(false);
  });

  it("answers the URL validation challenge", () => {
    const r = validationResponse(secret, "plain");
    expect(r.encryptedToken).toBe(createHmac("sha256", secret).update("plain").digest("hex"));
  });
});
