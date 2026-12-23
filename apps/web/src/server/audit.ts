import { db, id, now } from "./db";
import { auditEvents } from "./schema";

export async function audit(input: {
  universityId: string;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  detail?: unknown;
}) {
  db.insert(auditEvents)
    .values({
      id: id(),
      universityId: input.universityId,
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      detail: JSON.stringify(input.detail ?? {}),
      createdAt: now(),
    })
    .run();
}
