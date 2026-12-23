import { requireMembership } from "@/server/session";
import { listData } from "@/server/data";
import { getImportBatch } from "@/server/import";
import { previewCsvAction, commitImportAction } from "@/server/actions";
import { Button, Chip, Field, PageHeader, Panel } from "@/components/ui";
import Link from "next/link";

export default async function ImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ universityId: string }>;
  searchParams: Promise<{ batch?: string }>;
}) {
  const { universityId } = await params;
  const { batch: batchId } = await searchParams;
  await requireMembership(universityId);
  const data = await listData(universityId);
  const batch = batchId ? getImportBatch(universityId, batchId) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Data"
        title="Import CSV"
        description="Preview first. Incomplete rows stay out. Capacity, equipment and teacher lists are not guessed."
        action={
          <Link href={`/u/${universityId}/data`} className="text-[13px] text-navy hover:underline">
            Back to data
          </Link>
        }
      />

      <Panel>
        <form action={previewCsvAction.bind(null, universityId)} className="space-y-3">
          <Field label="What is in the file">
            <select name="kind" defaultValue="courses">
              <option value="courses">Courses — code, title, credits, ltp</option>
              <option value="faculty">Teachers — staff_code, name</option>
              <option value="rooms">Rooms — code, name, type, capacity</option>
            </select>
          </Field>
          <Field label="CSV file" required>
            <input type="file" name="file" accept=".csv,text/csv" required />
          </Field>
          <Button type="submit">Preview</Button>
        </form>
      </Panel>

      {batch ? (
        <Panel>
          <h2 className="mb-2 text-[13px] font-medium">
            {batch.filename} · {batch.records.length} rows · {batch.status}
          </h2>
          <table className="mb-4">
            <thead>
              <tr>
                <th>Row</th>
                <th>Status</th>
                <th>Note</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {batch.records.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-[12px]">{r.rowIndex}</td>
                  <td>
                    <Chip
                      tone={
                        r.status === "new"
                          ? "ok"
                          : r.status === "ambiguous"
                            ? "warn"
                            : r.status === "incomplete"
                              ? "bad"
                              : "neutral"
                      }
                    >
                      {r.status}
                    </Chip>
                  </td>
                  <td className="text-[12px] text-muted">{r.message}</td>
                  <td className="font-mono text-[11px]">{r.payload}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {batch.status !== "committed" ? (
            <form action={commitImportAction.bind(null, universityId)} className="space-y-3">
              <input type="hidden" name="batchId" value={batch.id} />
              {batch.kind === "csv_rooms" ? (
                <Field label="Building for these rooms" required>
                  <select name="buildingId" required>
                    {data.buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
              <Button type="submit">Commit rows that can be saved</Button>
            </form>
          ) : (
            <p className="text-[13px] text-muted">This batch is already committed. Original file text is kept.</p>
          )}
        </Panel>
      ) : null}
    </div>
  );
}
