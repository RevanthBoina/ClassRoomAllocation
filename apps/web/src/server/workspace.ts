import { notFound } from "next/navigation";
import { eq, and, desc } from "drizzle-orm";
import { getUniversity } from "./universities";
import { db } from "./db";
import { cohorts, rooms, courseOfferings, scheduleVersions } from "./schema";
import { requireMembership } from "./session";
import { parseJson } from "@/lib/time";

export async function loadWorkspace(universityId: string) {
  const uni = await getUniversity(universityId);
  if (!uni) notFound();
  const { membership } = await requireMembership(universityId);
  const activeTerm =
    uni.terms.find((t) => t.id === uni.activeTermId) ?? uni.terms.find((t) => t.isActive) ?? uni.terms[0] ?? null;

  const cohortCount = db
    .select()
    .from(cohorts)
    .where(activeTerm ? and(eq(cohorts.universityId, universityId), eq(cohorts.termId, activeTerm.id)) : eq(cohorts.universityId, universityId))
    .all().length;
  const roomCount = db.select().from(rooms).where(eq(rooms.universityId, universityId)).all().length;
  const offeringCount = db
    .select()
    .from(courseOfferings)
    .where(
      activeTerm
        ? and(eq(courseOfferings.universityId, universityId), eq(courseOfferings.termId, activeTerm.id))
        : eq(courseOfferings.universityId, universityId),
    )
    .all().length;
  const version = activeTerm
    ? db
        .select()
        .from(scheduleVersions)
        .where(and(eq(scheduleVersions.universityId, universityId), eq(scheduleVersions.termId, activeTerm.id)))
        .orderBy(desc(scheduleVersions.createdAt))
        .get()
    : null;

  return {
    uni,
    membership,
    activeTerm,
    days: activeTerm ? parseJson<string[]>(activeTerm.workingDays, []) : [],
    counts: { cohorts: cohortCount, rooms: roomCount, offerings: offeringCount },
    latestVersion: version,
  };
}

export type Workspace = Awaited<ReturnType<typeof loadWorkspace>>;
