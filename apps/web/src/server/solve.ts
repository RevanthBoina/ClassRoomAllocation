import { eq, and } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db, id, now } from "./db";
import {
  solveJobs,
  inputSnapshots,
  scheduleVersions,
  scheduledMeetings,
  aiReviews,
} from "./schema";
import { requireMembership, canConfigure, canApprove, canPublish } from "./session";
import { audit } from "./audit";
import { assessReadiness } from "./readiness";
import { buildSnapshot } from "./snapshot";
import { solverSolve, solverRepair, SolverUnavailableError, type SolverResponse } from "./solver-client";

function assertRole(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}

function jobWithVersions(jobId: string) {
  const job = db.select().from(solveJobs).where(eq(solveJobs.id, jobId)).get();
  if (!job) throw new Error("Job not found.");
  return { ...job, versions: db.select().from(scheduleVersions).where(eq(scheduleVersions.jobId, jobId)).all() };
}

export async function startSolve(universityId: string, termId: string, idempotencyKey?: string) {
  const { user, membership } = await requireMembership(universityId);
  assertRole(canConfigure(membership.role), "You cannot generate a timetable with this role.");

  const readiness = await assessReadiness(universityId, termId);
  if (!readiness.ready) {
    throw new Error("Hard data issues remain. Fix them on the Generate page before running the engine.");
  }

  const key = idempotencyKey || nanoid();
  const existing = db
    .select()
    .from(solveJobs)
    .where(and(eq(solveJobs.universityId, universityId), eq(solveJobs.idempotencyKey, key)))
    .get();
  if (existing) return jobWithVersions(existing.id);

  const snap = await buildSnapshot(universityId, termId);
  const snapshotId = id();
  db.insert(inputSnapshots)
    .values({
      id: snapshotId,
      universityId,
      termId,
      payload: snap.json,
      payloadHash: snap.payloadHash,
      createdAt: now(),
    })
    .run();

  const jobId = id();
  const ts = now();
  db.insert(solveJobs)
    .values({
      id: jobId,
      universityId,
      termId,
      snapshotId,
      idempotencyKey: key,
      status: "running",
      createdAt: ts,
      updatedAt: ts,
      startedAt: ts,
    })
    .run();

  await audit({
    universityId,
    userId: user.id,
    action: "solve.start",
    entity: "solveJob",
    entityId: jobId,
    detail: { snapshotId },
  });

  try {
    const result = await solverSolve({
      job_id: jobId,
      ...snap.payload,
      time_limit_seconds: 20,
    });
    await persistResult(universityId, user.id, jobId, snap.payload, result, "draft");
    return jobWithVersions(jobId);
  } catch (err) {
    const message =
      err instanceof SolverUnavailableError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Unknown solver error";
    db.update(solveJobs)
      .set({
        status: "failed",
        solverStatus: "ERROR",
        error: message,
        finishedAt: now(),
        updatedAt: now(),
      })
      .where(eq(solveJobs.id, jobId))
      .run();
    throw err;
  }
}

type Payload = {
  sessions: Array<{ id: string; offering_id: string; duration_periods: number }>;
};

async function persistResult(
  universityId: string,
  userId: string,
  jobId: string,
  payload: Payload,
  result: SolverResponse,
  versionStatus: string,
) {
  const sessionById = new Map(payload.sessions.map((s) => [s.id, s]));

  if (result.status === "INFEASIBLE") {
    db.update(solveJobs)
      .set({
        status: "infeasible",
        solverStatus: result.status,
        solverVersion: result.solver_version,
        diagnostics: JSON.stringify(result.diagnostics ?? {}),
        objective: JSON.stringify(result.objective ?? {}),
        elapsedMs: result.elapsed_ms,
        finishedAt: now(),
        updatedAt: now(),
      })
      .where(eq(solveJobs.id, jobId))
      .run();
    return;
  }
  if (result.status === "UNKNOWN" || result.status === "ERROR") {
    db.update(solveJobs)
      .set({
        status: "failed",
        solverStatus: result.status,
        solverVersion: result.solver_version,
        diagnostics: JSON.stringify(result.diagnostics ?? {}),
        error:
          result.status === "UNKNOWN"
            ? "The engine reached its time limit without a valid timetable. Nothing was published."
            : String((result.diagnostics as { error?: string })?.error ?? "Solver error"),
        elapsedMs: result.elapsed_ms,
        finishedAt: now(),
        updatedAt: now(),
      })
      .where(eq(solveJobs.id, jobId))
      .run();
    return;
  }

  if (!result.assignments?.length) {
    db.update(solveJobs)
      .set({
        status: "failed",
        solverStatus: result.status,
        error: "Solver returned success without assignments. Result discarded.",
        finishedAt: now(),
        updatedAt: now(),
      })
      .where(eq(solveJobs.id, jobId))
      .run();
    return;
  }

  for (const a of result.assignments) {
    if (!sessionById.has(a.session_id)) {
      db.update(solveJobs)
        .set({
          status: "failed",
          solverStatus: result.status,
          error: `Solver returned unknown session ${a.session_id}. Result discarded.`,
          finishedAt: now(),
          updatedAt: now(),
        })
        .where(eq(solveJobs.id, jobId))
        .run();
      return;
    }
  }

  const job = db.select().from(solveJobs).where(eq(solveJobs.id, jobId)).get()!;
  db.update(solveJobs)
    .set({
      status: "succeeded",
      solverStatus: result.status,
      solverVersion: result.solver_version,
      diagnostics: JSON.stringify(result.diagnostics ?? {}),
      objective: JSON.stringify(result.objective ?? {}),
      elapsedMs: result.elapsed_ms,
      finishedAt: now(),
      updatedAt: now(),
    })
    .where(eq(solveJobs.id, jobId))
    .run();
  const versionId = id();
  db.insert(scheduleVersions)
    .values({
      id: versionId,
      universityId,
      termId: job.termId,
      jobId,
      snapshotId: job.snapshotId,
      status: versionStatus,
      reason: result.status === "FEASIBLE" ? "Feasible (not claimed optimal)" : null,
      createdAt: now(),
    })
    .run();
  for (const a of result.assignments) {
    const s = sessionById.get(a.session_id)!;
    db.insert(scheduledMeetings)
      .values({
        id: id(),
        versionId,
        requirementId: a.session_id,
        offeringId: s.offering_id,
        groupId: a.group_ids[0] ?? null,
        facultyId: a.faculty_ids[0] ?? null,
        roomId: a.room_id,
        day: a.day,
        startTime: a.start,
        endTime: a.end,
        periodIndex: a.period_index,
        durationHours: a.duration_periods,
      })
      .run();
  }

  await audit({
    universityId,
    userId,
    action: "solve.complete",
    entity: "solveJob",
    entityId: jobId,
    detail: { status: result.status },
  });
}

export async function approveVersion(universityId: string, versionId: string) {
  const { user, membership } = await requireMembership(universityId);
  assertRole(canApprove(membership.role), "You cannot approve timetables with this role.");
  const version = db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.id, versionId), eq(scheduleVersions.universityId, universityId)))
    .get();
  if (!version) throw new Error("Version not found.");
  if (version.status !== "draft" && version.status !== "needs_review") {
    throw new Error("Only a draft can be approved.");
  }
  db.update(scheduleVersions)
    .set({ status: "approved", approvedAt: now(), approvedById: user.id })
    .where(eq(scheduleVersions.id, versionId))
    .run();
  await audit({ universityId, userId: user.id, action: "version.approve", entity: "scheduleVersion", entityId: versionId });
  return db.select().from(scheduleVersions).where(eq(scheduleVersions.id, versionId)).get()!;
}

export async function publishVersion(universityId: string, versionId: string) {
  const { user, membership } = await requireMembership(universityId);
  assertRole(canPublish(membership.role), "You cannot publish timetables with this role.");
  const version = db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.id, versionId), eq(scheduleVersions.universityId, universityId)))
    .get();
  if (!version) throw new Error("Version not found.");
  if (version.status !== "approved") {
    throw new Error("Publish is only allowed after approval of this exact draft.");
  }

  const snap = await buildSnapshot(universityId, version.termId);
  if (version.snapshotId) {
    const original = db.select().from(inputSnapshots).where(eq(inputSnapshots.id, version.snapshotId)).get();
    if (original && original.payloadHash !== snap.payloadHash) {
      throw new Error(
        "Rooms, rules or enrolments have changed since this draft was generated. Re-run the engine before publishing.",
      );
    }
  }

  db.update(scheduleVersions)
    .set({ status: "superseded" })
    .where(
      and(
        eq(scheduleVersions.universityId, universityId),
        eq(scheduleVersions.termId, version.termId),
        eq(scheduleVersions.status, "published"),
      ),
    )
    .run();
  db.update(scheduleVersions)
    .set({ status: "published", publishedAt: now(), publishedById: user.id })
    .where(eq(scheduleVersions.id, versionId))
    .run();
  await audit({ universityId, userId: user.id, action: "version.publish", entity: "scheduleVersion", entityId: versionId });
}

export async function revertToVersion(universityId: string, versionId: string) {
  const { user, membership } = await requireMembership(universityId);
  assertRole(canPublish(membership.role), "You cannot revert the published timetable with this role.");
  const source = db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.id, versionId), eq(scheduleVersions.universityId, universityId)))
    .get();
  if (!source) throw new Error("Version not found.");
  if (source.status !== "published" && source.status !== "superseded" && source.status !== "approved") {
    throw new Error("Only an approved or published version can be restored.");
  }
  const meetings = db.select().from(scheduledMeetings).where(eq(scheduledMeetings.versionId, source.id)).all();
  db.update(scheduleVersions)
    .set({ status: "superseded" })
    .where(
      and(
        eq(scheduleVersions.universityId, universityId),
        eq(scheduleVersions.termId, source.termId),
        eq(scheduleVersions.status, "published"),
      ),
    )
    .run();
  const newId = id();
  db.insert(scheduleVersions)
    .values({
      id: newId,
      universityId,
      termId: source.termId,
      jobId: source.jobId,
      snapshotId: source.snapshotId,
      status: "published",
      parentId: source.id,
      reason: `Restored from ${source.id}`,
      createdAt: now(),
      publishedAt: now(),
      publishedById: user.id,
      approvedAt: now(),
      approvedById: user.id,
    })
    .run();
  for (const m of meetings) {
    db.insert(scheduledMeetings)
      .values({
        ...m,
        id: id(),
        versionId: newId,
      })
      .run();
  }
  await audit({
    universityId,
    userId: user.id,
    action: "version.revert",
    entity: "scheduleVersion",
    entityId: newId,
    detail: { from: versionId },
  });
  return db.select().from(scheduleVersions).where(eq(scheduleVersions.id, newId)).get()!;
}

export async function startRepair(
  universityId: string,
  termId: string,
  input: { reason: string; unlockRequirementIds: string[] },
) {
  const { user, membership } = await requireMembership(universityId);
  assertRole(canConfigure(membership.role), "You cannot start a repair with this role.");

  const published = db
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
  if (!published) throw new Error("There is no published timetable to repair.");
  const publishedMeetings = db.select().from(scheduledMeetings).where(eq(scheduledMeetings.versionId, published.id)).all();

  const readiness = await assessReadiness(universityId, termId);
  if (!readiness.ready) {
    throw new Error("Hard data issues remain. Fix them before repairing.");
  }

  const snap = await buildSnapshot(universityId, termId);
  const unlock = new Set(input.unlockRequirementIds);
  const lockByReq = new Map(publishedMeetings.map((m) => [m.requirementId, m]));
  for (const s of snap.payload.sessions) {
    const locked = lockByReq.get(s.id);
    if (locked && !unlock.has(s.id)) {
      s.locked = { day: locked.day, period_index: locked.periodIndex, room_id: locked.roomId ?? "" };
    }
  }

  const snapshotId = id();
  db.insert(inputSnapshots)
    .values({
      id: snapshotId,
      universityId,
      termId,
      payload: JSON.stringify(snap.payload),
      payloadHash: snap.payloadHash + "-repair",
      createdAt: now(),
    })
    .run();
  const jobId = id();
  const ts = now();
  db.insert(solveJobs)
    .values({
      id: jobId,
      universityId,
      termId,
      snapshotId,
      idempotencyKey: nanoid(),
      status: "running",
      createdAt: ts,
      updatedAt: ts,
      startedAt: ts,
    })
    .run();

  try {
    const result = await solverRepair({
      job_id: jobId,
      ...snap.payload,
      time_limit_seconds: 20,
      repair: true,
    });
    await persistResult(universityId, user.id, jobId, snap.payload, result, "draft");
    db.update(scheduleVersions)
      .set({ reason: input.reason, parentId: published.id })
      .where(eq(scheduleVersions.jobId, jobId))
      .run();
    await audit({
      universityId,
      userId: user.id,
      action: "solve.repair",
      entity: "solveJob",
      entityId: jobId,
      detail: { reason: input.reason, parent: published.id },
    });
    return jobWithVersions(jobId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Repair failed";
    db.update(solveJobs)
      .set({ status: "failed", error: message, finishedAt: now(), updatedAt: now() })
      .where(eq(solveJobs.id, jobId))
      .run();
    throw err;
  }
}

export async function recordAiReviewUnavailable(universityId: string, versionId: string) {
  const { user } = await requireMembership(universityId);
  const version = db
    .select()
    .from(scheduleVersions)
    .where(and(eq(scheduleVersions.id, versionId), eq(scheduleVersions.universityId, universityId)))
    .get();
  if (!version) throw new Error("Version not found.");
  const reviewId = id();
  db.insert(aiReviews)
    .values({
      id: reviewId,
      universityId,
      versionId,
      status: "unavailable",
      findings: JSON.stringify([
        {
          kind: "advisory",
          title: "AI review is not configured",
          detail: "No language-model key is set. Approval can continue without it. AI cannot change assignments.",
        },
      ]),
      createdAt: now(),
    })
    .run();
  await audit({
    universityId,
    userId: user.id,
    action: "ai.review",
    entity: "aiReview",
    entityId: reviewId,
    detail: { status: "unavailable" },
  });
  return db.select().from(aiReviews).where(eq(aiReviews.id, reviewId)).get()!;
}
