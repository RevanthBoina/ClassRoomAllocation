import { createUniversityAction, loadSampleAction } from "@/server/actions";
import { listUniversities } from "@/server/universities";
import { Button, Field, PageHeader, Panel, Empty } from "@/components/ui";
import Link from "next/link";

export default async function HomePage() {
  const universities = await listUniversities();
  return (
    <div className="min-h-screen">
      <header className="flex h-12 items-center border-b border-line bg-surface px-6">
        <div className="text-[13px] font-medium text-navy">ClassRoomAllocation</div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-8">
        <PageHeader
          title="Universities"
          description="Open a university you already set up, create an empty one, or load a fictional sample campus to walk the full path."
        />

        {universities.length === 0 ? (
          <Empty title="No universities yet">
            Create one to start, or load the sample campus if you want data already in place.
          </Empty>
        ) : (
          <Panel className="mb-6 p-0">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Short name</th>
                  <th>Timezone</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {universities.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td className="font-mono text-[12px]">{u.shortName}</td>
                    <td className="text-muted">{u.timezone}</td>
                    <td className="text-right">
                      <Link href={`/u/${u.id}`} className="text-navy hover:underline">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <Panel>
            <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              Create a university
            </h2>
            <form action={createUniversityAction} className="space-y-3">
              <Field label="Official name" required>
                <input name="name" required placeholder="e.g. Riverside Institute of Technology" />
              </Field>
              <Field label="Short name" required hint="Shown in the header.">
                <input name="shortName" required maxLength={12} placeholder="RIT" />
              </Field>
              <Field label="Timezone">
                <input name="timezone" defaultValue="Asia/Kolkata" />
              </Field>
              <Field label="What you call a term">
                <input name="termLabel" defaultValue="Semester" />
              </Field>
              <Button type="submit">Create university</Button>
            </form>
          </Panel>
          <Panel>
            <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              Sample campus
            </h2>
            <p className="mb-3 text-[13px] text-muted">
              Loads Northfield University, a fictional computing department with rooms, teachers, a confirmed teaching
              pattern, and movement preferences. It is not copied from a live campus.
            </p>
            <form action={loadSampleAction}>
              <Button type="submit" variant="secondary">
                Load sample campus
              </Button>
            </form>
          </Panel>
        </div>
      </main>
    </div>
  );
}
