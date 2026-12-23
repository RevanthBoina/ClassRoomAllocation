import Link from "next/link";
import { loadWorkspace } from "@/server/workspace";
import { listVersions } from "@/server/queries";
import { Button, Chip, PageHeader, Panel, Empty } from "@/components/ui";
import { versionLabel } from "@/lib/time";

function toneFor(status: string) {
  if (status === "published") return "navy" as const;
  if (status === "approved") return "ok" as const;
  if (status === "superseded") return "neutral" as const;
  if (status === "draft" || status === "needs_review") return "warn" as const;
  return "neutral" as const;
}

export default async function TimetablesPage({ params }: { params: Promise<{ universityId: string }> }) {
  const { universityId } = await params;
  const ws = await loadWorkspace(universityId);
  const { activeTerm, uni } = ws;
  const versions = activeTerm ? listVersions(universityId, activeTerm.id) : [];

  return (
    <div>
      <PageHeader
        kicker="Timetables"
        title="Drafts, approval and publication"
        description="Solver completed is not the same as published. Only a published version is official."
        action={
          <Link href={`/u/${universityId}/generate`}>
            <Button variant="secondary">Generate a draft</Button>
          </Link>
        }
      />
      {!activeTerm ? (
        <Empty title={`Select a ${uni.termLabel.toLowerCase()}`} />
      ) : versions.length === 0 ? (
        <Empty title="No timetable versions yet">
          Generate a draft after readiness checks pass.
        </Empty>
      ) : (
        <Panel className="p-0">
          <table>
            <thead>
              <tr>
                <th>Created</th>
                <th>Status</th>
                <th>Engine</th>
                <th>Meetings</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td className="font-mono text-[12px]">{v.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>
                    <Chip tone={toneFor(v.status)}>{versionLabel(v.status)}</Chip>
                  </td>
                  <td>{v.job?.solverStatus ?? "—"}</td>
                  <td>{v.meetings.length}</td>
                  <td>
                    <Link href={`/u/${universityId}/timetables/${v.id}`} className="text-navy hover:underline">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
