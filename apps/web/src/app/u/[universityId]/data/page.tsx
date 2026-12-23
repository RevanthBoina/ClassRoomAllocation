import Link from "next/link";
import { loadWorkspace } from "@/server/workspace";
import { listData } from "@/server/data";
import { listCohorts } from "@/server/academic";
import {
  addBuildingAction,
  addRoomAction,
  addFacultyAction,
  addCourseAction,
  addOfferingAction,
  addReservationAction,
  addTravelAction,
} from "@/server/actions";
import { Button, Chip, Field, PageHeader, Panel, SectionTitle } from "@/components/ui";
import { FormGrid } from "@/components/shell";
import { DAY_OPTIONS } from "@/lib/time";

const TABS = [
  { id: "groups", label: "Groups" },
  { id: "courses", label: "Courses" },
  { id: "faculty", label: "Teachers" },
  { id: "rooms", label: "Rooms" },
  { id: "reservations", label: "Bookings" },
] as const;

export default async function DataPage({
  params,
  searchParams,
}: {
  params: Promise<{ universityId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { universityId } = await params;
  const { tab = "courses" } = await searchParams;
  const ws = await loadWorkspace(universityId);
  const { uni, activeTerm } = ws;
  const data = await listData(universityId);
  const cohorts = await listCohorts(universityId, activeTerm?.id);
  const groups = cohorts.flatMap((c) => c.sections.flatMap((s) => s.groups.map((g) => ({ ...g, cohort: c.name }))));

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Data"
        title="People, rooms and courses"
        description="Enter records by hand, or import a CSV. Unknown capacity, floor or walking time stay unknown."
        action={
          <Link href={`/u/${universityId}/data/import`}>
            <Button variant="secondary">Import CSV</Button>
          </Link>
        }
      />

      <div className="flex flex-wrap gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/u/${universityId}/data?tab=${t.id}`}
            className={`px-3 py-2 text-[13px] ${tab === t.id ? "border-b-2 border-navy font-medium" : "text-muted"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "rooms" ? (
        <div className="space-y-4">
          <Panel>
            <SectionTitle>Buildings</SectionTitle>
            <form action={addBuildingAction.bind(null, universityId)}>
              <FormGrid>
                <Field label="Campus">
                  <select name="campusId" required defaultValue={uni.campuses[0]?.id ?? ""}>
                    {uni.campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Building name" required>
                  <input name="name" required placeholder="East block" />
                </Field>
                <Field label="Code" required hint="Source prefixes stay as aliases until you confirm them.">
                  <input name="code" required placeholder="E" />
                </Field>
                <div className="flex items-end">
                  <Button type="submit" disabled={!uni.campuses.length}>
                    Add building
                  </Button>
                </div>
              </FormGrid>
            </form>
          </Panel>
          <Panel>
            <SectionTitle>Rooms</SectionTitle>
            <form action={addRoomAction.bind(null, universityId)} className="mb-4">
              <FormGrid>
                <Field label="Building">
                  <select name="buildingId" required defaultValue={data.buildings[0]?.id ?? ""}>
                    {data.buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Code" required>
                  <input name="code" required placeholder="E101" />
                </Field>
                <Field label="Name">
                  <input name="name" placeholder="Lecture E101" />
                </Field>
                <Field label="Type">
                  <select name="roomType" defaultValue="classroom">
                    <option value="classroom">Classroom</option>
                    <option value="lab">Laboratory</option>
                    <option value="seminar">Seminar</option>
                    <option value="">Unknown</option>
                  </select>
                </Field>
                <Field label="Capacity" hint="Leave blank if unknown. Blank is not treated as enough space.">
                  <input type="number" name="capacity" min={1} />
                </Field>
                <label className="flex items-center gap-2 pt-6 text-[13px]">
                  <input type="checkbox" name="capacityVerified" /> Capacity confirmed
                </label>
                <div className="flex items-end">
                  <Button type="submit" disabled={!data.buildings.length}>
                    Add room
                  </Button>
                </div>
              </FormGrid>
            </form>
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Building</th>
                  <th>Type</th>
                  <th>Capacity</th>
                </tr>
              </thead>
              <tbody>
                {data.rooms.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-[12px]">{r.code}</td>
                    <td>{r.floor.building.name}</td>
                    <td>{r.roomType ?? "Unknown"}</td>
                    <td>
                      {r.capacity == null ? (
                        <Chip tone="warn">Unknown</Chip>
                      ) : (
                        <>
                          {r.capacity} {r.capacityVerified ? "" : <Chip tone="warn">unverified</Chip>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel>
            <SectionTitle>Walking time between buildings</SectionTitle>
            <p className="mb-3 text-[12px] text-muted">
              Only recorded times are used. Stairs, corridors and congestion are not modelled.
            </p>
            <form action={addTravelAction.bind(null, universityId)}>
              <FormGrid>
                <Field label="From">
                  <select name="fromBuildingId" required>
                    {data.buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="To">
                  <select name="toBuildingId" required>
                    {data.buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Minutes">
                  <input type="number" name="minutes" min={0} required />
                </Field>
                <div className="flex items-end">
                  <Button type="submit" disabled={data.buildings.length < 2}>
                    Add walking time
                  </Button>
                </div>
              </FormGrid>
            </form>
            {data.travel.length ? (
              <ul className="mt-3 text-[13px]">
                {data.travel.map((t) => {
                  const from = data.buildings.find((b) => b.id === t.fromBuildingId);
                  const to = data.buildings.find((b) => b.id === t.toBuildingId);
                  return (
                    <li key={t.id}>
                      {from?.name} → {to?.name}: {t.minutes} min
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Panel>
        </div>
      ) : null}

      {tab === "faculty" ? (
        <Panel>
          <SectionTitle>Teachers</SectionTitle>
          <form action={addFacultyAction.bind(null, universityId)} className="mb-4">
            <FormGrid>
              <Field label="Staff code" required>
                <input name="staffCode" required placeholder="F101" />
              </Field>
              <Field label="Name" required>
                <input name="name" required />
              </Field>
              <Field label={uni.departmentLabel}>
                <select name="departmentId" defaultValue="">
                  <option value="">—</option>
                  {uni.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Email">
                <input type="email" name="email" />
              </Field>
              <div className="flex items-end">
                <Button type="submit">Add teacher</Button>
              </div>
            </FormGrid>
          </form>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>{uni.departmentLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.faculty.map((f) => (
                <tr key={f.id}>
                  <td className="font-mono text-[12px]">{f.staffCode}</td>
                  <td>{f.name}</td>
                  <td>{f.department?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      ) : null}

      {tab === "courses" ? (
        <div className="space-y-4">
          <Panel>
            <SectionTitle>Course catalogue</SectionTitle>
            <form action={addCourseAction.bind(null, universityId)} className="mb-4">
              <FormGrid>
                <Field label="Code" required>
                  <input name="code" required placeholder="CS301" />
                </Field>
                <Field label="Title" required>
                  <input name="title" required />
                </Field>
                <Field label="Credits">
                  <input type="number" name="credits" step="0.5" />
                </Field>
                <Field label="LTP as printed" hint="Stored as text. Not interpreted until you confirm hours below.">
                  <input name="ltpRaw" placeholder="3-0-1-4" />
                </Field>
                <div className="flex items-end">
                  <Button type="submit">Add course</Button>
                </div>
              </FormGrid>
            </form>
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Title</th>
                  <th>LTP</th>
                </tr>
              </thead>
              <tbody>
                {data.courses.map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono text-[12px]">{c.code}</td>
                    <td>{c.title}</td>
                    <td className="font-mono text-[12px]">{c.ltpRaw ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel>
            <SectionTitle>Offer this term</SectionTitle>
            <p className="mb-3 text-[12px] text-muted">
              Tick “pattern confirmed” after you have set theory and practical hours yourself. A printed LTP string is
              never enough on its own.
            </p>
            <form action={addOfferingAction.bind(null, universityId)}>
              <input type="hidden" name="termId" value={activeTerm?.id ?? ""} />
              <FormGrid>
                <Field label="Course">
                  <select name="courseId" required>
                    {data.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Student group">
                  <select name="groupId" required>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.size})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Teacher">
                  <select name="facultyId">
                    <option value="">Assign later</option>
                    {data.faculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Theory hours">
                  <input type="number" name="theoryHours" min={0} defaultValue={3} />
                </Field>
                <Field label="Practical hours">
                  <input type="number" name="practicalHours" min={0} defaultValue={0} />
                </Field>
                <Field label="Max continuous practical">
                  <input type="number" name="maxPracticalBlock" min={1} defaultValue={2} />
                </Field>
                <label className="flex items-center gap-2 pt-6 text-[13px]">
                  <input type="checkbox" name="requiredLab" /> Practical needs a laboratory
                </label>
                <label className="flex items-center gap-2 pt-6 text-[13px]">
                  <input type="checkbox" name="sessionRuleConfirmed" /> Pattern confirmed
                </label>
                <div className="flex items-end">
                  <Button type="submit" disabled={!activeTerm || !data.courses.length || !groups.length}>
                    Offer course
                  </Button>
                </div>
              </FormGrid>
            </form>
            <table className="mt-4">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Group</th>
                  <th>Teacher</th>
                  <th>Sessions</th>
                  <th>Pattern</th>
                </tr>
              </thead>
              <tbody>
                {data.offerings
                  .filter((o) => !activeTerm || o.termId === activeTerm.id)
                  .map((o) => (
                    <tr key={o.id}>
                      <td>
                        {o.course.code}
                        {o.ltpRaw ? <div className="font-mono text-[11px] text-muted">{o.ltpRaw}</div> : null}
                      </td>
                      <td>{o.enrollments.map((e) => e.group.name).join(", ") || "—"}</td>
                      <td>
                        {o.assignments.length
                          ? o.assignments.map((a) => (
                              <div key={a.id}>
                                {a.faculty.name}{" "}
                                {a.confirmed ? null : <Chip tone="warn">unresolved</Chip>}
                              </div>
                            ))
                          : "—"}
                      </td>
                      <td>{o.requirements.length}</td>
                      <td>
                        {o.sessionRuleConfirmed ? (
                          <Chip tone="ok">Confirmed</Chip>
                        ) : (
                          <Chip tone="bad">Not confirmed</Chip>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Panel>
        </div>
      ) : null}

      {tab === "groups" ? (
        <Panel>
          <SectionTitle>Student groups this term</SectionTitle>
          {groups.length ? (
            <table>
              <thead>
                <tr>
                  <th>Group</th>
                  <th>Cohort</th>
                  <th>Kind</th>
                  <th>Size</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id}>
                    <td>{g.name}</td>
                    <td>{g.cohort}</td>
                    <td>{g.kind}</td>
                    <td>{g.size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-[13px] text-muted">Add a cohort under Academic setup first.</p>
          )}
        </Panel>
      ) : null}

      {tab === "reservations" ? (
        <Panel>
          <SectionTitle>Current bookings</SectionTitle>
          <p className="mb-3 text-[12px] text-muted">
            Only bookings marked current block a room or teacher. Historical timetables are not treated as live
            availability.
          </p>
          <form action={addReservationAction.bind(null, universityId)} className="mb-4">
            <input type="hidden" name="termId" value={activeTerm?.id ?? ""} />
            <FormGrid>
              <Field label="Title" required>
                <input name="title" required placeholder="University exam" />
              </Field>
              <Field label="Day">
                <select name="day" defaultValue="mon">
                  {DAY_OPTIONS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Starts">
                <input type="time" name="startTime" defaultValue="09:00" />
              </Field>
              <Field label="Ends">
                <input type="time" name="endTime" defaultValue="11:00" />
              </Field>
              <Field label="Room">
                <select name="roomId" defaultValue="">
                  <option value="">—</option>
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Teacher">
                <select name="facultyId" defaultValue="">
                  <option value="">—</option>
                  {data.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="flex items-end">
                <Button type="submit" disabled={!activeTerm}>
                  Add booking
                </Button>
              </div>
            </FormGrid>
          </form>
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>When</th>
                <th>Room</th>
                <th>Teacher</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {data.reservations
                .filter((r) => !activeTerm || r.termId === activeTerm.id)
                .map((r) => (
                  <tr key={r.id}>
                    <td>{r.title}</td>
                    <td className="font-mono text-[12px]">
                      {r.day} {r.startTime}–{r.endTime}
                    </td>
                    <td>{r.room?.code ?? "—"}</td>
                    <td>{r.faculty?.name ?? "—"}</td>
                    <td>{r.source}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Panel>
      ) : null}
    </div>
  );
}
