import { baseUrl, env } from "@/lib/env";
import { payhereConfig, type PayHereConfig } from "./payhere";

/**
 * PayHere is usable only with merchant credentials AND a public base URL
 * (PayHere must reach /api/payhere/notify). Otherwise the site falls back to
 * the manual "request to join" flow.
 */
export function payhereSetup(): { cfg: PayHereConfig; base: string } | null {
  const e = env();
  const cfg = payhereConfig(e);
  const base = baseUrl(e);
  if (!cfg || !base) return null;
  return { cfg, base: base.replace(/\/$/, "") };
}
