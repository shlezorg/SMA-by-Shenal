import type { VideoProvider } from "@/generated/prisma/enums";

/**
 * Turns a stored provider + video ID into an embeddable player URL.
 * IDs are validated strictly so a bad value can never inject a URL.
 * Bunny Stream and uploaded files need signed URLs from a storage provider,
 * which is not configured yet, so they return null and are not shown.
 */
export function videoEmbedUrl(provider: VideoProvider | null, videoId: string | null): string | null {
  if (!provider || !videoId) return null;
  switch (provider) {
    case "YOUTUBE":
      return /^[A-Za-z0-9_-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`
        : null;
    case "VIMEO": {
      // Unlisted Vimeo videos carry a privacy hash, stored as "<id>:<hash>".
      const m = /^(\d{6,12})(?::([a-f0-9]{6,20}))?$/.exec(videoId);
      if (!m) return null;
      return `https://player.vimeo.com/video/${m[1]}?dnt=1${m[2] ? `&h=${m[2]}` : ""}`;
    }
    default:
      return null;
  }
}

/** Only http(s) links are shown for LINK resources. */
export function safeExternalUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Reads a pasted YouTube or Vimeo address (or a bare ID) into provider + ID.
 * Accepts youtube.com/watch?v=, youtu.be/, /embed/, /shorts/ and vimeo.com/123.
 */
export function parseVideoUrl(input: string): { provider: "YOUTUBE" | "VIMEO"; id: string } | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return { provider: "YOUTUBE", id: raw };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1] ?? null;
  } else if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /^\/(?:video\/)?(\d{6,12})(?:\/([a-f0-9]{6,20}))?\/?$/.exec(u.pathname);
    if (!m) return null;
    const hash = m[2] ?? u.searchParams.get("h");
    return { provider: "VIMEO", id: hash && /^[a-f0-9]{6,20}$/.test(hash) ? `${m[1]}:${hash}` : m[1]! };
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { provider: "YOUTUBE", id } : null;
}
