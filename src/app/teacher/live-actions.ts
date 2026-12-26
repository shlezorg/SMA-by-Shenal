"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { ForbiddenError } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/viewer";
import { db } from "@/lib/db";
import { cancelLiveClass, createLiveClass, LiveClassError, rescheduleLiveClass } from "@/modules/live/classes";
import { getZoom } from "@/modules/live/provider";
import { ZoomApiError } from "@/modules/live/zoom";

const uuid = z.string().uuid();
const str = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

async function run(form: FormData, fn: (viewer: Awaited<ReturnType<typeof getCurrentUser>>, courseId: string) => Promise<string | void>) {
  const courseId = uuid.parse(form.get("courseId"));
  const back = `/teacher/courses/${courseId}/live`;
  let to = `${back}?ok=1`;
  try {
    const warn = await fn(await getCurrentUser(), courseId);
    if (warn) to = `${back}?warn=${encodeURIComponent(warn.slice(0, 250))}`;
  } catch (e) {
    const msg =
      e instanceof LiveClassError || e instanceof ZoomApiError || e instanceof ForbiddenError
        ? e.message
        : e instanceof ZodError
          ? (e.issues[0]?.message ?? "Please check the form.")
          : null;
    if (!msg) throw e;
    to = `${back}?error=${encodeURIComponent(msg.slice(0, 250))}`;
  }
  revalidatePath("/teacher", "layout");
  revalidatePath("/student/live");
  revalidatePath("/timetable");
  redirect(to);
}

export async function createLiveClassAction(form: FormData) {
  await run(form, async (viewer, courseId) => {
    await createLiveClass(
      db,
      viewer,
      courseId,
      {
        title: str(form, "title"),
        description: str(form, "description"),
        date: str(form, "date"),
        time: str(form, "time"),
        durationMin: str(form, "durationMin"),
        provider: str(form, "provider") as "ZOOM" | "MANUAL_LINK",
        joinUrl: str(form, "joinUrl"),
        passcode: str(form, "passcode"),
      },
      getZoom(),
    );
  });
}

export async function rescheduleLiveClassAction(form: FormData) {
  await run(form, async (viewer) => {
    await rescheduleLiveClass(db, viewer, uuid.parse(form.get("id")), { date: str(form, "date"), time: str(form, "time"), durationMin: str(form, "durationMin") }, getZoom());
  });
}

export async function cancelLiveClassAction(form: FormData) {
  await run(form, async (viewer) => {
    const { zoomWarning } = await cancelLiveClass(db, viewer, uuid.parse(form.get("id")), getZoom());
    return zoomWarning ?? undefined;
  });
}
