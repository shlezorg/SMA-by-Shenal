import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { applyNotification } from "@/modules/billing/payments";
import { parseNotification } from "@/modules/billing/payhere";
import { payhereSetup } from "@/modules/billing/config";

/**
 * PayHere's server-to-server payment notification (the `notify_url`). It has
 * no session; the md5sig signature is the only proof it came from PayHere.
 * Unsigned or wrongly signed messages are stored for review and change nothing.
 */
export async function POST(req: Request) {
  const setup = payhereSetup();
  if (!setup) return new NextResponse("PayHere is not configured", { status: 503 });

  const body = new URLSearchParams(await req.text());
  const n = parseNotification(body);
  if (!n) return new NextResponse("Bad request", { status: 400 });

  const res = await applyNotification(db, setup.cfg, n, Object.fromEntries(body));
  if (!res.ok) return new NextResponse("Invalid signature", { status: 400 });
  return new NextResponse("OK", { status: 200 });
}
