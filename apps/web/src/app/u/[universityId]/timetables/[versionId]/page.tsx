import Link from "next/link";
import { notFound } from "next/navigation";
import { loadWorkspace } from "@/server/workspace";
import { getVersion, getTerm, loadMeetingContext, publishedVersion } from "@/server/queries";
import { parseJson, versionLabel, DAY_LABEL } from "@/lib/time";
import { approveAction, publishAction, revertAction, aiReviewAction, repairAction } from "@/server/actions";
import { Banner, Button, Chip, PageHeader, Panel } from "@/components/ui";
import { TimetableGrid } from "@/components/timetable-grid";

export default async function VersionPage({
  params,
}: {
  params: Promise<{ universityId: string; versionId: string }>;
}) {
  const { universityId, versionId } = await params;
  const ws = await loadWorkspace(universityId);
  const version = getVersion(universityId, versionId);
  if (!version) notFound();

  const term = getTerm(universityId, version.termId);
  if (!term) notFound();
  const days = parseJson<string[]>(term.workingDays, []);
  const { reqById, facBy, roomBy } = loadMeetingContext(version.meetings);

  const meetings = version.meetings.map((m) => {
    const req = reqById.get(m.requirementId);
    const room = m.roomId ? roomBy.get(m.roomId) : null;
    const fac = m.facultyId ? facBy.get(m.facultyId) : null;
    return {
      id: m.id,
      day: m.day,
      periodIndex: m.periodIndex,
      durationHours: m.durationHours,
      startTime: m.startTime,
      endTime: m.endTime,
      courseCode: req?.offering.course.code ?? "?",
      courseTitle: req?.offering.course.title ?? "",
      groupName: req?.group?.name ?? "—",
      facultyName: fac?.name ?? "—",
      roomCode: room?.code ?? "—",
      buildingName: room?.floor.building.name ?? "—",
      delivery: req?.delivery ?? "",
      requirementId: m.requirementId,
    };
  });

  const objective = version.job ? parseJson<Record<string, unknown>>(version.job.objective, {}) : {};
  const published = publishedVersion(universityId, version.termId);

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Timetable"
        title={`${term.academicYear.name} · ${term.name}`}
        description={`Version ${version.id.slice(-6)} · ${meetings.length} meetings. Switching views does not change assignments.`}
        action={<Chip tone={version.status === "published" ? "navy" : version.status === "approved" ? "ok" : "warn"}>{versionLabel(version.status)}</Chip>}
      />

      {version.job?.solverStatus === "FEASIBLE" ? (
        <Banner tone="info" title="Feasible, not optimal">
          The engine found a valid assignment. It is not described as optimal.
        </Banner>
      ) : null}

      <Panel>
        <div className="mb-3 flex flex-wrap gap-4 text-[13px]">
          <div>Engine: {version.job?.solverStatus ?? "—"}</div>
          <div>Time: {version.job?.elapsedMs != null ? `${version.job.elapsedMs} ms` : "—"}</div>
          <div>
            Room changes (engine): {objective.room_changes == null ? "—" : String(objective.room_changes)}
          </div>
          <div>
            Building moves (engine): {objective.travel_moves == null ? "—" : String(objective.travel_moves)}
          </div>
        </div>
        <p className="mb-3 text-[12px] text-muted">
          Figures above are returned by the engine. They are not UI estimates. Missing values are left blank.
        </p>
        <TimetableGrid
          days={days}
          periods={term.periods.map((p) => ({
            index: p.index,
            name: p.name,
            startTime: p.startTime,
            endTime: p.endTime,
            isBreak: p.isBreak,
          }))}
          meetings={meetings}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Review and publish</h2>
          <p className="mb-3 text-[13px] text-muted">
            Approval applies to this exact draft. Publication makes it the official timetable for this term and
            supersedes the previous published version without deleting it.
          </p>
          <div className="flex flex-wrap gap-2">
            {version.status === "draft" || version.status === "needs_review" ? (
              <form action={approveAction.bind(null, universityId, version.id)}>
                <Button type="submit">Approve this draft</Button>
              </form>
            ) : null}
            {version.status === "approved" ? (
              <form action={publishAction.bind(null, universityId, version.id)}>
                <Button type="submit">Publish this version</Button>
              </form>
            ) : null}
            {version.status === "superseded" || (version.status === "approved" && published) ? (
              <form action={revertAction.bind(null, universityId, version.id)}>
                <Button type="submit" variant="secondary">
                  Restore as published
                </Button>
              </form>
            ) : null}
          </div>
        </Panel>
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">AI review (optional)</h2>
          <p className="mb-3 text-[13px] text-muted">
            Advisory only. It cannot move classes, change rules, or call the engine.
          </p>
          <form action={aiReviewAction.bind(null, universityId, version.id)}>
            <Button type="submit" variant="secondary">
              Request AI review
            </Button>
          </form>
          {version.aiReviews.map((r) => (
            <div key={r.id} className="mt-3 border-t border-line pt-2 text-[13px]">
              <Chip tone="warn">{r.status}</Chip>
              <ul className="mt-1">
                {parseJson<Array<{ title: string; detail: string }>>(r.findings, []).map((f, i) => (
                  <li key={i}>
                    <span className="font-medium">{f.title}.</span> {f.detail}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Panel>
      </div>

      {published && version.status === "published" ? (
        <Panel>
          <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Repair</h2>
          <p className="mb-3 text-[13px] text-muted">
            The published timetable stays as it is until a repaired draft is approved and published. Tick sessions that
            must be allowed to move; others stay locked.
          </p>
          <form action={repairAction.bind(null, universityId, version.termId)} className="space-y-3">
            <label className="block text-[12px] text-muted">
              What changed
              <input name="reason" required className="mt-1" placeholder="Lab W201 closed on Wednesday" />
            </label>
            <div className="max-h-48 overflow-auto border border-line">
              <table>
                <thead>
                  <tr>
                    <th></th>
                    <th>Course</th>
                    <th>When</th>
                    <th>Room</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <input type="checkbox" name="unlock" value={m.requirementId} />
                      </td>
                      <td>
                        {m.courseCode} · {m.groupName}
                      </td>
                      <td className="font-mono text-[12px]">
                        {DAY_LABEL[m.day] ?? m.day} {m.startTime}
                      </td>
                      <td>{m.roomCode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="submit" variant="secondary">
              Generate repair draft
            </Button>
          </form>
        </Panel>
      ) : null}

      <p className="text-[12px] text-muted">
        <Link href={`/u/${universityId}/timetables`} className="text-navy hover:underline">
          All versions
        </Link>
        {ws.activeTerm ? ` · Scope: ${ws.uni.shortName} · ${term.name}` : null}
      </p>
    </div>
  );
}
