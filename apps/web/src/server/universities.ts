import { eq, and } from "drizzle-orm";
import { db, id, now } from "./db";
import {
  universities,
  memberships,
  campuses,
  departments,
  academicYears,
  terms,
  periods,
  programmes,
  specializations,
  ruleCategories,
  rules,
} from "./schema";
import { getOperator } from "./session";
import { audit } from "./audit";
import { SYSTEM_HARD_RULES } from "./rules-seed";

export async function listUniversities() {
  const user = await getOperator();
  const mine = db.select().from(memberships).where(eq(memberships.userId, user.id)).all();
  const ids = new Set(mine.map((m) => m.universityId));
  const all = db.select().from(universities).all();
  return all
    .filter((u) => ids.has(u.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((u) => ({
      ...u,
      terms: db.select().from(terms).where(eq(terms.universityId, u.id)).all(),
      memberships: mine.filter((m) => m.universityId === u.id),
    }));
}

export async function getUniversity(idUni: string) {
  const user = await getOperator();
  const membership = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.userId, user.id), eq(memberships.universityId, idUni)))
    .get();
  if (!membership) return null;
  const uni = db.select().from(universities).where(eq(universities.id, idUni)).get();
  if (!uni) return null;
  const yearRows = db.select().from(academicYears).where(eq(academicYears.universityId, idUni)).all();
  const termRows = db.select().from(terms).where(eq(terms.universityId, idUni)).all();
  const termsHydrated = termRows.map((t) => ({
    ...t,
    academicYear: yearRows.find((y) => y.id === t.academicYearId)!,
    periods: db.select().from(periods).where(eq(periods.termId, t.id)).all().sort((a, b) => a.index - b.index),
  }));
  const progRows = db.select().from(programmes).where(eq(programmes.universityId, idUni)).all();
  const deptRows = db.select().from(departments).where(eq(departments.universityId, idUni)).all();
  return {
    ...uni,
    campuses: db.select().from(campuses).where(eq(campuses.universityId, idUni)).all(),
    departments: deptRows,
    academicYears: yearRows.map((y) => ({
      ...y,
      terms: termsHydrated.filter((t) => t.academicYearId === y.id),
    })),
    terms: termsHydrated,
    programmes: progRows.map((p) => ({
      ...p,
      department: deptRows.find((d) => d.id === p.departmentId) ?? null,
      specializations: db.select().from(specializations).where(eq(specializations.programmeId, p.id)).all(),
    })),
    memberships: [membership],
  };
}

export async function createUniversity(input: {
  name: string;
  shortName: string;
  timezone: string;
  termLabel?: string;
  departmentLabel?: string;
  sectionLabel?: string;
}) {
  const user = await getOperator();
  const name = input.name.trim();
  const shortName = input.shortName.trim();
  if (!name || !shortName) throw new Error("Name and short name are required.");
  const uniId = id();
  const ts = now();
  db.insert(universities)
    .values({
      id: uniId,
      name,
      shortName,
      timezone: input.timezone || "Asia/Kolkata",
      termLabel: input.termLabel?.trim() || "Semester",
      departmentLabel: input.departmentLabel?.trim() || "Department",
      sectionLabel: input.sectionLabel?.trim() || "Section",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();
  db.insert(memberships)
    .values({ id: id(), userId: user.id, universityId: uniId, role: "administrator" })
    .run();
  const catId = id();
  db.insert(ruleCategories)
    .values({ id: catId, universityId: uniId, name: "Feasibility", sortOrder: 0, archived: false })
    .run();
  for (const r of SYSTEM_HARD_RULES) {
    db.insert(rules)
      .values({
        id: id(),
        universityId: uniId,
        categoryId: catId,
        name: r.name,
        description: r.description,
        operator: r.operator,
        classification: r.classification,
        status: "active",
        createdBy: user.id,
      })
      .run();
  }
  await audit({
    universityId: uniId,
    userId: user.id,
    action: "university.create",
    entity: "university",
    entityId: uniId,
    detail: { name },
  });
  return db.select().from(universities).where(eq(universities.id, uniId)).get()!;
}

export async function updateUniversity(
  universityId: string,
  input: {
    name: string;
    shortName: string;
    timezone: string;
    termLabel: string;
    departmentLabel: string;
    sectionLabel: string;
  },
) {
  const { user } = await import("./session").then((m) => m.requireMembership(universityId));
  db.update(universities)
    .set({
      name: input.name.trim(),
      shortName: input.shortName.trim(),
      timezone: input.timezone,
      termLabel: input.termLabel.trim() || "Semester",
      departmentLabel: input.departmentLabel.trim() || "Department",
      sectionLabel: input.sectionLabel.trim() || "Section",
      updatedAt: now(),
    })
    .where(eq(universities.id, universityId))
    .run();
  await audit({
    universityId,
    userId: user.id,
    action: "university.update",
    entity: "university",
    entityId: universityId,
  });
  return db.select().from(universities).where(eq(universities.id, universityId)).get()!;
}

export async function setActiveTerm(universityId: string, termId: string) {
  const { user } = await import("./session").then((m) => m.requireMembership(universityId));
  const term = db
    .select()
    .from(terms)
    .where(and(eq(terms.id, termId), eq(terms.universityId, universityId)))
    .get();
  if (!term) throw new Error("Term not found.");
  db.update(terms).set({ isActive: false }).where(eq(terms.universityId, universityId)).run();
  db.update(terms).set({ isActive: true }).where(eq(terms.id, termId)).run();
  db.update(universities).set({ activeTermId: termId, updatedAt: now() }).where(eq(universities.id, universityId)).run();
  await audit({
    universityId,
    userId: user.id,
    action: "term.activate",
    entity: "term",
    entityId: termId,
  });
}
