import { eq, and } from "drizzle-orm";
import { db, id } from "./db";
import {
  campuses,
  departments,
  academicYears,
  terms,
  periods,
  programmes,
  specializations,
  cohorts,
  sections,
  studentGroups,
  universities,
} from "./schema";
import { requireMembership } from "./session";
import { audit } from "./audit";
import { buildPeriods } from "@/lib/time";

export async function addCampus(universityId: string, input: { name: string; code: string }) {
  const { user } = await requireMembership(universityId);
  const row = { id: id(), universityId, name: input.name.trim(), code: input.code.trim().toUpperCase() };
  db.insert(campuses).values(row).run();
  await audit({ universityId, userId: user.id, action: "campus.create", entity: "campus", entityId: row.id });
  return row;
}

export async function addDepartment(
  universityId: string,
  input: { name: string; code: string; campusId?: string },
) {
  const { user } = await requireMembership(universityId);
  const row = {
    id: id(),
    universityId,
    campusId: input.campusId || null,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
  };
  db.insert(departments).values(row).run();
  await audit({ universityId, userId: user.id, action: "department.create", entity: "department", entityId: row.id });
  return row;
}

export async function addAcademicYear(
  universityId: string,
  input: { name: string; startsOn?: string; endsOn?: string },
) {
  const { user } = await requireMembership(universityId);
  const row = {
    id: id(),
    universityId,
    name: input.name.trim(),
    startsOn: input.startsOn || null,
    endsOn: input.endsOn || null,
  };
  db.insert(academicYears).values(row).run();
  await audit({ universityId, userId: user.id, action: "year.create", entity: "academicYear", entityId: row.id });
  return row;
}

export async function addTerm(
  universityId: string,
  input: {
    academicYearId: string;
    name: string;
    code: string;
    timezone: string;
    workingDays: string[];
    periodMinutes: number;
    dayStart: string;
    dayEnd: string;
    lunchStart?: string;
    lunchEnd?: string;
  },
) {
  const { user } = await requireMembership(universityId);
  const year = db
    .select()
    .from(academicYears)
    .where(and(eq(academicYears.id, input.academicYearId), eq(academicYears.universityId, universityId)))
    .get();
  if (!year) throw new Error("Academic year not found.");
  const built = buildPeriods({
    dayStart: input.dayStart,
    dayEnd: input.dayEnd,
    periodMinutes: input.periodMinutes,
    lunchStart: input.lunchStart,
    lunchEnd: input.lunchEnd,
  });
  if (!built.length) throw new Error("That calendar produces no periods. Check the start and end times.");
  const termId = id();
  db.insert(terms)
    .values({
      id: termId,
      universityId,
      academicYearId: year.id,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      timezone: input.timezone,
      workingDays: JSON.stringify(input.workingDays),
      periodMinutes: input.periodMinutes,
      dayStart: input.dayStart,
      dayEnd: input.dayEnd,
      lunchStart: input.lunchStart || null,
      lunchEnd: input.lunchEnd || null,
    })
    .run();
  for (const p of built) {
    db.insert(periods)
      .values({
        id: id(),
        termId,
        index: p.index,
        name: p.name,
        startTime: p.startTime,
        endTime: p.endTime,
        isBreak: p.isBreak,
      })
      .run();
  }
  const uni = db.select().from(universities).where(eq(universities.id, universityId)).get();
  if (!uni?.activeTermId) {
    db.update(universities).set({ activeTermId: termId }).where(eq(universities.id, universityId)).run();
    db.update(terms).set({ isActive: true }).where(eq(terms.id, termId)).run();
  }
  await audit({ universityId, userId: user.id, action: "term.create", entity: "term", entityId: termId });
  return db.select().from(terms).where(eq(terms.id, termId)).get()!;
}

export async function updateTermCalendar(
  universityId: string,
  termId: string,
  input: {
    workingDays: string[];
    periodMinutes: number;
    dayStart: string;
    dayEnd: string;
    lunchStart?: string;
    lunchEnd?: string;
    timezone: string;
  },
) {
  const { user } = await requireMembership(universityId);
  const term = db.select().from(terms).where(and(eq(terms.id, termId), eq(terms.universityId, universityId))).get();
  if (!term) throw new Error("Term not found.");
  const built = buildPeriods(input);
  if (!built.length) throw new Error("That calendar produces no periods.");
  db.delete(periods).where(eq(periods.termId, termId)).run();
  db.update(terms)
    .set({
      timezone: input.timezone,
      workingDays: JSON.stringify(input.workingDays),
      periodMinutes: input.periodMinutes,
      dayStart: input.dayStart,
      dayEnd: input.dayEnd,
      lunchStart: input.lunchStart || null,
      lunchEnd: input.lunchEnd || null,
    })
    .where(eq(terms.id, termId))
    .run();
  for (const p of built) {
    db.insert(periods)
      .values({
        id: id(),
        termId,
        index: p.index,
        name: p.name,
        startTime: p.startTime,
        endTime: p.endTime,
        isBreak: p.isBreak,
      })
      .run();
  }
  await audit({ universityId, userId: user.id, action: "term.calendar", entity: "term", entityId: termId });
}

export async function addProgramme(
  universityId: string,
  input: { name: string; code: string; departmentId?: string },
) {
  const { user } = await requireMembership(universityId);
  const row = {
    id: id(),
    universityId,
    departmentId: input.departmentId || null,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
  };
  db.insert(programmes).values(row).run();
  await audit({ universityId, userId: user.id, action: "programme.create", entity: "programme", entityId: row.id });
  return row;
}

export async function addSpecialization(
  universityId: string,
  input: { programmeId: string; name: string; code: string },
) {
  await requireMembership(universityId);
  const programme = db
    .select()
    .from(programmes)
    .where(and(eq(programmes.id, input.programmeId), eq(programmes.universityId, universityId)))
    .get();
  if (!programme) throw new Error("Programme not found.");
  const row = {
    id: id(),
    programmeId: programme.id,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
  };
  db.insert(specializations).values(row).run();
  return row;
}

export async function addCohort(
  universityId: string,
  input: {
    termId: string;
    programmeId: string;
    specializationId?: string;
    admissionYear: number;
    name: string;
    sectionName: string;
    sectionSize: number;
  },
) {
  const { user } = await requireMembership(universityId);
  const term = db.select().from(terms).where(and(eq(terms.id, input.termId), eq(terms.universityId, universityId))).get();
  const programme = db
    .select()
    .from(programmes)
    .where(and(eq(programmes.id, input.programmeId), eq(programmes.universityId, universityId)))
    .get();
  if (!term || !programme) throw new Error("Term or programme not found.");
  const cohortId = id();
  db.insert(cohorts)
    .values({
      id: cohortId,
      universityId,
      termId: term.id,
      programmeId: programme.id,
      specializationId: input.specializationId || null,
      admissionYear: input.admissionYear,
      name: input.name.trim(),
    })
    .run();
  const sectionId = id();
  db.insert(sections)
    .values({
      id: sectionId,
      cohortId,
      name: input.sectionName.trim() || "A",
      size: input.sectionSize,
    })
    .run();
  db.insert(studentGroups)
    .values({
      id: id(),
      sectionId,
      name: `${input.name.trim()} ${input.sectionName.trim() || "A"}`,
      size: input.sectionSize,
      kind: "section",
    })
    .run();
  await audit({ universityId, userId: user.id, action: "cohort.create", entity: "cohort", entityId: cohortId });
  return db.select().from(cohorts).where(eq(cohorts.id, cohortId)).get()!;
}

export async function listCohorts(universityId: string, termId?: string) {
  await requireMembership(universityId);
  const rows = db.select().from(cohorts).where(eq(cohorts.universityId, universityId)).all();
  const filtered = termId ? rows.filter((c) => c.termId === termId) : rows;
  return filtered
    .map((c) => {
      const programme = db.select().from(programmes).where(eq(programmes.id, c.programmeId)).get()!;
      const specialization = c.specializationId
        ? db.select().from(specializations).where(eq(specializations.id, c.specializationId)).get() ?? null
        : null;
      const term = db.select().from(terms).where(eq(terms.id, c.termId)).get()!;
      const secs = db.select().from(sections).where(eq(sections.cohortId, c.id)).all();
      return {
        ...c,
        programme,
        specialization,
        term,
        sections: secs.map((s) => ({
          ...s,
          groups: db.select().from(studentGroups).where(eq(studentGroups.sectionId, s.id)).all(),
        })),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
