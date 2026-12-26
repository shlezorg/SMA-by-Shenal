"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { EnrolmentError, requestEnrolment } from "@/modules/learning/enrolment";
import { setBookmark, setLessonCompleted } from "@/modules/learning/lessons";
import { markNotificationsRead } from "@/modules/notifications";
import { payhereSetup } from "@/modules/billing/config";
import { PaymentError, startPayment } from "@/modules/billing/payments";
import { joinLiveClass, LiveClassError } from "@/modules/live/classes";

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

export async function startPaymentAction(form: FormData) {
  const courseId = uuid.safeParse(form.get("courseId"));
  const planId = uuid.safeParse(form.get("planId"));
  const slug = z.string().regex(/^[a-z0-9-]+$/).safeParse(form.get("slug"));
  if (!courseId.success || !planId.success || !slug.success) return;
  if (!payhereSetup()) redirect(`/student/courses/${slug.data}?unavailable=1`);
  let orderId: string;
  try {
    orderId = (await startPayment(db, await getCurrentUser(), courseId.data, planId.data)).orderId;
  } catch (e) {
    if (!(e instanceof PaymentError)) throw e;
    redirect(`/student/courses/${slug.data}?payError=${encodeURIComponent(e.message.slice(0, 200))}`);
  }
  redirect(`/student/payments/${orderId}?pay=1`);
}

export async function joinLiveClassAction(form: FormData) {
  const id = uuid.safeParse(form.get("liveClassId"));
  if (!id.success) return;
  let url: string;
  try {
    url = (await joinLiveClass(db, await getCurrentUser(), id.data)).joinUrl;
  } catch (e) {
    if (!(e instanceof LiveClassError)) throw e;
    redirect(`/student/live?error=${encodeURIComponent(e.message.slice(0, 200))}`);
  }
  redirect(url);
}
