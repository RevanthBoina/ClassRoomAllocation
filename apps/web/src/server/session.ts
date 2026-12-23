import { eq, and } from "drizzle-orm";
import { db, id, now } from "./db";
import { users, memberships } from "./schema";

const OPERATOR_EMAIL = "operator@local";

export async function getOperator() {
  const existing = db.select().from(users).where(eq(users.email, OPERATOR_EMAIL)).get();
  if (existing) return existing;
  const row = {
    id: id(),
    email: OPERATOR_EMAIL,
    name: "Local operator",
    createdAt: now(),
  };
  db.insert(users).values(row).run();
  return row;
}

export async function requireMembership(universityId: string) {
  const user = await getOperator();
  const membership = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.userId, user.id), eq(memberships.universityId, universityId)))
    .get();
  if (!membership) {
    throw new Error("You do not have access to this university.");
  }
  return { user, membership };
}

export function canConfigure(role: string) {
  return role === "administrator" || role === "scheduler";
}

export function canApprove(role: string) {
  return role === "administrator" || role === "reviewer";
}

export function canPublish(role: string) {
  return role === "administrator";
}
