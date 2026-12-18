"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { EnrolmentError, requestEnrolment } from "@/modules/learning/enrolment";
import { setBookmark, setLessonCompleted } from "@/modules/learning/lessons";
import { markNotificationsRead } from "@/modules/notifications";

// Every action re-reads the signed-in user and the module functions check
// permissions and lesson access on the server; form values are only IDs.

const uuid = z.string().uuid();

export async function joinCourseAction(form: FormData) {
  const courseId = uuid.safeParse(form.get("courseId"));
  const slug = z.string().regex(/^[a-z0-9-]+$/).safeParse(form.get("slug"));
  if (!courseId.success || !slug.success) return;
  const viewer = await getCurrentUser();
  let outcome: string;
  try {
    const res = await requestEnrolment(db, viewer, courseId.data);
    outcome = res.status === "ACTIVE" ? "joined" : "requested";
  } catch (e) {
    if (!(e instanceof EnrolmentError)) throw e;
    outcome = "unavailable";
  }
  revalidatePath("/student", "layout");
  redirect(`/student/courses/${slug.data}?${outcome}=1`);
}

export async function setLessonCompletedAction(form: FormData) {
  const lessonId = uuid.safeParse(form.get("lessonId"));
  if (!lessonId.success) return;
  const completed = form.get("completed") === "1";
  await setLessonCompleted(db, await getCurrentUser(), lessonId.data, completed);
  revalidatePath("/student", "layout");
  const next = form.get("next");
  if (completed && typeof next === "string" && uuid.safeParse(next).success) redirect(`/student/lessons/${next}`);
}

export async function setBookmarkAction(form: FormData) {
  const lessonId = uuid.safeParse(form.get("lessonId"));
  if (!lessonId.success) return;
  await setBookmark(db, await getCurrentUser(), lessonId.data, form.get("on") === "1");
  revalidatePath("/student", "layout");
}

export async function markNotificationsReadAction(form: FormData) {
  const id = form.get("id");
  const ids = typeof id === "string" && uuid.safeParse(id).success ? [id] : ("all" as const);
  await markNotificationsRead(db, await getCurrentUser(), ids);
  revalidatePath("/student", "layout");
}
