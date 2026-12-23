export const DAY_OPTIONS = [
  { id: "mon", label: "Monday" },
  { id: "tue", label: "Tuesday" },
  { id: "wed", label: "Wednesday" },
  { id: "thu", label: "Thursday" },
  { id: "fri", label: "Friday" },
  { id: "sat", label: "Saturday" },
  { id: "sun", label: "Sunday" },
] as const;

export type DayId = (typeof DAY_OPTIONS)[number]["id"];

export const DAY_LABEL: Record<string, string> = Object.fromEntries(
  DAY_OPTIONS.map((d) => [d.id, d.label]),
);

export function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export type BuiltPeriod = {
  index: number;
  name: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
};

export function buildPeriods(input: {
  dayStart: string;
  dayEnd: string;
  periodMinutes: number;
  lunchStart?: string | null;
  lunchEnd?: string | null;
}): BuiltPeriod[] {
  const start = parseMinutes(input.dayStart);
  const end = parseMinutes(input.dayEnd);
  const step = Math.max(5, input.periodMinutes || 60);
  const lunchStart = input.lunchStart ? parseMinutes(input.lunchStart) : null;
  const lunchEnd = input.lunchEnd ? parseMinutes(input.lunchEnd) : null;
  const periods: BuiltPeriod[] = [];
  let t = start;
  let i = 0;
  let teach = 0;
  while (t + step <= end + 0.001) {
    const slotEnd = t + step;
    const isBreak =
      lunchStart != null &&
      lunchEnd != null &&
      t < lunchEnd &&
      slotEnd > lunchStart;
    periods.push({
      index: i,
      name: isBreak ? "Break" : `P${teach + 1}`,
      startTime: formatMinutes(t),
      endTime: formatMinutes(slotEnd),
      isBreak,
    });
    if (!isBreak) teach += 1;
    i += 1;
    t = slotEnd;
  }
  return periods;
}

export function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function versionLabel(status: string) {
  switch (status) {
    case "draft":
      return "Draft";
    case "needs_review":
      return "Needs review";
    case "approved":
      return "Approved";
    case "published":
      return "Published";
    case "superseded":
      return "Superseded";
    default:
      return status;
  }
}

export function jobLabel(status: string) {
  switch (status) {
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "succeeded":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "infeasible":
      return "Infeasible";
    default:
      return status;
  }
}
