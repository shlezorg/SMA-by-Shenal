import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { applyZoomMeetingEvent } from "@/modules/live/classes";
import { validationResponse, verifyWebhook } from "@/modules/live/zoom";

/**
 * Zoom event subscription: meeting.started / meeting.ended set a class LIVE or
 * COMPLETED. No session; the x-zm-signature header is the proof. Zoom's
 * one-off URL validation challenge is answered with the same secret.
 */
export async function POST(req: Request) {
  const secret = env().ZOOM_WEBHOOK_SECRET;
  if (!secret) return new NextResponse("Zoom webhook is not configured", { status: 503 });

  const raw = await req.text();
  let event: { event?: string; payload?: { plainToken?: string; object?: { id?: string | number } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  if (event.event === "endpoint.url_validation" && event.payload?.plainToken) {
    return NextResponse.json(validationResponse(secret, event.payload.plainToken));
  }
  if (!verifyWebhook(secret, raw, req.headers.get("x-zm-request-timestamp"), req.headers.get("x-zm-signature"))) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  const id = event.payload?.object?.id;
  if (event.event && id !== undefined) await applyZoomMeetingEvent(db, event.event, String(id));
  return new NextResponse("OK", { status: 200 });
}
