import { describe, expect, it } from "vitest";
import { isUploadType, lessonObjectKey, MAX_UPLOAD_BYTES, parseLessonObjectKey, safeFileName } from "@/modules/teaching/file-rules";
import { formatBytes } from "@/lib/format";

const lessonId = "01a289b0-355d-747b-8546-fe77aba3c115";

describe("lesson file rules", () => {
  it("accepts only PDFs and common images", () => {
    expect(["application/pdf", "image/png", "image/jpeg", "image/webp"].every(isUploadType)).toBe(true);
    expect(isUploadType("image/svg+xml")).toBe(false); // SVG can carry scripts
    expect(isUploadType("text/html")).toBe(false);
    expect(isUploadType("constructor")).toBe(false);
    expect(MAX_UPLOAD_BYTES).toBe(25 * 1024 * 1024);
  });

  it("makes safe file names with the extension of the real type", () => {
    expect(safeFileName("Week 1 – Algebra notes.PDF", "application/pdf")).toBe("Week-1-Algebra-notes.pdf");
    expect(safeFileName("../../etc/passwd", "image/png")).toBe("file.png");
    expect(safeFileName("ගණිතය.jpg", "image/jpeg")).toBe("file.jpg");
    expect(safeFileName("photo.exe", "image/webp")).toBe("photo.webp");
  });

  it("builds object keys that round-trip and rejects anything else", () => {
    const key = lessonObjectKey(lessonId, "notes.pdf");
    expect(parseLessonObjectKey(key)).toEqual({ lessonId, fileName: "notes.pdf" });
    expect(lessonObjectKey(lessonId, "notes.pdf")).not.toBe(key);
    expect(parseLessonObjectKey(`lessons/${lessonId}/../x`)).toBeNull();
    expect(parseLessonObjectKey(`payments/${lessonId}/${lessonId}/x.pdf`)).toBeNull();
    expect(parseLessonObjectKey(`lessons/${lessonId}/${lessonId}/a/b.pdf`)).toBeNull();
  });

  it("formats sizes for people", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });
});
