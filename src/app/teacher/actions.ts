"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { deleteObject, r2Storage, isStorageConfigured } from "@/lib/storage";
import * as content from "@/modules/teaching/content";
import { confirmLessonUpload, prepareLessonUpload } from "@/modules/teaching/files";

// Form values are only IDs and text. Every module function re-checks the
// signed-in user's permission for the course that owns the record.

const uuid = z.string().uuid();
const dir = z.enum(["up", "down"]);

function str(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}
function id(form: FormData, key = "id") {
  return uuid.parse(form.get(key));
}
/** Where to return after a form: only portal paths are accepted. */
function backTo(form: FormData) {
  const b = str(form, "back");
  return /^\/teacher\/[\w/-]*$/.test(b) ? b : "/teacher";
}
function messageOf(e: unknown): string | null {
  if (e instanceof content.ContentError) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Please check the form.";
  return null;
}

/**
 * Runs a content change, then goes back to the page (or to `next(result)`),
 * with ?error= when the change was refused for a reason the user can fix.
 */
async function run<T>(
  form: FormData,
  fn: (viewer: Awaited<ReturnType<typeof getCurrentUser>>) => Promise<T>,
  next?: (result: T) => string,
) {
  const back = backTo(form);
  let to: string;
  try {
    const result = await fn(await getCurrentUser());
    to = next ? next(result) : back;
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    to = `${back}?error=${encodeURIComponent(error.slice(0, 200))}`;
  }
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  redirect(to);
}

export async function createSubjectAction(form: FormData) {
  await run(form, (v) => content.createSubject(db, v, id(form, "courseId"), str(form, "title")));
}
export async function renameSubjectAction(form: FormData) {
  await run(form, (v) => content.renameSubject(db, v, id(form), str(form, "title")));
}
export async function deleteSubjectAction(form: FormData) {
  await run(form, (v) => content.deleteSubject(db, v, id(form)));
}
export async function moveSubjectAction(form: FormData) {
  await run(form, (v) => content.moveSubject(db, v, id(form), dir.parse(form.get("direction"))));
}

export async function createTopicAction(form: FormData) {
  await run(form, (v) => content.createTopic(db, v, id(form, "subjectId"), str(form, "title")));
}
export async function renameTopicAction(form: FormData) {
  await run(form, (v) => content.renameTopic(db, v, id(form), str(form, "title")));
}
export async function deleteTopicAction(form: FormData) {
  await run(form, (v) => content.deleteTopic(db, v, id(form)));
}
export async function moveTopicAction(form: FormData) {
  await run(form, (v) => content.moveTopic(db, v, id(form), dir.parse(form.get("direction"))));
}

export async function createLessonAction(form: FormData) {
  await run(
    form,
    (v) => content.createLesson(db, v, id(form, "topicId"), str(form, "title")),
    (lesson) => `/teacher/lessons/${lesson.id}`,
  );
}

export async function moveLessonAction(form: FormData) {
  await run(form, (v) => content.moveLesson(db, v, id(form), dir.parse(form.get("direction"))));
}
export async function setLessonStatusAction(form: FormData) {
  const status = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).parse(form.get("status"));
  await run(form, (v) => content.setLessonStatus(db, v, id(form), status));
}
export async function deleteLessonAction(form: FormData) {
  const courseId = id(form, "courseId");
  await run(
    form,
    async (v) => {
      const { orphanedKeys } = await content.deleteLesson(db, v, id(form));
      if (isStorageConfigured()) await Promise.allSettled(orphanedKeys.map((k) => deleteObject(k)));
    },
    () => `/teacher/courses/${courseId}`,
  );
}

export interface LessonFormState {
  saved: boolean;
  error: string | null;
}

/** Used with useActionState by the lesson editor, so the text is never lost on an error. */
export async function updateLessonAction(_prev: LessonFormState, form: FormData): Promise<LessonFormState> {
  try {
    await content.updateLesson(db, await getCurrentUser(), id(form), {
      title: str(form, "title"),
      description: str(form, "description"),
      isPreview: form.get("isPreview") === "on",
      durationMin: str(form, "durationMin"),
    });
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    return { saved: false, error };
  }
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  return { saved: true, error: null };
}

export async function addVideoAction(form: FormData) {
  await run(form, (v) => content.addVideoResource(db, v, id(form, "lessonId"), { url: str(form, "url"), title: str(form, "title") }));
}
export async function addLinkAction(form: FormData) {
  await run(form, (v) => content.addLinkResource(db, v, id(form, "lessonId"), { url: str(form, "url"), title: str(form, "title") }));
}
export async function deleteResourceAction(form: FormData) {
  await run(form, async (v) => {
    const { orphanedKey } = await content.deleteResource(db, v, id(form));
    if (orphanedKey && isStorageConfigured()) await deleteObject(orphanedKey).catch(() => undefined);
  });
}
export async function moveResourceAction(form: FormData) {
  await run(form, (v) => content.moveResource(db, v, id(form), dir.parse(form.get("direction"))));
}

// ---------------------------------------------------------------------------
// Uploads (called from the client upload component)
// ---------------------------------------------------------------------------

export type UploadStep = { ok: true; key: string; uploadUrl: string } | { ok: false; error: string };

export async function prepareUploadAction(lessonId: string, file: { name: string; type: string; size: number }): Promise<UploadStep> {
  if (!isStorageConfigured()) return { ok: false, error: "File storage is not set up yet." };
  try {
    const r = await prepareLessonUpload(db, await getCurrentUser(), r2Storage, uuid.parse(lessonId), file);
    return { ok: true, ...r };
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    return { ok: false, error };
  }
}

export async function confirmUploadAction(lessonId: string, input: { key: string; originalName: string }): Promise<{ ok: boolean; error?: string }> {
  try {
    await confirmLessonUpload(db, await getCurrentUser(), r2Storage, uuid.parse(lessonId), input);
  } catch (e) {
    const error = messageOf(e);
    if (!error) throw e;
    return { ok: false, error };
  }
  revalidatePath("/teacher", "layout");
  revalidatePath("/student", "layout");
  return { ok: true };
}
