import { eq, and } from "drizzle-orm";
import { db, id } from "./db";
import { ruleCategories, rules } from "./schema";
import { requireMembership } from "./session";
import { audit } from "./audit";
import { RULE_OPERATORS } from "./rules-seed";

export function operatorMeta(operator: string) {
  return RULE_OPERATORS.find((o) => o.operator === operator);
}

export async function listRules(universityId: string) {
  await requireMembership(universityId);
  const categories = db
    .select()
    .from(ruleCategories)
    .where(and(eq(ruleCategories.universityId, universityId), eq(ruleCategories.archived, false)))
    .all()
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const ruleRows = db.select().from(rules).where(eq(rules.universityId, universityId)).all();
  return {
    categories,
    rules: ruleRows
      .map((r) => ({ ...r, category: categories.find((c) => c.id === r.categoryId) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function addCategory(universityId: string, name: string) {
  const { user } = await requireMembership(universityId);
  const count = db.select().from(ruleCategories).where(eq(ruleCategories.universityId, universityId)).all().length;
  const row = { id: id(), universityId, name: name.trim(), sortOrder: count, archived: false };
  db.insert(ruleCategories).values(row).run();
  await audit({ universityId, userId: user.id, action: "ruleCategory.create", entity: "ruleCategory", entityId: row.id });
  return row;
}

export async function addRule(
  universityId: string,
  input: {
    name: string;
    description: string;
    operator: string;
    classification: "hard" | "soft";
    categoryId?: string;
    priority?: number;
    assumptions?: string;
  },
) {
  const { user } = await requireMembership(universityId);
  const meta = operatorMeta(input.operator);
  const supported = Boolean(meta?.supported);
  if (meta && meta.classification === "hard" && input.classification === "soft") {
    throw new Error("This rule type is a hard constraint in the scheduling engine. It cannot be saved as a preference.");
  }
  const row = {
    id: id(),
    universityId,
    categoryId: input.categoryId || null,
    name: input.name.trim(),
    description: input.description.trim(),
    operator: input.operator,
    classification: input.classification,
    priority: input.priority ?? 3,
    status: supported ? "ready" : "unsupported",
    assumptions: input.assumptions || null,
    createdBy: user.id,
  };
  db.insert(rules).values(row).run();
  await audit({ universityId, userId: user.id, action: "rule.create", entity: "rule", entityId: row.id });
  return row;
}

export async function setRuleStatus(universityId: string, ruleId: string, status: string) {
  const { user } = await requireMembership(universityId);
  const rule = db.select().from(rules).where(and(eq(rules.id, ruleId), eq(rules.universityId, universityId))).get();
  if (!rule) throw new Error("Rule not found.");
  if (rule.status === "unsupported" && status === "active") {
    throw new Error("This requirement is not supported by the scheduling engine yet.");
  }
  db.update(rules).set({ status }).where(eq(rules.id, ruleId)).run();
  await audit({
    universityId,
    userId: user.id,
    action: "rule.status",
    entity: "rule",
    entityId: ruleId,
    detail: { status },
  });
  return db.select().from(rules).where(eq(rules.id, ruleId)).get()!;
}

export const HARD_COPY =
  "Must be satisfied. A timetable that breaks this rule is not valid and cannot be published.";
export const SOFT_COPY =
  "The solver tries to satisfy this. It may be missed when hard constraints or higher-priority preferences take precedence.";
