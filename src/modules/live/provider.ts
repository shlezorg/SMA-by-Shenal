import { env } from "@/lib/env";
import { ZoomClient, zoomConfig } from "./zoom";

let client: ZoomClient | null | undefined;

/** The Zoom client when ZOOM_* are set, otherwise null (teachers then paste a link). */
export function getZoom(): ZoomClient | null {
  if (client === undefined) {
    const cfg = zoomConfig(env());
    client = cfg ? new ZoomClient(cfg) : null;
  }
  return client;
}
