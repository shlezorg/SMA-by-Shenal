import { describe, expect, it } from "vitest";
import { percent } from "@/modules/learning/enrolment";
import { safeExternalUrl, videoEmbedUrl } from "@/modules/learning/video";
import { safeInternalLink } from "@/modules/notifications";

describe("video embeds", () => {
  it("builds privacy-friendly embed URLs from valid IDs only", () => {
    expect(videoEmbedUrl("YOUTUBE", "dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1");
    expect(videoEmbedUrl("VIMEO", "76979871")).toBe("https://player.vimeo.com/video/76979871?dnt=1");
    expect(videoEmbedUrl("YOUTUBE", "x\"><script>")).toBeNull();
    expect(videoEmbedUrl("YOUTUBE", "https://youtu.be/dQw4w9WgXcQ")).toBeNull();
    expect(videoEmbedUrl("VIMEO", "abc")).toBeNull();
  });
  it("hides providers that need signed storage URLs until storage is configured", () => {
    expect(videoEmbedUrl("BUNNY", "abc")).toBeNull();
    expect(videoEmbedUrl("FILE", "abc")).toBeNull();
    expect(videoEmbedUrl(null, null)).toBeNull();
  });
});

describe("links", () => {
  it("allows only http(s) external links", () => {
    expect(safeExternalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,x")).toBeNull();
    expect(safeExternalUrl("not a url")).toBeNull();
  });
  it("allows only internal notification links", () => {
    expect(safeInternalLink("/student/courses/x")).toBe("/student/courses/x");
    expect(safeInternalLink("//evil.example")).toBeNull();
    expect(safeInternalLink("https://evil.example")).toBeNull();
    expect(safeInternalLink(null)).toBeNull();
  });
});

describe("progress percent", () => {
  it("rounds and handles empty courses", () => {
    expect(percent(0, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33);
    expect(percent(3, 3)).toBe(100);
  });
});

import { parseVideoUrl } from "@/modules/learning/video";

describe("pasted video links", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s", { provider: "YOUTUBE", id: "dQw4w9WgXcQ" }],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", { provider: "YOUTUBE", id: "dQw4w9WgXcQ" }],
    ["https://m.youtube.com/shorts/dQw4w9WgXcQ", { provider: "YOUTUBE", id: "dQw4w9WgXcQ" }],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", { provider: "YOUTUBE", id: "dQw4w9WgXcQ" }],
    ["dQw4w9WgXcQ", { provider: "YOUTUBE", id: "dQw4w9WgXcQ" }],
    ["https://vimeo.com/76979871", { provider: "VIMEO", id: "76979871" }],
    ["https://vimeo.com/76979871/a1b2c3d4e5", { provider: "VIMEO", id: "76979871:a1b2c3d4e5" }],
    ["https://player.vimeo.com/video/76979871?h=a1b2c3d4e5", { provider: "VIMEO", id: "76979871:a1b2c3d4e5" }],
  ])("reads %s", (url, expected) => {
    expect(parseVideoUrl(url)).toEqual(expected);
  });

  it.each(["https://evil.example/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtube.com/watch?v=short", "hello"])(
    "rejects %s",
    (url) => expect(parseVideoUrl(url)).toBeNull(),
  );

  it("embeds unlisted Vimeo videos with their hash", () => {
    expect(videoEmbedUrl("VIMEO", "76979871:a1b2c3d4e5")).toBe("https://player.vimeo.com/video/76979871?dnt=1&h=a1b2c3d4e5");
  });
});
