import { loadWorkspace } from "@/server/workspace";
import { listRules } from "@/server/rules";
import { RULE_OPERATORS } from "@/server/rules-seed";
import { addCategoryAction, addRuleAction, activateRuleAction, archiveRuleAction } from "@/server/actions";
import { Button, Chip, Field, PageHeader, Panel, SectionTitle } from "@/components/ui";
import { FormGrid } from "@/components/shell";
import { HARD_COPY, SOFT_COPY } from "@/server/rules";

export default async function RulesPage({ params }: { params: Promise<{ universityId: string }> }) {
  const { universityId } = await params;
  await loadWorkspace(universityId);
  const { categories, rules } = await listRules(universityId);

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Rules"
        title="Rules and preferences"
        description="Hard constraints must hold or the timetable is invalid. Soft preferences are tried, then dropped if they fight a hard rule."
      />

      <Panel>
        <SectionTitle>Categories</SectionTitle>
        <ul className="mb-3 text-[13px]">
          {categories.map((c) => (
            <li key={c.id}>{c.name}</li>
          ))}
        </ul>
        <form action={addCategoryAction.bind(null, universityId)} className="flex max-w-md items-end gap-2">
          <Field label="New category">
            <input name="name" required placeholder="Movement" />
          </Field>
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      </Panel>

      <Panel>
        <SectionTitle>Add a rule</SectionTitle>
        <p className="mb-3 text-[12px] text-muted">
          AI drafting is not configured on this server. Build the rule from a supported type. An unsupported request is
          stored as inactive and is never sent to the engine.
        </p>
        <form action={addRuleAction.bind(null, universityId)} className="space-y-3">
          <FormGrid>
            <Field label="Name" required>
              <input name="name" required />
            </Field>
            <Field label="Type">
              <select name="operator">
                {RULE_OPERATORS.map((o) => (
                  <option key={o.operator} value={o.operator}>
                    {o.label} ({o.classification}
                    {o.supported ? "" : ", not in engine"})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Hard or soft">
              <select name="classification" defaultValue="soft">
                <option value="hard">Hard constraint</option>
                <option value="soft">Soft preference</option>
              </select>
            </Field>
            <Field label="Category">
              <select name="categoryId">
                <option value="">—</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Soft priority (1 high – 5 low)">
              <input type="number" name="priority" min={1} max={5} defaultValue={3} />
            </Field>
          </FormGrid>
          <Field label="What it means">
            <textarea name="description" rows={2} required />
          </Field>
          <p className="text-[12px] text-muted">
            {HARD_COPY} {SOFT_COPY}
          </p>
          <Button type="submit">Save as draft / ready</Button>
        </form>
      </Panel>

      <Panel className="p-0">
        <table>
          <thead>
            <tr>
              <th>Rule</th>
              <th>Category</th>
              <th>Kind</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id}>
                <td>
                  <div>{r.name}</div>
                  <div className="text-[12px] text-muted">{r.description}</div>
                </td>
                <td>{r.category?.name ?? "—"}</td>
                <td>
                  <Chip tone={r.classification === "hard" ? "navy" : "neutral"}>
                    {r.classification === "hard" ? "Hard" : `Soft · p${r.priority}`}
                  </Chip>
                </td>
                <td>
                  <Chip
                    tone={r.status === "active" ? "ok" : r.status === "unsupported" ? "warn" : "neutral"}
                  >
                    {r.status}
                  </Chip>
                </td>
                <td className="whitespace-nowrap">
                  {r.status !== "active" && r.status !== "unsupported" && r.status !== "archived" ? (
                    <form action={activateRuleAction.bind(null, universityId, r.id)}>
                      <Button type="submit" variant="quiet">
                        Activate
                      </Button>
                    </form>
                  ) : null}
                  {r.status === "active" ? (
                    <form action={archiveRuleAction.bind(null, universityId, r.id)}>
                      <Button type="submit" variant="quiet">
                        Archive
                      </Button>
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
