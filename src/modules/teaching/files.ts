import type { PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { canManageCourse, canViewLesson } from "@/lib/auth/scope";
import { ContentError, courseOfLesson, titleSchema } from "./content";
import { isUploadType, lessonObjectKey, MAX_UPLOAD_BYTES, parseLessonObjectKey, safeFileName, UPLOAD_TYPES } from "./file-rules";

type Db = PrismaClient;

/** Storage operations, injected so tests can run without R2. */
export interface FileStorage {
  presignUpload(key: string, contentType: keyof typeof UPLOAD_TYPES): Promise<string>;
  headObject(key: string): Promise<{ size: number; contentType: string | undefined } | null>;
  deleteObject(key: string): Promise<void>;
}

async function assertLessonStaff(db: Db, viewer: Viewer | null, lessonId: string) {
  requirePermission(viewer, "content.manage");
  if (!(await canManageCourse(db, viewer, await courseOfLesson(db, lessonId)))) throw new ForbiddenError("You do not teach this course.");
  return viewer;
}

/**
 * Step 1 of an upload: checks type, size and permission, then returns a
 * short-lived signed URL the browser PUTs the file to.
 */
export async function prepareLessonUpload(
  db: Db,
  viewer: Viewer | null,
  storage: FileStorage,
  lessonId: string,
  file: { name: string; type: string; size: number },
) {
  await assertLessonStaff(db, viewer, lessonId);
  if (!isUploadType(file.type)) throw new ContentError("Upload a PDF, PNG, JPG or WebP file.");
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new ContentError(`Files must be smaller than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
  }
  const key = lessonObjectKey(lessonId, safeFileName(file.name, file.type));
  return { key, uploadUrl: await storage.presignUpload(key, file.type) };
}

/**
 * Step 2: after the browser's upload, checks the stored object really exists
 * with an allowed type and size, then records it as a lesson resource.
 * Anything that fails the check is deleted from storage.
 */
export async function confirmLessonUpload(
  db: Db,
  viewer: Viewer | null,
  storage: FileStorage,
  lessonId: string,
  input: { key: string; originalName: string; title?: string },
) {
  const v = await assertLessonStaff(db, viewer, lessonId);
  const parsedKey = parseLessonObjectKey(input.key);
  if (!parsedKey || parsedKey.lessonId !== lessonId) throw new ContentError("That upload does not belong to this lesson.");
  if (await db.fileObject.findUnique({ where: { storageKey: input.key }, select: { id: true } })) {
    throw new ContentError("This file has already been added.");
  }
  const head = await storage.headObject(input.key);
  if (!head) throw new ContentError("The upload did not finish. Please try again.");
  const type = head.contentType?.split(";")[0]?.trim() ?? "";
  if (!isUploadType(type) || head.size <= 0 || head.size > MAX_UPLOAD_BYTES) {
    await storage.deleteObject(input.key);
    throw new ContentError("That file type or size is not allowed.");
  }
  const title = input.title?.trim() ? titleSchema.parse(input.title) : input.originalName.slice(0, 160) || parsedKey.fileName;
  const sortOrder = (await db.lessonResource.aggregate({ where: { lessonId }, _max: { sortOrder: true } }))._max.sortOrder ?? -1;

  return db.$transaction(async (tx) => {
    const file = await tx.fileObject.create({
      data: {
        storageKey: input.key,
        originalName: input.originalName.slice(0, 200) || parsedKey.fileName,
        mimeType: type,
        sizeBytes: head.size,
        visibility: "PRIVATE",
        uploadedById: v.id,
      },
      select: { id: true },
    });
    return tx.lessonResource.create({
      data: { lessonId, type: UPLOAD_TYPES[type].resource, title, fileId: file.id, sortOrder: sortOrder + 1 },
      select: { id: true, fileId: true },
    });
  });
}

/**
 * Resolves a file download: the viewer must be allowed to view the lesson the
 * file belongs to. Returns what the route needs to sign a short-lived URL.
 */
export async function authorizeFileDownload(db: Db, viewer: Viewer | null, fileId: string) {
  const resource = await db.lessonResource.findFirst({
    where: { fileId },
    select: { lessonId: true, file: { select: { storageKey: true, originalName: true, mimeType: true } } },
  });
  if (!resource?.file) return null;
  if (!(await canViewLesson(db, viewer, resource.lessonId))) return null;
  if (viewer) {
    await db.activityEvent.create({ data: { userId: viewer.id, type: "RESOURCE_DOWNLOADED", refType: "file", refId: fileId } });
  }
  return { key: resource.file.storageKey, name: resource.file.originalName, mimeType: resource.file.mimeType, lessonId: resource.lessonId };
}
