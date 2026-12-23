import Link from "next/link";
import { loadWorkspace } from "@/server/workspace";
import { assessReadiness } from "@/server/readiness";
import { Button, Chip, PageHeader, Panel } from "@/components/ui";
import { versionLabel } from "@/lib/time";

export default async function OverviewPage({ params }: { params: Promise<{ universityId: string }> }) {
  const { universityId } = await params;
  const ws = await loadWorkspace(universityId);
  const { uni, activeTerm, counts, latestVersion } = ws;

  const steps = [
    {
      id: "identity",
      label: "University identity",
      done: Boolean(uni.name),
      href: `/u/${universityId}/academic`,
    },
    {
      id: "campus",
      label: "Campus and departments",
      done: uni.campuses.length > 0 && uni.departments.length > 0,
      href: `/u/${universityId}/academic`,
    },
    {
      id: "term",
      label: `${uni.termLabel} calendar`,
      done: Boolean(activeTerm && activeTerm.periods.length),
      href: `/u/${universityId}/academic`,
    },
    {
      id: "people",
      label: "Student groups, courses, teachers, rooms",
      done: counts.cohorts > 0 && counts.rooms > 0 && counts.offerings > 0,
      href: `/u/${universityId}/data`,
    },
    {
      id: "rules",
      label: "Rules and preferences",
      done: true,
      href: `/u/${universityId}/rules`,
    },
    {
      id: "generate",
      label: "Generate a draft",
      done: Boolean(latestVersion),
      href: `/u/${universityId}/generate`,
    },
  ];

  const next = steps.find((s) => !s.done) ?? steps[steps.length - 1];
  const readiness = activeTerm ? await assessReadiness(universityId, activeTerm.id) : null;

  return (
    <div>
      <PageHeader
        kicker="Overview"
        title={uni.name}
        description="Work through the list. Each step saves. You can leave and come back."
        action={
          <Link href={next.href}>
            <Button>{next.done ? "Open generate" : `Continue: ${next.label}`}</Button>
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-0">
          <table>
            <thead>
              <tr>
                <th className="w-10">#</th>
                <th>Step</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s, i) => (
                <tr key={s.id}>
                  <td className="font-mono text-[12px] text-muted">{i + 1}</td>
                  <td>
                    <Link href={s.href} className="text-navy hover:underline">
                      {s.label}
                    </Link>
                  </td>
                  <td>
                    <Chip tone={s.done ? "ok" : "warn"}>{s.done ? "Done" : "Needs attention"}</Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <div className="space-y-4">
          <Panel>
            <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">This term</h2>
            {activeTerm ? (
              <dl className="space-y-1 text-[13px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{uni.termLabel}</dt>
                  <dd>
                    {activeTerm.academicYear.name} · {activeTerm.name}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Day</dt>
                  <dd className="font-mono text-[12px]">
                    {activeTerm.dayStart}–{activeTerm.dayEnd}
                    {activeTerm.lunchStart ? ` · lunch ${activeTerm.lunchStart}–${activeTerm.lunchEnd}` : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Groups / rooms / offerings</dt>
                  <dd>
                    {counts.cohorts} / {counts.rooms} / {counts.offerings}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Latest timetable</dt>
                  <dd>{latestVersion ? versionLabel(latestVersion.status) : "None"}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-[13px] text-muted">
                No {uni.termLabel.toLowerCase()} yet. Set one up before importing or generating.
              </p>
            )}
          </Panel>
          {readiness ? (
            <Panel>
              <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Readiness</h2>
              <p className="text-[13px]">
                {readiness.ready
                  ? "Hard checks pass. You can generate a draft."
                  : `${readiness.issues.filter((i) => i.level === "block").length} item(s) must be fixed before scheduling.`}
              </p>
              <Link href={`/u/${universityId}/generate`} className="mt-2 inline-block text-[13px] text-navy hover:underline">
                Open generate
              </Link>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
