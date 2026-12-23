import { loadWorkspace } from "@/server/workspace";
import { listCohorts } from "@/server/academic";
import {
  addCampusAction,
  addDepartmentAction,
  addYearAction,
  addTermAction,
  addProgrammeAction,
  addCohortAction,
  updateUniversityAction,
  updateTermCalendarAction,
} from "@/server/actions";
import { Button, Field, PageHeader, Panel, SectionTitle } from "@/components/ui";
import { FormGrid } from "@/components/shell";
import { DAY_OPTIONS, DAY_LABEL, parseJson } from "@/lib/time";

export default async function AcademicPage({ params }: { params: Promise<{ universityId: string }> }) {
  const { universityId } = await params;
  const ws = await loadWorkspace(universityId);
  const { uni, activeTerm } = ws;
  const cohorts = await listCohorts(universityId, activeTerm?.id);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Academic setup"
        title="Calendar and programmes"
        description="Identity, campus, teaching week, then the programmes and sections for this term. Saved as you go."
      />

      <Panel>
        <SectionTitle>University identity</SectionTitle>
        <form action={updateUniversityAction.bind(null, universityId)} className="space-y-3">
          <FormGrid>
            <Field label="Official name" required>
              <input name="name" defaultValue={uni.name} required />
            </Field>
            <Field label="Short name" required>
              <input name="shortName" defaultValue={uni.shortName} required />
            </Field>
            <Field label="Timezone">
              <input name="timezone" defaultValue={uni.timezone} />
            </Field>
            <Field label="Word for a term">
              <input name="termLabel" defaultValue={uni.termLabel} />
            </Field>
            <Field label="Word for a department">
              <input name="departmentLabel" defaultValue={uni.departmentLabel} />
            </Field>
            <Field label="Word for a section">
              <input name="sectionLabel" defaultValue={uni.sectionLabel} />
            </Field>
          </FormGrid>
          <Button type="submit">Save identity</Button>
        </form>
      </Panel>

      <Panel>
        <SectionTitle>Campuses and {uni.departmentLabel.toLowerCase()}s</SectionTitle>
        {uni.campuses.length ? (
          <ul className="mb-4 text-[13px]">
            {uni.campuses.map((c) => (
              <li key={c.id}>
                <span className="font-mono text-[12px]">{c.code}</span> · {c.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-[13px] text-muted">None yet. One campus is enough to start.</p>
        )}
        <form action={addCampusAction.bind(null, universityId)} className="mb-4">
          <FormGrid>
            <Field label="Campus name" required>
              <input name="name" required placeholder="Main campus" />
            </Field>
            <Field label="Code" required>
              <input name="code" required placeholder="MAIN" />
            </Field>
            <div className="flex items-end">
              <Button type="submit">Add campus</Button>
            </div>
          </FormGrid>
        </form>
        <form action={addDepartmentAction.bind(null, universityId)}>
          <FormGrid>
            <Field label={`${uni.departmentLabel} name`} required>
              <input name="name" required placeholder="Computing" />
            </Field>
            <Field label="Code" required>
              <input name="code" required placeholder="CSE" />
            </Field>
            <Field label="Campus">
              <select name="campusId" defaultValue={uni.campuses[0]?.id ?? ""}>
                <option value="">—</option>
                {uni.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex items-end">
              <Button type="submit">Add {uni.departmentLabel.toLowerCase()}</Button>
            </div>
          </FormGrid>
        </form>
        {uni.departments.length ? (
          <ul className="mt-3 text-[13px]">
            {uni.departments.map((d) => (
              <li key={d.id}>
                <span className="font-mono text-[12px]">{d.code}</span> · {d.name}
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <Panel>
        <SectionTitle>Academic year and {uni.termLabel.toLowerCase()}</SectionTitle>
        <form action={addYearAction.bind(null, universityId)} className="mb-4">
          <FormGrid>
            <Field label="Year name" required hint="Example: 2025-26">
              <input name="name" required placeholder="2025-26" />
            </Field>
            <Field label="Starts">
              <input type="date" name="startsOn" />
            </Field>
            <Field label="Ends">
              <input type="date" name="endsOn" />
            </Field>
            <div className="flex items-end">
              <Button type="submit">Add year</Button>
            </div>
          </FormGrid>
        </form>

        <form action={addTermAction.bind(null, universityId)} className="space-y-3 border-t border-line pt-4">
          <FormGrid>
            <Field label="Year" required>
              <select name="academicYearId" required defaultValue={uni.academicYears[0]?.id ?? ""}>
                <option value="" disabled>
                  Select year
                </option>
                {uni.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${uni.termLabel} name`} required>
              <input name="name" required placeholder="Odd semester" />
            </Field>
            <Field label="Code" required>
              <input name="code" required placeholder="ODD25" />
            </Field>
            <Field label="Timezone">
              <input name="timezone" defaultValue={uni.timezone} />
            </Field>
            <Field label="Day starts">
              <input type="time" name="dayStart" defaultValue="09:00" />
            </Field>
            <Field label="Day ends">
              <input type="time" name="dayEnd" defaultValue="17:00" />
            </Field>
            <Field label="Period length (minutes)">
              <input type="number" name="periodMinutes" defaultValue={60} min={15} />
            </Field>
            <Field label="Lunch starts" hint="Leave blank if none.">
              <input type="time" name="lunchStart" defaultValue="12:00" />
            </Field>
            <Field label="Lunch ends">
              <input type="time" name="lunchEnd" defaultValue="13:00" />
            </Field>
          </FormGrid>
          <div>
            <div className="mb-1 text-[12px] text-muted">Working days</div>
            <div className="flex flex-wrap gap-3 text-[13px]">
              {DAY_OPTIONS.map((d) => (
                <label key={d.id} className="flex items-center gap-1">
                  <input type="checkbox" name="workingDays" value={d.id} defaultChecked={["mon", "tue", "wed", "thu", "fri"].includes(d.id)} />
                  {d.label}
                </label>
              ))}
            </div>
          </div>
          <p className="text-[12px] text-muted">
            These values are a starting calendar, not a hidden campus default. Periods are built from the times you save.
          </p>
          <Button type="submit" disabled={!uni.academicYears.length}>
            Add {uni.termLabel.toLowerCase()}
          </Button>
        </form>

        {activeTerm ? (
          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-2 text-[13px]">
              Active: {activeTerm.academicYear.name} · {activeTerm.name} ·{" "}
              {parseJson<string[]>(activeTerm.workingDays, []).map((d) => DAY_LABEL[d] ?? d).join(", ")}
            </div>
            <table>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Start</th>
                  <th>End</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {activeTerm.periods.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="font-mono text-[12px]">{p.startTime}</td>
                    <td className="font-mono text-[12px]">{p.endTime}</td>
                    <td>{p.isBreak ? "Break" : "Teaching"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form action={updateTermCalendarAction.bind(null, universityId, activeTerm.id)} className="mt-3 space-y-3">
              <FormGrid>
                <Field label="Day starts">
                  <input type="time" name="dayStart" defaultValue={activeTerm.dayStart} />
                </Field>
                <Field label="Day ends">
                  <input type="time" name="dayEnd" defaultValue={activeTerm.dayEnd} />
                </Field>
                <Field label="Period length">
                  <input type="number" name="periodMinutes" defaultValue={activeTerm.periodMinutes} />
                </Field>
                <Field label="Lunch starts">
                  <input type="time" name="lunchStart" defaultValue={activeTerm.lunchStart ?? ""} />
                </Field>
                <Field label="Lunch ends">
                  <input type="time" name="lunchEnd" defaultValue={activeTerm.lunchEnd ?? ""} />
                </Field>
                <Field label="Timezone">
                  <input name="timezone" defaultValue={activeTerm.timezone} />
                </Field>
              </FormGrid>
              <div className="flex flex-wrap gap-3 text-[13px]">
                {DAY_OPTIONS.map((d) => (
                  <label key={d.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      name="workingDays"
                      value={d.id}
                      defaultChecked={parseJson<string[]>(activeTerm.workingDays, []).includes(d.id)}
                    />
                    {d.label}
                  </label>
                ))}
              </div>
              <Button type="submit" variant="secondary">
                Rebuild periods
              </Button>
            </form>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <SectionTitle>Programmes and student groups</SectionTitle>
        <form action={addProgrammeAction.bind(null, universityId)} className="mb-4">
          <FormGrid>
            <Field label="Programme name" required>
              <input name="name" required placeholder="B.Tech Computer Science" />
            </Field>
            <Field label="Code" required>
              <input name="code" required placeholder="BT-CSE" />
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
            <div className="flex items-end">
              <Button type="submit">Add programme</Button>
            </div>
          </FormGrid>
        </form>
        <form action={addCohortAction.bind(null, universityId)}>
          <FormGrid>
            <Field label={uni.termLabel}>
              <select name="termId" defaultValue={activeTerm?.id ?? ""} required>
                {uni.terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Programme">
              <select name="programmeId" required defaultValue={uni.programmes[0]?.id ?? ""}>
                {uni.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cohort name" required>
              <input name="name" required placeholder="CSE 2024" />
            </Field>
            <Field label="Admission year">
              <input type="number" name="admissionYear" defaultValue={2024} />
            </Field>
            <Field label={`${uni.sectionLabel} name`}>
              <input name="sectionName" defaultValue="A" />
            </Field>
            <Field label="Headcount" hint="Used as the minimum size a room must hold. Not used to invent room capacity.">
              <input type="number" name="sectionSize" defaultValue={40} min={1} />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={!uni.programmes.length || !uni.terms.length}>
                Add cohort
              </Button>
            </div>
          </FormGrid>
        </form>
        {cohorts.length ? (
          <table className="mt-4">
            <thead>
              <tr>
                <th>Cohort</th>
                <th>Programme</th>
                <th>{uni.sectionLabel}</th>
                <th>Size</th>
              </tr>
            </thead>
            <tbody>
              {cohorts.map((c) =>
                c.sections.map((s) => (
                  <tr key={s.id}>
                    <td>{c.name}</td>
                    <td>
                      {c.programme.code}
                      {c.specialization ? ` · ${c.specialization.name}` : ""}
                    </td>
                    <td>{s.name}</td>
                    <td>{s.size}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-[13px] text-muted">No cohorts in this term yet.</p>
        )}
      </Panel>
    </div>
  );
}
