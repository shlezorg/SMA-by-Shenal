/** File types teachers can upload to a lesson, and the resource type each becomes. */
export const UPLOAD_TYPES = {
  "application/pdf": { ext: "pdf", resource: "PDF" },
  "image/png": { ext: "png", resource: "IMAGE" },
  "image/jpeg": { ext: "jpg", resource: "IMAGE" },
  "image/webp": { ext: "webp", resource: "IMAGE" },
} as const;
export type UploadType = keyof typeof UPLOAD_TYPES;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function isUploadType(t: string): t is UploadType {
  return Object.hasOwn(UPLOAD_TYPES, t);
}

/** A filename safe for object keys and Content-Disposition. */
export function safeFileName(name: string, type: UploadType): string {
  const base = name
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return `${base || "file"}.${UPLOAD_TYPES[type].ext}`;
}

/** Object keys for lesson files: lessons/<lessonId>/<random>/<name>. */
export function lessonObjectKey(lessonId: string, fileName: string) {
  return `lessons/${lessonId}/${globalThis.crypto.randomUUID()}/${fileName}`;
}

export function parseLessonObjectKey(key: string): { lessonId: string; fileName: string } | null {
  const m = /^lessons\/([0-9a-f-]{36})\/[0-9a-f-]{36}\/([\w.-]{1,90})$/.exec(key);
  return m ? { lessonId: m[1]!, fileName: m[2]! } : null;
}
