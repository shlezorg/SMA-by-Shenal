import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Zoom integration: Server-to-Server OAuth to create, move and delete
 * meetings, plus webhook signature checks. The HTTP client is injectable so
 * tests can run against a fake; nothing here talks to Zoom unless the
 * ZOOM_* settings are present.
 * Docs: https://developers.zoom.us/docs/internal-apps/s2s-oauth/
 */

export interface ZoomConfig {
  accountId: string;
  clientId: string;
  clientSecret: string;
}

export function zoomConfig(e: { ZOOM_ACCOUNT_ID?: string; ZOOM_CLIENT_ID?: string; ZOOM_CLIENT_SECRET?: string }): ZoomConfig | null {
  if (!e.ZOOM_ACCOUNT_ID || !e.ZOOM_CLIENT_ID || !e.ZOOM_CLIENT_SECRET) return null;
  return { accountId: e.ZOOM_ACCOUNT_ID, clientId: e.ZOOM_CLIENT_ID, clientSecret: e.ZOOM_CLIENT_SECRET };
}

export interface MeetingInput {
  topic: string;
  startsAt: Date;
  durationMin: number;
}

export interface Meeting {
  id: string;
  joinUrl: string;
  passcode: string | null;
}

/** What the live-class module needs from a meeting service. */
export interface MeetingProvider {
  create(input: MeetingInput): Promise<Meeting>;
  update(meetingId: string, input: MeetingInput): Promise<void>;
  remove(meetingId: string): Promise<void>;
}

export class ZoomApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export class ZoomClient implements MeetingProvider {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly cfg: ZoomConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 30_000) return this.token.value;
    const basic = Buffer.from(`${this.cfg.clientId}:${this.cfg.clientSecret}`).toString("base64");
    const res = await this.fetchImpl(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(this.cfg.accountId)}`,
      { method: "POST", headers: { Authorization: `Basic ${basic}` } },
    );
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; reason?: string };
    if (!res.ok || !body.access_token) throw new ZoomApiError(`Zoom sign-in failed${body.reason ? `: ${body.reason}` : ""}. Check the ZOOM_* settings.`, res.status);
    this.token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3000) * 1000 };
    return this.token.value;
  }

  private async call(method: string, path: string, body?: unknown) {
    const res = await this.fetchImpl(`https://api.zoom.us/v2${path}`, {
      method,
      headers: { Authorization: `Bearer ${await this.accessToken()}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return null;
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { message?: string };
    if (!res.ok) throw new ZoomApiError(`Zoom said: ${json.message ?? res.statusText}`, res.status);
    return json;
  }

  private payload(i: MeetingInput) {
    return {
      topic: i.topic.slice(0, 200),
      type: 2, // scheduled meeting
      start_time: i.startsAt.toISOString().replace(/\.\d{3}Z$/, "Z"),
      duration: i.durationMin,
      timezone: "Asia/Colombo",
      settings: { waiting_room: true, join_before_host: false, mute_upon_entry: true, approval_type: 2 },
    };
  }

  async create(input: MeetingInput): Promise<Meeting> {
    const m = (await this.call("POST", "/users/me/meetings", this.payload(input))) as { id?: number | string; join_url?: string; password?: string } | null;
    if (!m?.id || !m.join_url) throw new ZoomApiError("Zoom did not return a meeting.");
    return { id: String(m.id), joinUrl: m.join_url, passcode: m.password ?? null };
  }

  async update(meetingId: string, input: MeetingInput): Promise<void> {
    await this.call("PATCH", `/meetings/${encodeURIComponent(meetingId)}`, this.payload(input));
  }

  async remove(meetingId: string): Promise<void> {
    try {
      await this.call("DELETE", `/meetings/${encodeURIComponent(meetingId)}`);
    } catch (e) {
      if (e instanceof ZoomApiError && e.status === 404) return; // already gone
      throw e;
    }
  }
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

const hmac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");

/** Zoom signs `v0:{timestamp}:{raw body}` with the app's secret token. */
export function verifyWebhook(secret: string, rawBody: string, timestamp: string | null, signature: string | null, now = Date.now()): boolean {
  if (!timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts * 1000) > 5 * 60_000) return false; // replay guard
  const expected = Buffer.from(`v0=${hmac(secret, `v0:${timestamp}:${rawBody}`)}`);
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Answer to Zoom's `endpoint.url_validation` challenge when the webhook is first saved. */
export function validationResponse(secret: string, plainToken: string) {
  return { plainToken, encryptedToken: hmac(secret, plainToken) };
}
