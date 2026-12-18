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
    case "VIMEO":
      return /^\d{6,12}$/.test(videoId) ? `https://player.vimeo.com/video/${videoId}?dnt=1` : null;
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
