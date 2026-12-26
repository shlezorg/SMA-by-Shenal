import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/auth/permissions";
import { applyZoomMeetingEvent, cancelLiveClass, createLiveClass, joinLiveClass, listCourseClasses, listMyClasses, LiveClassError, rescheduleLiveClass } from "@/modules/live/classes";
import { listUpcomingClasses } from "@/modules/public/catalogue";
import type { Meeting, MeetingInput, MeetingProvider } from "@/modules/live/zoom";
import { makeCourseWithLesson, makeUser, resetDb, testDb } from "./helpers";

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

/** Stand-in for Zoom: records calls, creates nothing real. */
class FakeZoom implements MeetingProvider {
  calls: string[] = [];
  fail = false;
  async create(i: MeetingInput): Promise<Meeting> {
    if (this.fail) throw new Error("Zoom said: nope");
    this.calls.push(`create ${i.topic}`);
    return { id: "555000111", joinUrl: "https://zoom.example/j/555000111", passcode: "pw1" };
  }
  async update(id: string) { this.calls.push(`update ${id}`); }
  async remove(id: string) { this.calls.push(`remove ${id}`); }
}

const NOW = new Date("2027-03-01T04:00:00Z"); // 09:30 Sri Lanka time
const form = (over: Record<string, string | number> = {}) => ({
  title: "Algebra revision", description: "", date: "2027-03-01", time: "18:00", durationMin: 60, provider: "ZOOM" as const, joinUrl: "", passcode: "", ...over,
});

async function setup() {
  const c = await makeCourseWithLesson(db);
  const teacher = await makeUser(db, ["TEACHER"]);
  await db.courseTeacher.create({ data: { courseId: c.course.id, teacherId: teacher.id } });
  const student = await makeUser(db, ["STUDENT"]);
  await db.enrolment.create({ data: { studentId: student.id, courseId: c.course.id, status: "ACTIVE", source: "MANUAL", startsAt: new Date("2027-01-01T00:00:00Z") } });
  return { ...c, teacher, student };
}

describe("live classes", () => {
  it("creates a Zoom meeting, stores the link, and notifies enrolled students", async () => {
    const { course, teacher, student } = await setup();
    const zoom = new FakeZoom();
    const { id } = await createLiveClass(db, teacher, course.id, form(), zoom, NOW);
    const row = await db.liveClass.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ provider: "ZOOM", providerMeetingId: "555000111", joinUrl: "https://zoom.example/j/555000111", passcode: "pw1", status: "SCHEDULED", teacherId: teacher.id });
    expect(row.startsAt.toISOString()).toBe("2027-03-01T12:30:00.000Z"); // 18:00 in Sri Lanka
    expect(row.endsAt.toISOString()).toBe("2027-03-01T13:30:00.000Z");
    expect(zoom.calls).toEqual([`create ${(await db.course.findUniqueOrThrow({ where: { id: course.id } })).title}: Algebra revision`]);
    expect(await db.notification.count({ where: { userId: student.id, type: "LIVE_CLASS" } })).toBe(1);
  });

  it("a Zoom failure creates no class", async () => {
    const { course, teacher } = await setup();
    const zoom = new FakeZoom();
    zoom.fail = true;
    await expect(createLiveClass(db, teacher, course.id, form(), zoom, NOW)).rejects.toThrow(/nope/);
    expect(await db.liveClass.count()).toBe(0);
  });

  it("without Zoom connected a pasted https link works and Zoom is refused", async () => {
    const { course, teacher } = await setup();
    await expect(createLiveClass(db, teacher, course.id, form(), null, NOW)).rejects.toThrow(/isn't connected/);
    await expect(createLiveClass(db, teacher, course.id, form({ provider: "MANUAL_LINK", joinUrl: "http://insecure" }), null, NOW)).rejects.toThrow(/https/);
    await createLiveClass(db, teacher, course.id, form({ provider: "MANUAL_LINK", joinUrl: "https://meet.example/abc" }), null, NOW);
    expect((await db.liveClass.findFirstOrThrow()).provider).toBe("MANUAL_LINK");
  });

  it("rejects past times, bad lengths and overlapping classes of the same teacher", async () => {
    const { course, teacher } = await setup();
    const link = { provider: "MANUAL_LINK" as const, joinUrl: "https://meet.example/a" };
    await expect(createLiveClass(db, teacher, course.id, form({ ...link, time: "08:00" }), null, NOW)).rejects.toThrow(/future/);
    await expect(createLiveClass(db, teacher, course.id, form({ ...link, durationMin: 5 }), null, NOW)).rejects.toThrow(/15 minutes/);
    await createLiveClass(db, teacher, course.id, form(link), null, NOW);
    await expect(createLiveClass(db, teacher, course.id, form({ ...link, time: "18:30", title: "Clash" }), null, NOW)).rejects.toBeInstanceOf(LiveClassError);
  });

  it("only staff of the course may schedule; students and other teachers cannot", async () => {
    const { course, student } = await setup();
    const stranger = await makeUser(db, ["TEACHER"]);
    const link = { provider: "MANUAL_LINK" as const, joinUrl: "https://meet.example/a" };
    await expect(createLiveClass(db, student, course.id, form(link), null, NOW)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createLiveClass(db, stranger, course.id, form(link), null, NOW)).rejects.toBeInstanceOf(ForbiddenError);
    const admin = await makeUser(db, ["ACADEMY_ADMIN"]);
    await createLiveClass(db, admin, course.id, form(link), null, NOW);
    expect(await listCourseClasses(db, admin, course.id)).toHaveLength(1);
    await expect(listCourseClasses(db, stranger, course.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("releases the join link only to enrolled students from 15 minutes before; records attendance once", async () => {
    const { course, teacher, student } = await setup();
    const { id } = await createLiveClass(db, teacher, course.id, form(), new FakeZoom(), NOW);
    const start = new Date("2027-03-01T12:30:00Z");
    const outsider = await makeUser(db, ["STUDENT"]);

    await expect(joinLiveClass(db, student, id, new Date(start.getTime() - 16 * 60_000))).rejects.toThrow(/15 minutes/);
    await expect(joinLiveClass(db, outsider, id, new Date(start.getTime() - 5 * 60_000))).rejects.toBeInstanceOf(LiveClassError);
    const joined = await joinLiveClass(db, student, id, new Date(start.getTime() - 5 * 60_000));
    expect(joined).toEqual({ joinUrl: "https://zoom.example/j/555000111", passcode: "pw1" });
    await joinLiveClass(db, student, id, new Date(start.getTime() + 20 * 60_000)); // rejoin later
    const att = await db.attendance.findMany();
    expect(att).toHaveLength(1);
    expect(att[0]).toMatchObject({ status: "PRESENT", source: "JOIN_CLICK" });
    await expect(joinLiveClass(db, student, id, new Date(start.getTime() + 2 * 3600_000))).rejects.toBeInstanceOf(LiveClassError);
  });

  it("a late first join is marked LATE; staff joining record no attendance", async () => {
    const { course, teacher, student } = await setup();
    const { id } = await createLiveClass(db, teacher, course.id, form(), new FakeZoom(), NOW);
    const start = new Date("2027-03-01T12:30:00Z");
    await joinLiveClass(db, teacher, id, start);
    expect(await db.attendance.count()).toBe(0);
    await joinLiveClass(db, student, id, new Date(start.getTime() + 25 * 60_000));
    expect((await db.attendance.findFirstOrThrow()).status).toBe("LATE");
  });

  it("a student's list shows only their courses' upcoming classes and never the join link", async () => {
    const { course, teacher, student } = await setup();
    const other = await makeCourseWithLesson(db);
    const t2 = await makeUser(db, ["TEACHER"]);
    await db.courseTeacher.create({ data: { courseId: other.course.id, teacherId: t2.id } });
    const link = { provider: "MANUAL_LINK" as const, joinUrl: "https://meet.example/a" };
    await createLiveClass(db, teacher, course.id, form(link), null, NOW);
    await createLiveClass(db, t2, other.course.id, form(link), null, NOW);
    const mine = await listMyClasses(db, student, NOW);
    expect(mine).toHaveLength(1);
    expect(JSON.stringify(mine)).not.toMatch(/meet\.example|joinUrl|passcode/);
    expect(mine[0]!.canJoin).toBe(false);
    // The public timetable shows the class but also never the link.
    const pub = await listUpcomingClasses(db, NOW, 14);
    expect(pub).toHaveLength(2);
    expect(JSON.stringify(pub)).not.toMatch(/meet\.example|joinUrl/);
  });

  it("moving a class updates Zoom and tells students; cancelling removes the meeting", async () => {
    const { course, teacher, student } = await setup();
    const zoom = new FakeZoom();
    const { id } = await createLiveClass(db, teacher, course.id, form(), zoom, NOW);
    await rescheduleLiveClass(db, teacher, id, { date: "2027-03-02", time: "19:00", durationMin: 90 }, zoom, NOW);
    const row = await db.liveClass.findUniqueOrThrow({ where: { id } });
    expect(row.startsAt.toISOString()).toBe("2027-03-02T13:30:00.000Z");
    expect(zoom.calls).toContain("update 555000111");
    const res = await cancelLiveClass(db, teacher, id, zoom, NOW);
    expect(res.zoomWarning).toBeNull();
    expect(zoom.calls).toContain("remove 555000111");
    expect((await db.liveClass.findUniqueOrThrow({ where: { id } })).status).toBe("CANCELLED");
    expect(await db.notification.count({ where: { userId: student.id, type: "LIVE_CLASS" } })).toBe(3);
    await expect(joinLiveClass(db, student, id, new Date("2027-03-02T13:30:00Z"))).rejects.toBeInstanceOf(LiveClassError);
    await expect(cancelLiveClass(db, teacher, id, zoom, NOW)).rejects.toThrow(/not started/);
  });

  it("applies Zoom's started and ended events to the matching class only", async () => {
    const { course, teacher } = await setup();
    const { id } = await createLiveClass(db, teacher, course.id, form(), new FakeZoom(), NOW);
    expect((await applyZoomMeetingEvent(db, "meeting.started", "999")).changed).toBe(0);
    expect((await applyZoomMeetingEvent(db, "meeting.started", "555000111")).changed).toBe(1);
    expect((await db.liveClass.findUniqueOrThrow({ where: { id } })).status).toBe("LIVE");
    expect((await applyZoomMeetingEvent(db, "meeting.ended", "555000111")).changed).toBe(1);
    expect((await db.liveClass.findUniqueOrThrow({ where: { id } })).status).toBe("COMPLETED");
    expect((await applyZoomMeetingEvent(db, "meeting.started", "555000111")).changed).toBe(0);
  });
});
