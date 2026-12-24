import Link from "next/link";
import { loadWorkspace } from "@/server/workspace";
import { assessReadiness } from "@/server/readiness";
import { listJobs } from "@/server/queries";
import { startSolveAction } from "@/server/actions";
import { Banner, Button, Chip, PageHeader, Panel } from "@/components/ui";
import { jobLabel } from "@/lib/time";
import { solverHealth } from "@/server/solver-client";

export default async function GeneratePage({
  params,
  searchParams,
}: {
  params: Promise<{ universityId: string }>;
  searchParams: Promise<{ error?: string; job?: string }>;
}) {
  const { universityId } = await params;
  const { error, job: jobId } = await searchParams;
  const ws = await loadWorkspace(universityId);
  const { uni, activeTerm } = ws;

  if (!activeTerm) {
    return (
      <div>
        <PageHeader kicker="Generate" title="No term selected" />
        <Banner tone="warn" title={`Create a ${uni.termLabel.toLowerCase()} first`}>
          <Link href={`/u/${universityId}/academic`} className="underline">
            Academic setup
          </Link>
        </Banner>
      </div>
    );
  }

  const [readiness, engineUp] = await Promise.all([
    assessReadiness(universityId, activeTerm.id),
    solverHealth(),
  ]);
  const jobs = listJobs(universityId, activeTerm.id);
  const blocks = readiness.issues.filter((i) => i.level === "block");
  const warns = readiness.issues.filter((i) => i.level === "warn");
  const shownJob = jobId ? jobs.find((j) => j.id === jobId) : jobs[0];

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Generate"
        title="Readiness and draft run"
        description={`${activeTerm.academicYear.name} · ${activeTerm.name}. A completed run is a draft. It is not the official timetable.`}
      />

      {error ? <Banner tone="bad" title="Scheduling engine" children={error} /> : null}
      {!engineUp ? (
        <Banner tone="warn" title="Scheduling engine is not reachable">
          The application is up, but the scheduling engine did not answer. No timetable will be invented while it is down.
        </Banner>
      ) : (
        <Banner tone="ok" title="Scheduling engine is reachable" />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Must fix</h2>
          {blocks.length === 0 ? (
            <p className="text-[13px]">No blocking issues.</p>
          ) : (
            <ul className="space-y-2">
              {blocks.map((i) => (
                <li key={i.code + (i.recordId ?? "")} className="text-[13px]">
                  <div className="font-medium">{i.title}</div>
                  <div className="text-muted">{i.detail}</div>
                  {i.href ? (
                    <Link href={i.href} className="text-navy hover:underline">
                      Fix
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Warnings</h2>
          {warns.length === 0 ? (
            <p className="text-[13px] text-muted">None.</p>
          ) : (
            <ul className="space-y-2">
              {warns.map((i) => (
                <li key={i.code + (i.recordId ?? "")} className="text-[13px]">
                  <div className="font-medium">{i.title}</div>
                  <div className="text-muted">{i.detail}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel>
        <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">This run</h2>
        <dl className="mb-3 grid gap-1 text-[13px] sm:grid-cols-2">
          <div>Sessions: {readiness.counts.sessions}</div>
          <div>Rooms: {readiness.counts.rooms}</div>
          <div>Teachers: {readiness.counts.faculty}</div>
          <div>Current bookings: {readiness.counts.reservations}</div>
        </dl>
        <p className="mb-3 text-[12px] text-muted">
          Campus movement uses only walking times you recorded. Stairs and congestion are not modelled.
        </p>
        <form action={startSolveAction.bind(null, universityId, activeTerm.id)}>
          <Button type="submit" disabled={!readiness.ready}>
            Generate timetable
          </Button>
        </form>
      </Panel>

      {shownJob ? (
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Latest job</h2>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Chip
              tone={
                shownJob.status === "succeeded"
                  ? "ok"
                  : shownJob.status === "infeasible" || shownJob.status === "failed"
                    ? "bad"
                    : "warn"
              }
            >
              {jobLabel(shownJob.status)}
            </Chip>
            {shownJob.solverStatus ? <span>Engine: {shownJob.solverStatus}</span> : null}
            {shownJob.elapsedMs != null ? <span>{shownJob.elapsedMs} ms</span> : null}
          </div>
          {shownJob.error ? <p className="mt-2 text-[13px] text-bad">{shownJob.error}</p> : null}
          {shownJob.status === "infeasible" ? (
            <p className="mt-2 text-[13px]">
              No valid assignment exists for the current hard rules. Constraints were not relaxed. Inspect bookings,
              room types and session hours.
            </p>
          ) : null}
          {shownJob.versions[0] ? (
            <Link
              href={`/u/${universityId}/timetables/${shownJob.versions[0].id}`}
              className="mt-2 inline-block text-[13px] text-navy hover:underline"
            >
              Open draft
            </Link>
          ) : null}
        </Panel>
      ) : null}

      {jobs.length ? (
        <Panel className="p-0">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Job</th>
                <th>Engine</th>
                <th>Draft</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="font-mono text-[12px]">{j.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>{jobLabel(j.status)}</td>
                  <td>{j.solverStatus ?? "—"}</td>
                  <td>
                    {j.versions[0] ? (
                      <Link href={`/u/${universityId}/timetables/${j.versions[0].id}`} className="text-navy hover:underline">
                        View
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ) : null}
    </div>
  );
}
