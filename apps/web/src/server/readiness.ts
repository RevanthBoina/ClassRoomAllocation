import { eq, and } from "drizzle-orm";
import { db } from "./db";
import {
  terms,
  periods,
  academicYears,
  rooms,
  floors,
  buildings,
  faculty,
  courseOfferings,
  courses,
  facultyAssignments,
  enrollments,
  meetingRequirements,
  studentGroups,
  cohorts,
  sections,
  travelTimes,
  reservations,
  rules,
} from "./schema";
import { requireMembership } from "./session";
import { parseJson } from "@/lib/time";

export type Issue = {
  level: "block" | "warn" | "ok";
  code: string;
  title: string;
  detail: string;
  href?: string;
  recordId?: string;
};

export async function assessReadiness(universityId: string, termId: string) {
  await requireMembership(universityId);
  const issues: Issue[] = [];
  const term = db.select().from(terms).where(and(eq(terms.id, termId), eq(terms.universityId, universityId))).get();
  if (!term) {
    const none: Issue[] = [
      {
        level: "block",
        code: "no_term",
        title: "No teaching term selected",
        detail: "Create an academic year and term before generating a timetable.",
        href: `/u/${universityId}/academic`,
      },
    ];
    return { ready: false, issues: none, counts: emptyCounts() };
  }
  const termPeriods = db.select().from(periods).where(eq(periods.termId, term.id)).all();
  const year = db.select().from(academicYears).where(eq(academicYears.id, term.academicYearId)).get();
  const termHydrated = { ...term, periods: termPeriods, academicYear: year! };

  if (!termPeriods.filter((p) => !p.isBreak).length) {
    issues.push({
      level: "block",
      code: "no_periods",
      title: "No teaching periods on this term",
      detail: "Set the working day, period length and lunch window so periods can be built.",
      href: `/u/${universityId}/academic`,
    });
  }
  const days = parseJson<string[]>(term.workingDays, []);
  if (!days.length) {
    issues.push({
      level: "block",
      code: "no_days",
      title: "No working days",
      detail: "Choose the days this term is taught.",
      href: `/u/${universityId}/academic`,
    });
  }

  const roomRows = db.select().from(rooms).where(eq(rooms.universityId, universityId)).all();
  const facultyRows = db.select().from(faculty).where(eq(faculty.universityId, universityId)).all();
  const offeringRows = db
    .select()
    .from(courseOfferings)
    .where(and(eq(courseOfferings.universityId, universityId), eq(courseOfferings.termId, termId)))
    .all();
  const courseRows = db.select().from(courses).where(eq(courses.universityId, universityId)).all();
  const offerings = offeringRows.map((o) => {
    const assigns = db.select().from(facultyAssignments).where(eq(facultyAssignments.offeringId, o.id)).all();
    const enrols = db.select().from(enrollments).where(eq(enrollments.offeringId, o.id)).all();
    return {
      ...o,
      course: courseRows.find((c) => c.id === o.courseId)!,
      assignments: assigns.map((a) => ({ ...a, faculty: facultyRows.find((f) => f.id === a.facultyId)! })),
      enrollments: enrols.map((e) => ({
        ...e,
        group: db.select().from(studentGroups).where(eq(studentGroups.id, e.groupId)).get()!,
      })),
      requirements: db.select().from(meetingRequirements).where(eq(meetingRequirements.offeringId, o.id)).all(),
    };
  });
  const cohortRows = db
    .select()
    .from(cohorts)
    .where(and(eq(cohorts.universityId, universityId), eq(cohorts.termId, termId)))
    .all();
  const groups = cohortRows.flatMap((c) =>
    db
      .select()
      .from(sections)
      .where(eq(sections.cohortId, c.id))
      .all()
      .flatMap((s) => db.select().from(studentGroups).where(eq(studentGroups.sectionId, s.id)).all()),
  );
  const travel = db.select().from(travelTimes).where(eq(travelTimes.universityId, universityId)).all();
  const reservationRows = db
    .select()
    .from(reservations)
    .where(and(eq(reservations.universityId, universityId), eq(reservations.termId, termId), eq(reservations.isActive, true)))
    .all();
  const ruleRows = db
    .select()
    .from(rules)
    .where(and(eq(rules.universityId, universityId), eq(rules.status, "active")))
    .all();

  if (!groups.length) {
    issues.push({
      level: "block",
      code: "no_groups",
      title: "No student groups in this term",
      detail: "Add a programme, cohort and section with a headcount.",
      href: `/u/${universityId}/academic`,
    });
  }
  if (!roomRows.length) {
    issues.push({
      level: "block",
      code: "no_rooms",
      title: "No rooms",
      detail: "Add at least one room, or import a room list.",
      href: `/u/${universityId}/data?tab=rooms`,
    });
  }
  if (!offerings.length) {
    issues.push({
      level: "block",
      code: "no_offerings",
      title: "No courses offered this term",
      detail: "Add a course offering and confirm its teaching pattern.",
      href: `/u/${universityId}/data?tab=courses`,
    });
  }

  for (const off of offerings) {
    if (!off.sessionRuleConfirmed) {
      issues.push({
        level: "block",
        code: "unconfirmed_pattern",
        title: `${off.course.code} teaching pattern is not confirmed`,
        detail: "The stored LTP string is not used until an administrator confirms theory and practical hours.",
        href: `/u/${universityId}/data?tab=courses`,
        recordId: off.id,
      });
    }
    if (!off.requirements.length) {
      issues.push({
        level: "block",
        code: "no_sessions",
        title: `${off.course.code} has no sessions`,
        detail: "Confirm theory/practical hours so sessions can be created.",
        href: `/u/${universityId}/data?tab=courses`,
        recordId: off.id,
      });
    }
    const confirmedFaculty = off.assignments.filter((a) => a.confirmed && a.kind !== "unresolved");
    const unresolved = off.assignments.filter((a) => !a.confirmed || a.kind === "unresolved");
    if (!confirmedFaculty.length) {
      issues.push({
        level: "block",
        code: "no_faculty",
        title: `${off.course.code} has no confirmed teacher`,
        detail: "Assign a teacher, or resolve a multi-name source string before solving.",
        href: `/u/${universityId}/data?tab=courses`,
        recordId: off.id,
      });
    }
    for (const a of unresolved) {
      issues.push({
        level: "block",
        code: "ambiguous_faculty",
        title: `Ambiguous teacher list on ${off.course.code}`,
        detail: `Source “${a.sourceRaw ?? a.faculty?.name}” is not confirmed as co-teachers, alternatives, or separate groups.`,
        href: `/u/${universityId}/data?tab=courses`,
        recordId: a.id,
      });
    }
    for (const en of off.enrollments) {
      if (!en.size) {
        issues.push({
          level: "block",
          code: "zero_enrol",
          title: `${off.course.code} enrolment size is 0`,
          detail: "Set the section headcount. Size is never inferred from a room.",
          href: `/u/${universityId}/data?tab=courses`,
          recordId: en.id,
        });
      }
    }
    const needsLab = off.requirements.some((r) => r.delivery === "lab");
    if (needsLab) {
      const labs = roomRows.filter((r) => {
        const features = parseJson<string[]>(r.features, []);
        return r.roomType === "lab" || features.includes("lab");
      });
      if (!labs.length) {
        issues.push({
          level: "block",
          code: "no_lab",
          title: `${off.course.code} needs a laboratory and none is recorded`,
          detail: "A lab session is not placed in a room with unknown or missing lab features.",
          href: `/u/${universityId}/data?tab=rooms`,
        });
      }
    }
  }

  const capacityRuleOn = ruleRows.some((r) => r.operator === "capacity" && r.classification === "hard");
  if (capacityRuleOn) {
    const usable = roomRows.filter((r) => r.capacity != null && r.capacityVerified);
    if (offerings.length && !usable.length) {
      issues.push({
        level: "block",
        code: "no_verified_capacity",
        title: "No room has a verified capacity",
        detail: "Unknown capacity is not treated as enough space. Confirm capacities, or record an override.",
        href: `/u/${universityId}/data?tab=rooms`,
      });
    }
    for (const r of roomRows) {
      if (r.capacity == null || !r.capacityVerified) {
        issues.push({
          level: "warn",
          code: "unknown_capacity",
          title: `Room ${r.code} capacity is unknown`,
          detail: "It cannot be used for any class that requires a capacity check.",
          href: `/u/${universityId}/data?tab=rooms`,
          recordId: r.id,
        });
      }
    }
  }

  if (!travel.length) {
    issues.push({
      level: "warn",
      code: "no_travel",
      title: "No walking times between buildings",
      detail:
        "Movement is only costed where a time is recorded. Missing values stay unknown; stairs and congestion are not modelled.",
      href: `/u/${universityId}/data?tab=rooms`,
    });
  }

  const sessionCount = offerings.reduce((n, o) => n + o.requirements.length, 0);
  const ready = issues.every((i) => i.level !== "block");
  if (ready) {
    issues.unshift({
      level: "ok",
      code: "ready",
      title: "Ready to generate a draft",
      detail: `${sessionCount} sessions, ${roomRows.length} rooms, ${facultyRows.length} teachers, ${reservationRows.length} current bookings. The result will stay unpublished until someone approves it.`,
    });
  }

  return {
    ready,
    issues,
    counts: {
      sessions: sessionCount,
      rooms: roomRows.length,
      faculty: facultyRows.length,
      groups: groups.length,
      reservations: reservationRows.length,
      travel: travel.length,
      offerings: offerings.length,
    },
    term: termHydrated,
  };
}

function emptyCounts() {
  return { sessions: 0, rooms: 0, faculty: 0, groups: 0, reservations: 0, travel: 0, offerings: 0 };
}
