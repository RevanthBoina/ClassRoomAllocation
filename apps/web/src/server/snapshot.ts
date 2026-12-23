import { createHash } from "crypto";
import { eq, and } from "drizzle-orm";
import { db } from "./db";
import {
  terms,
  periods,
  rooms,
  floors,
  courseOfferings,
  courses,
  facultyAssignments,
  enrollments,
  meetingRequirements,
  studentGroups,
  reservations,
  travelTimes,
  rules,
  faculty,
  facultyUnavailability,
} from "./schema";
import { parseJson, parseMinutes } from "@/lib/time";

export async function buildSnapshot(universityId: string, termId: string) {
  const term = db.select().from(terms).where(and(eq(terms.id, termId), eq(terms.universityId, universityId))).get();
  if (!term) throw new Error("Term not found.");
  const termPeriods = db
    .select()
    .from(periods)
    .where(eq(periods.termId, term.id))
    .all()
    .sort((a, b) => a.index - b.index);
  const roomRows = db.select().from(rooms).where(eq(rooms.universityId, universityId)).all();
  const roomsHydrated = roomRows.map((r) => {
    const floor = db.select().from(floors).where(eq(floors.id, r.floorId)).get()!;
    return { ...r, floor };
  });
  const offeringRows = db
    .select()
    .from(courseOfferings)
    .where(and(eq(courseOfferings.universityId, universityId), eq(courseOfferings.termId, termId)))
    .all();
  const courseRows = db.select().from(courses).where(eq(courses.universityId, universityId)).all();
  const facultyRows = db.select().from(faculty).where(eq(faculty.universityId, universityId)).all();
  const offerings = offeringRows.map((o) => ({
    ...o,
    course: courseRows.find((c) => c.id === o.courseId)!,
    assignments: db.select().from(facultyAssignments).where(eq(facultyAssignments.offeringId, o.id)).all(),
    enrollments: db.select().from(enrollments).where(eq(enrollments.offeringId, o.id)).all(),
    requirements: db.select().from(meetingRequirements).where(eq(meetingRequirements.offeringId, o.id)).all(),
  }));
  const reservationRows = db
    .select()
    .from(reservations)
    .where(and(eq(reservations.universityId, universityId), eq(reservations.termId, termId), eq(reservations.isActive, true)))
    .all();
  const travel = db
    .select()
    .from(travelTimes)
    .where(and(eq(travelTimes.universityId, universityId), eq(travelTimes.confidence, "confirmed")))
    .all();
  const ruleRows = db
    .select()
    .from(rules)
    .where(and(eq(rules.universityId, universityId), eq(rules.status, "active")))
    .all();

  const days = parseJson<string[]>(term.workingDays, []);
  const sessions = [];
  const groupsPayload: { id: string; size: number }[] = [];
  const seenGroups = new Set<string>();

  for (const off of offerings) {
    const facultyIds = off.assignments
      .filter((a) => a.confirmed && a.kind !== "unresolved" && a.kind !== "alternative")
      .map((a) => a.facultyId);
    for (const req of off.requirements) {
      const groupIds = req.groupId ? [req.groupId] : off.enrollments.map((e) => e.groupId);
      const size = off.enrollments.reduce((n, e) => n + e.size, 0);
      const features = parseJson<string[]>(req.requiredFeatures, []);
      const eligible = roomsHydrated.filter((r) => {
        if (r.capacity == null || !r.capacityVerified) return false;
        if (r.capacity < size) return false;
        const roomFeatures = parseJson<string[]>(r.features, []);
        if (features.includes("lab")) {
          if (r.roomType !== "lab" && !roomFeatures.includes("lab")) return false;
        }
        return true;
      });
      sessions.push({
        id: req.id,
        duration_periods: req.durationHours,
        delivery: req.delivery,
        group_ids: groupIds,
        faculty_ids: facultyIds,
        eligible_room_ids: eligible.map((r) => r.id),
        group_size: size,
        offering_id: off.id,
        course_code: off.course.code,
        locked: null as null | { day: string; period_index: number; room_id: string },
      });
      for (const e of off.enrollments) {
        if (!seenGroups.has(e.groupId)) {
          seenGroups.add(e.groupId);
          groupsPayload.push({ id: e.groupId, size: e.size });
        }
      }
    }
  }

  const reservationPayload = [];
  for (const resv of reservationRows) {
    const start = parseMinutes(resv.startTime);
    for (const p of termPeriods) {
      const ps = parseMinutes(p.startTime);
      const pe = parseMinutes(p.endTime);
      if (ps < parseMinutes(resv.endTime) && pe > start && !p.isBreak) {
        if (resv.roomId) {
          reservationPayload.push({
            resource_type: "room",
            resource_id: resv.roomId,
            day: resv.day,
            period_index: p.index,
          });
        }
        if (resv.facultyId) {
          reservationPayload.push({
            resource_type: "faculty",
            resource_id: resv.facultyId,
            day: resv.day,
            period_index: p.index,
          });
        }
      }
    }
  }

  const payload = {
    model_version: "1",
    calendar: {
      days,
      timezone: term.timezone,
      periods: termPeriods.map((p) => ({
        index: p.index,
        start: p.startTime,
        end: p.endTime,
        is_break: p.isBreak,
      })),
    },
    sessions,
    rooms: roomsHydrated.map((r) => ({
      id: r.id,
      capacity: r.capacityVerified ? r.capacity : null,
      features: parseJson<string[]>(r.features, []),
      building_id: r.floor.buildingId,
      floor_id: r.floorId,
      room_type: r.roomType,
    })),
    faculty: facultyRows.map((f) => ({
      id: f.id,
      unavailable: db
        .select()
        .from(facultyUnavailability)
        .where(and(eq(facultyUnavailability.facultyId, f.id), eq(facultyUnavailability.termId, termId)))
        .all(),
    })),
    groups: groupsPayload,
    reservations: reservationPayload,
    travel: travel.map((t) => ({
      from_building_id: t.fromBuildingId,
      to_building_id: t.toBuildingId,
      minutes: t.minutes,
    })),
    objectives: {
      minimize_travel: ruleRows.some((r) => r.operator === "minimize_travel"),
      same_room_continuous: ruleRows.some((r) => r.operator === "same_room_preference"),
      compactness: ruleRows.some((r) => r.operator === "compactness"),
    },
    rules: ruleRows.map((r) => ({
      id: r.id,
      operator: r.operator,
      classification: r.classification,
      priority: r.priority,
    })),
  };

  const json = JSON.stringify(payload);
  const payloadHash = createHash("sha256").update(json).digest("hex");
  return { payload, json, payloadHash, term: { ...term, periods: termPeriods } };
}
