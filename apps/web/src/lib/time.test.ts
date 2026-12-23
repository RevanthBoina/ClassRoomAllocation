import assert from "node:assert/strict";
import test from "node:test";
import { buildPeriods, parseMinutes } from "./time";
import { parseCsv, rowsToObjects } from "./csv";

test("buildPeriods inserts a lunch break and does not invent extra hours", () => {
  const periods = buildPeriods({
    dayStart: "09:00",
    dayEnd: "17:00",
    periodMinutes: 60,
    lunchStart: "12:00",
    lunchEnd: "13:00",
  });
  assert.equal(periods.length, 8);
  const brk = periods.find((p) => p.isBreak);
  assert.ok(brk);
  assert.equal(brk?.startTime, "12:00");
  assert.equal(periods.filter((p) => !p.isBreak).length, 7);
});

test("parseMinutes", () => {
  assert.equal(parseMinutes("09:30"), 570);
});

test("csv parser keeps a quoted comma", () => {
  const rows = parseCsv('code,title\nCS301,"OS, labs"\n');
  const objects = rowsToObjects(rows);
  assert.equal(objects[0].title, "OS, labs");
});
