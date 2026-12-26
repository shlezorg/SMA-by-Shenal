import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { ForbiddenError, hasPermission, requirePermission, type Viewer } from "@/lib/auth/permissions";
import { activeEnrolmentWhere, canJoinLiveClass, canManageCourse } from "@/lib/auth/scope";
import type { MeetingProvider } from "./zoom";

type Db = PrismaClient;

export class LiveClassError extends Error {
  readonly status = 400;
}

export const JOIN_WINDOW_MINUTES = 15;
const COLOMBO = "+05:30"; // Sri Lanka has no daylight saving time

const input = z.object({
  title: z.string().trim().min(2, "Give the class a title.").max(150),
  description: z.string().trim().max(1000).transform((s) => (s === "" ? null : s)),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the class date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose the start time."),
  durationMin: z.coerce.number().int().min(15, "A class is at least 15 minutes.").max(240, "A class is at most 4 hours."),
  provider: z.enum(["ZOOM", "MANUAL_LINK"]),
  joinUrl: z.string().trim().transform((s) => (s === "" ? null : s)),
  passcode: z.string().trim().max(60).transform((s) => (s === "" ? null : s)),
});
export type LiveClassInput = z.input<typeof input>;

/** Date and time typed by staff are Sri Lanka time. */
export function colomboToDate(date: string, time: string): Date {
  const d = new Date(`${date}T${time}:00${COLOMBO}`);
  if (Number.isNaN(d.getTime())) throw new LiveClassError("That date or time isn't valid.");
  return d;
}

function httpsUrl(s: string | null): string {
  try {
    const u = new URL(s ?? "");
    if (u.protocol === "https:") return u.toString();
  } catch {
    /* falls through */
  }
  throw new LiveClassError("Paste the full meeting link, starting with https://");
}

async function requireStaff(db: Db, viewer: Viewer | null, courseId: string): Promise<Viewer> {
  requirePermission(viewer, "liveClasses.manage");
  if (!(await canManageCourse(db, viewer, courseId))) throw new ForbiddenError("You do not teach this course.");
  return viewer;
}

async function notifyEnrolled(db: Db, courseId: string, title: string, body: string, now: Date) {
  const rows = await db.enrolment.findMany({ where: { courseId, status: "ACTIVE", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { studentId: true } });
  if (rows.length === 0) return;
  await db.notification.createMany({ data: rows.map((r) => ({ userId: r.studentId, type: "LIVE_CLASS" as const, title, body, link: "/student/live" })) });
}

const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" });

/** Rejects a class that overlaps another one of the same teacher. */
async function assertNoClash(db: Db, teacherId: string, start: Date, end: Date, ignoreId?: string) {
  const clash = await db.liveClass.findFirst({
    where: { teacherId, status: { in: ["SCHEDULED", "LIVE"] }, startsAt: { lt: end }, endsAt: { gt: start }, ...(ignoreId && { id: { not: ignoreId } }) },
    select: { title: true, startsAt: true },
  });
  if (clash) throw new LiveClassError(`That time overlaps “${clash.title}” (${fmt.format(clash.startsAt)}).`);
}

export async function createLiveClass(db: Db, viewer: Viewer | null, courseId: string, raw: LiveClassInput, zoom: MeetingProvider | null, now = new Date()) {
  const staff = await requireStaff(db, viewer, courseId);
  const d = input.parse(raw);
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } });
  if (!course) throw new LiveClassError("Course not found.");

  const startsAt = colomboToDate(d.date, d.time);
  const endsAt = new Date(startsAt.getTime() + d.durationMin * 60_000);
  if (startsAt <= now) throw new LiveClassError("Choose a start time in the future.");
  if (startsAt.getTime() - now.getTime() > 365 * 86_400_000) throw new LiveClassError("Classes can be scheduled up to a year ahead.");
  await assertNoClash(db, staff.id, startsAt, endsAt);

  let meetingId: string | null = null;
  let joinUrl: string | null;
  let passcode: string | null = d.passcode;
  if (d.provider === "ZOOM") {
    if (!zoom) throw new LiveClassError("Zoom isn't connected yet. Paste a meeting link instead, or ask the administrator to connect Zoom.");
    const m = await zoom.create({ topic: `${course.title}: ${d.title}`, startsAt, durationMin: d.durationMin });
    meetingId = m.id;
    joinUrl = m.joinUrl;
    passcode = m.passcode;
  } else {
    joinUrl = httpsUrl(d.joinUrl);
  }

  let created;
  try {
    created = await db.liveClass.create({
      data: { courseId, teacherId: staff.id, title: d.title, description: d.description, startsAt, endsAt, provider: d.provider, providerMeetingId: meetingId, joinUrl, passcode },
      select: { id: true },
    });
  } catch (e) {
    if (meetingId && zoom) await zoom.remove(meetingId).catch(() => undefined);
    throw e;
  }
  await db.auditLog.create({ data: { actorId: staff.id, action: "liveClass.create", entityType: "liveClass", entityId: created.id, after: { courseId, startsAt: startsAt.toISOString(), provider: d.provider } } });
  await notifyEnrolled(db, courseId, `New live class: ${d.title}`, `${course.title}, ${fmt.format(startsAt)} (Sri Lanka time).`, now);
  return created;
}

async function loadScheduled(db: Db, viewer: Viewer | null, id: string) {
  const c = await db.liveClass.findUnique({ where: { id }, select: { id: true, courseId: true, title: true, status: true, startsAt: true, endsAt: true, provider: true, providerMeetingId: true, teacherId: true, course: { select: { title: true } } } });
  if (!c) throw new LiveClassError("Class not found.");
  const staff = await requireStaff(db, viewer, c.courseId);
  if (c.status !== "SCHEDULED") throw new LiveClassError("Only a class that has not started can be changed.");
  return { ...c, staffId: staff.id };
}

export async function rescheduleLiveClass(db: Db, viewer: Viewer | null, id: string, raw: Pick<LiveClassInput, "date" | "time" | "durationMin">, zoom: MeetingProvider | null, now = new Date()) {
  const c = await loadScheduled(db, viewer, id);
  const d = input.pick({ date: true, time: true, durationMin: true }).parse(raw);
  const startsAt = colomboToDate(d.date, d.time);
  const endsAt = new Date(startsAt.getTime() + d.durationMin * 60_000);
  if (startsAt <= now) throw new LiveClassError("Choose a start time in the future.");
  if (c.teacherId) await assertNoClash(db, c.teacherId, startsAt, endsAt, id);
  if (c.provider === "ZOOM" && c.providerMeetingId) {
    if (!zoom) throw new LiveClassError("Zoom isn't connected, so this class can't be moved from here.");
    await zoom.update(c.providerMeetingId, { topic: `${c.course.title}: ${c.title}`, startsAt, durationMin: d.durationMin });
  }
  await db.liveClass.update({ where: { id }, data: { startsAt, endsAt } });
  await db.auditLog.create({ data: { actorId: c.staffId, action: "liveClass.reschedule", entityType: "liveClass", entityId: id, before: { startsAt: c.startsAt.toISOString() }, after: { startsAt: startsAt.toISOString() } } });
  await notifyEnrolled(db, c.courseId, `Class moved: ${c.title}`, `New time: ${fmt.format(startsAt)} (Sri Lanka time).`, now);
}

export async function cancelLiveClass(db: Db, viewer: Viewer | null, id: string, zoom: MeetingProvider | null, now = new Date()) {
  const c = await loadScheduled(db, viewer, id);
  let zoomWarning: string | null = null;
  if (c.provider === "ZOOM" && c.providerMeetingId) {
    try {
      if (!zoom) throw new Error("Zoom isn't connected");
      await zoom.remove(c.providerMeetingId);
    } catch {
      zoomWarning = "The class is cancelled here, but the Zoom meeting could not be deleted. Delete it in Zoom.";
    }
  }
  await db.liveClass.update({ where: { id }, data: { status: "CANCELLED" } });
  await db.auditLog.create({ data: { actorId: c.staffId, action: "liveClass.cancel", entityType: "liveClass", entityId: id } });
  await notifyEnrolled(db, c.courseId, `Class cancelled: ${c.title}`, `${c.course.title}, ${fmt.format(c.startsAt)}.`, now);
  return { zoomWarning };
}

export async function listCourseClasses(db: Db, viewer: Viewer | null, courseId: string) {
  await requireStaff(db, viewer, courseId);
  return db.liveClass.findMany({
    where: { courseId },
    orderBy: { startsAt: "desc" },
    take: 100,
    select: {
      id: true, title: true, description: true, startsAt: true, endsAt: true, status: true, provider: true, joinUrl: true,
      teacher: { select: { name: true } },
      attendance: { select: { status: true } },
    },
  });
}

/** Upcoming classes of the student's active courses. Join links are never included here. */
export async function listMyClasses(db: Db, viewer: Viewer | null, now = new Date(), days = 30) {
  requirePermission(viewer, "learn.access");
  const rows = await db.liveClass.findMany({
    where: {
      status: { in: ["SCHEDULED", "LIVE"] },
      endsAt: { gt: now },
      startsAt: { lt: new Date(now.getTime() + days * 86_400_000) },
      course: { status: "PUBLISHED", enrolments: { some: activeEnrolmentWhere(viewer.id, now) } },
    },
    orderBy: { startsAt: "asc" },
    take: 100,
    select: { id: true, title: true, description: true, startsAt: true, endsAt: true, status: true, course: { select: { title: true, slug: true } } },
  });
  return rows.map((c) => ({ ...c, canJoin: now.getTime() >= c.startsAt.getTime() - JOIN_WINDOW_MINUTES * 60_000 && now <= c.endsAt }));
}

/**
 * Releases the join link (checked again on the server) and, for a student,
 * records that they clicked join. That is "joined", not "stayed": it does not
 * prove how long they attended.
 */
export async function joinLiveClass(db: Db, viewer: Viewer | null, id: string, now = new Date()) {
  if (!viewer) throw new ForbiddenError();
  if (!(await canJoinLiveClass(db, viewer, id, now, JOIN_WINDOW_MINUTES))) {
    throw new LiveClassError("The join link opens 15 minutes before the class, for students enrolled in the course.");
  }
  const c = await db.liveClass.findUniqueOrThrow({ where: { id }, select: { joinUrl: true, passcode: true, startsAt: true } });
  if (!c.joinUrl) throw new LiveClassError("This class has no join link yet. Please contact your teacher.");
  if (viewer.roles.includes("STUDENT") && hasPermission(viewer, "learn.access")) {
    const late = now.getTime() > c.startsAt.getTime() + 10 * 60_000;
    await db.attendance.upsert({
      where: { liveClassId_studentId: { liveClassId: id, studentId: viewer.id } },
      create: { liveClassId: id, studentId: viewer.id, status: late ? "LATE" : "PRESENT", source: "JOIN_CLICK", joinedAt: now },
      update: {}, // keep the first join time
    });
  }
  return { joinUrl: c.joinUrl, passcode: c.passcode };
}

/** Marks a class LIVE or COMPLETED from Zoom's meeting.started / meeting.ended events. */
export async function applyZoomMeetingEvent(db: Db, event: string, meetingId: string) {
  const status = event === "meeting.started" ? ("LIVE" as const) : event === "meeting.ended" ? ("COMPLETED" as const) : null;
  if (!status) return { changed: 0 };
  const res = await db.liveClass.updateMany({
    where: { provider: "ZOOM", providerMeetingId: meetingId, status: status === "LIVE" ? { in: ["SCHEDULED"] } : { in: ["SCHEDULED", "LIVE"] } },
    data: { status },
  });
  return { changed: res.count };
}
