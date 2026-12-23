import { eq, and } from "drizzle-orm";
import { db, id, now } from "./db";
import { importBatches, importRecords, courses, faculty, rooms, buildings, floors } from "./schema";
import { requireMembership } from "./session";
import { audit } from "./audit";
import { parseCsv, rowsToObjects, hashText } from "@/lib/csv";

export type ImportKind = "rooms" | "faculty" | "courses";

export async function previewCsv(universityId: string, kind: ImportKind, filename: string, rawText: string) {
  const { user } = await requireMembership(universityId);
  const rows = parseCsv(rawText);
  if (rows.length < 2) throw new Error("The file has no data rows.");
  const objects = rowsToObjects(rows);
  const records = objects.map((payload, i) => classify(kind, payload, i));
  const batchId = id();
  db.insert(importBatches)
    .values({
      id: batchId,
      universityId,
      filename,
      kind: `csv_${kind}`,
      rawText,
      sourceHash: hashText(rawText),
      status: "preview",
      warnings: JSON.stringify(records.filter((r) => r.status !== "new").map((r) => r.message)),
      createdAt: now(),
    })
    .run();
  for (const r of records) {
    db.insert(importRecords)
      .values({
        id: id(),
        batchId,
        rowIndex: r.rowIndex,
        payload: JSON.stringify(r.payload),
        status: r.status,
        message: r.message,
      })
      .run();
  }
  await audit({
    universityId,
    userId: user.id,
    action: "import.preview",
    entity: "importBatch",
    entityId: batchId,
    detail: { kind, filename },
  });
  return getBatch(batchId)!;
}

function getBatch(batchId: string) {
  const batch = db.select().from(importBatches).where(eq(importBatches.id, batchId)).get();
  if (!batch) return null;
  return {
    ...batch,
    records: db.select().from(importRecords).where(eq(importRecords.batchId, batchId)).all(),
  };
}

function classify(kind: ImportKind, payload: Record<string, string>, index: number) {
  const rowIndex = index + 2;
  if (kind === "rooms") {
    if (!payload.code) return { rowIndex, payload, status: "incomplete", message: "Missing room code." };
    if (!payload.capacity) {
      return { rowIndex, payload, status: "incomplete", message: "Capacity blank — it will stay unknown, not guessed." };
    }
    return { rowIndex, payload, status: "new", message: null as string | null };
  }
  if (kind === "faculty") {
    if (!payload.staff_code && !payload.code) {
      return { rowIndex, payload, status: "incomplete", message: "Missing staff code." };
    }
    if (!payload.name) return { rowIndex, payload, status: "incomplete", message: "Missing name." };
    const raw = payload.name;
    if (raw.includes(",") && /\(.+\)/.test(raw)) {
      return {
        rowIndex,
        payload,
        status: "ambiguous",
        message:
          "Several names in one cell. Confirm whether they are co-teachers, alternatives, or separate groups before solving.",
      };
    }
    return { rowIndex, payload, status: "new", message: null };
  }
  if (!payload.code) return { rowIndex, payload, status: "incomplete", message: "Missing course code." };
  if (!payload.title && !payload.name) return { rowIndex, payload, status: "incomplete", message: "Missing title." };
  return {
    rowIndex,
    payload,
    status: "new",
    message: payload.ltp ? "LTP stored as text. Confirm hours before offering the course." : null,
  };
}

export async function commitImport(universityId: string, batchId: string, buildingId?: string) {
  const { user } = await requireMembership(universityId);
  const batch = getBatch(batchId);
  if (!batch || batch.universityId !== universityId) throw new Error("Import batch not found.");
  if (batch.status === "committed") return batch;

  const kind = batch.kind.replace("csv_", "") as ImportKind;
  for (const rec of batch.records) {
    if (rec.status === "incomplete") continue;
    const payload = JSON.parse(rec.payload) as Record<string, string>;
    try {
      if (kind === "courses") {
        const code = payload.code.trim().toUpperCase();
        const existing = db
          .select()
          .from(courses)
          .where(and(eq(courses.universityId, universityId), eq(courses.code, code)))
          .get();
        if (existing) {
          db.update(courses)
            .set({ title: (payload.title || payload.name).trim(), ltpRaw: payload.ltp || payload.ltp_raw || null })
            .where(eq(courses.id, existing.id))
            .run();
        } else {
          db.insert(courses)
            .values({
              id: id(),
              universityId,
              code,
              title: (payload.title || payload.name).trim(),
              credits: payload.credits ? Number(payload.credits) : null,
              ltpRaw: payload.ltp || payload.ltp_raw || null,
            })
            .run();
        }
      } else if (kind === "faculty") {
        const code = (payload.staff_code || payload.code).trim();
        const existing = db
          .select()
          .from(faculty)
          .where(and(eq(faculty.universityId, universityId), eq(faculty.staffCode, code)))
          .get();
        if (existing) {
          db.update(faculty).set({ name: payload.name.trim() }).where(eq(faculty.id, existing.id)).run();
        } else {
          db.insert(faculty)
            .values({ id: id(), universityId, staffCode: code, name: payload.name.trim() })
            .run();
        }
      } else if (kind === "rooms") {
        if (!buildingId) throw new Error("Choose a building before committing a room list.");
        const building = db
          .select()
          .from(buildings)
          .where(and(eq(buildings.id, buildingId), eq(buildings.universityId, universityId)))
          .get();
        if (!building) throw new Error("Building not found.");
        const floor = db.select().from(floors).where(eq(floors.buildingId, building.id)).get();
        if (!floor) throw new Error("Building has no floor.");
        const code = payload.code.trim().toUpperCase();
        const capacity = payload.capacity ? Number(payload.capacity) : null;
        const existing = db
          .select()
          .from(rooms)
          .where(and(eq(rooms.universityId, universityId), eq(rooms.code, code)))
          .get();
        if (existing) {
          db.update(rooms)
            .set({
              name: payload.name || code,
              roomType: payload.type || payload.room_type || null,
              capacity,
              capacityVerified: capacity != null,
            })
            .where(eq(rooms.id, existing.id))
            .run();
        } else {
          db.insert(rooms)
            .values({
              id: id(),
              universityId,
              floorId: floor.id,
              code,
              name: payload.name || code,
              sourceCode: payload.code,
              roomType: payload.type || payload.room_type || null,
              capacity,
              capacityVerified: capacity != null,
              features: JSON.stringify(payload.features ? payload.features.split("|") : []),
            })
            .run();
        }
      }
    } catch (err) {
      db.update(importRecords)
        .set({ status: "incomplete", message: err instanceof Error ? err.message : "Could not save row." })
        .where(eq(importRecords.id, rec.id))
        .run();
    }
  }

  db.update(importBatches).set({ status: "committed" }).where(eq(importBatches.id, batchId)).run();
  await audit({
    universityId,
    userId: user.id,
    action: "import.commit",
    entity: "importBatch",
    entityId: batchId,
  });
  return getBatch(batchId)!;
}

export function getImportBatch(universityId: string, batchId: string) {
  const batch = getBatch(batchId);
  if (!batch || batch.universityId !== universityId) return null;
  return batch;
}
