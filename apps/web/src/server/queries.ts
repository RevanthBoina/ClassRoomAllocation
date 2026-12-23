import { eq, and, desc, inArray } from "drizzle-orm";
import { db } from "./db";
import {
  solveJobs,
  scheduleVersions,
  scheduledMeetings,
  terms,
  periods,
  academicYears,
  meetingRequirements,
  courseOfferings,
  courses,
  studentGroups,
  faculty,
  rooms,
  floors,
  buildings,
  aiReviews,
} from "./schema";

export function listJobs(universityId: string, termId: string) {
  return db
    .select()
    .from(solveJobs)
    .where(and(eq(solveJobs.universityId, universityId), eq(solveJobs.termId, termId)))
    .orderBy(desc(solveJobs.createdAt))
    .all()
    .slice(0, 8)
    .map((j) => ({
      ...j,
      versions: db.select().from(scheduleVersions).where(eq(scheduleVersions.jobId, j.id)).all(),
    }));
}

export function listVersions(universityId: string, termId: string) {
  return db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.universityId, universityId), eq(scheduleVersions.termId, termId)))
    .orderBy(desc(scheduleVersions.createdAt))
    .all()
    .map((v) => ({
      ...v,
      job: v.jobId ? db.select().from(solveJobs).where(eq(solveJobs.id, v.jobId)).get() ?? null : null,
      meetings: db.select().from(scheduledMeetings).where(eq(scheduledMeetings.versionId, v.id)).all(),
    }));
}

export function getVersion(universityId: string, versionId: string) {
  const version = db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.id, versionId), eq(scheduleVersions.universityId, universityId)))
    .get();
  if (!version) return null;
  return {
    ...version,
    job: version.jobId ? db.select().from(solveJobs).where(eq(solveJobs.id, version.jobId)).get() ?? null : null,
    meetings: db.select().from(scheduledMeetings).where(eq(scheduledMeetings.versionId, version.id)).all(),
    aiReviews: db
      .select()
      .from(aiReviews)
      .where(eq(aiReviews.versionId, version.id))
      .orderBy(desc(aiReviews.createdAt))
      .all()
      .slice(0, 3),
  };
}

export function getTerm(universityId: string, termId: string) {
  const term = db.select().from(terms).where(and(eq(terms.id, termId), eq(terms.universityId, universityId))).get();
  if (!term) return null;
  const year = db.select().from(academicYears).where(eq(academicYears.id, term.academicYearId)).get();
  return {
    ...term,
    academicYear: year!,
    periods: db
      .select()
      .from(periods)
      .where(eq(periods.termId, term.id))
      .all()
      .sort((a, b) => a.index - b.index),
  };
}

export function loadMeetingContext(meetings: { requirementId: string; facultyId: string | null; roomId: string | null }[]) {
  const reqIds = [...new Set(meetings.map((m) => m.requirementId))];
  const facultyIds = [...new Set(meetings.map((m) => m.facultyId).filter(Boolean))] as string[];
  const roomIds = [...new Set(meetings.map((m) => m.roomId).filter(Boolean))] as string[];
  const requirements = reqIds.length
    ? db.select().from(meetingRequirements).where(inArray(meetingRequirements.id, reqIds)).all()
    : [];
  const offeringIds = [...new Set(requirements.map((r) => r.offeringId))];
  const offerings = offeringIds.length
    ? db.select().from(courseOfferings).where(inArray(courseOfferings.id, offeringIds)).all()
    : [];
  const courseIds = [...new Set(offerings.map((o) => o.courseId))];
  const courseRows = courseIds.length ? db.select().from(courses).where(inArray(courses.id, courseIds)).all() : [];
  const groupIds = [...new Set(requirements.map((r) => r.groupId).filter(Boolean))] as string[];
  const groupRows = groupIds.length
    ? db.select().from(studentGroups).where(inArray(studentGroups.id, groupIds)).all()
    : [];
  const facultyRows = facultyIds.length ? db.select().from(faculty).where(inArray(faculty.id, facultyIds)).all() : [];
  const roomRows = roomIds.length ? db.select().from(rooms).where(inArray(rooms.id, roomIds)).all() : [];
  const floorRows = roomRows.map((r) => db.select().from(floors).where(eq(floors.id, r.floorId)).get()!);
  const buildingRows = floorRows.map((f) => db.select().from(buildings).where(eq(buildings.id, f.buildingId)).get()!);

  const reqById = new Map(
    requirements.map((r) => {
      const offering = offerings.find((o) => o.id === r.offeringId)!;
      const course = courseRows.find((c) => c.id === offering.courseId)!;
      const group = r.groupId ? groupRows.find((g) => g.id === r.groupId) ?? null : null;
      return [r.id, { ...r, offering: { ...offering, course }, group }];
    }),
  );
  const facBy = new Map(facultyRows.map((f) => [f.id, f]));
  const roomBy = new Map(
    roomRows.map((r) => {
      const floor = floorRows.find((f) => f.id === r.floorId)!;
      const building = buildingRows.find((b) => b.id === floor.buildingId)!;
      return [r.id, { ...r, floor: { ...floor, building } }];
    }),
  );
  return { reqById, facBy, roomBy };
}

export function publishedVersion(universityId: string, termId: string) {
  return db
    .select()
    .from(scheduleVersions)
    .where(
      and(
        eq(scheduleVersions.universityId, universityId),
        eq(scheduleVersions.termId, termId),
        eq(scheduleVersions.status, "published"),
      ),
    )
    .get();
}
