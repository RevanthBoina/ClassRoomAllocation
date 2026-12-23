"use client";

import { useMemo, useState } from "react";
import { DAY_LABEL } from "@/lib/time";

export type GridMeeting = {
  id: string;
  day: string;
  periodIndex: number;
  durationHours: number;
  startTime: string;
  endTime: string;
  courseCode: string;
  courseTitle: string;
  groupName: string;
  facultyName: string;
  roomCode: string;
  buildingName: string;
  delivery: string;
  requirementId: string;
};

export type GridPeriod = { index: number; name: string; startTime: string; endTime: string; isBreak: boolean };

export function TimetableGrid({
  days,
  periods,
  meetings,
}: {
  days: string[];
  periods: GridPeriod[];
  meetings: GridMeeting[];
}) {
  const [view, setView] = useState<"group" | "faculty" | "room">("group");
  const [selected, setSelected] = useState<GridMeeting | null>(null);

  const lanes = useMemo(() => {
    const key =
      view === "group" ? (m: GridMeeting) => m.groupName : view === "faculty" ? (m: GridMeeting) => m.facultyName : (m: GridMeeting) => m.roomCode;
    const map = new Map<string, GridMeeting[]>();
    for (const m of meetings) {
      const k = key(m) || "—";
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(m);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [meetings, view]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-muted">View</span>
        {(["group", "faculty", "room"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`border px-2 py-1 ${view === v ? "border-navy bg-navy text-white" : "border-line bg-surface"}`}
          >
            {v === "group" ? "Student group" : v === "faculty" ? "Teacher" : "Room"}
          </button>
        ))}
      </div>

      <div className="overflow-auto border border-line bg-surface">
        {lanes.map(([lane, items]) => (
          <div key={lane} className="border-b border-line last:border-b-0">
            <div className="bg-wash px-2 py-1 text-[12px] font-medium">{lane}</div>
            <table className="tt-grid">
              <thead>
                <tr>
                  <th className="w-24">Period</th>
                  {days.map((d) => (
                    <th key={d}>{DAY_LABEL[d] ?? d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p.index}>
                    <td className="whitespace-nowrap font-mono text-[11px]">
                      {p.name}
                      <div className="text-muted">
                        {p.startTime}–{p.endTime}
                      </div>
                    </td>
                    {days.map((d) => {
                      const cell = items.filter((m) => m.day === d && m.periodIndex === p.index);
                      const cont = items.filter(
                        (m) => m.day === d && m.periodIndex < p.index && m.periodIndex + m.durationHours > p.index,
                      );
                      if (cont.length) {
                        return (
                          <td key={d} className="bg-wash text-[11px] text-muted">
                            (cont.)
                          </td>
                        );
                      }
                      return (
                        <td key={d}>
                          {p.isBreak ? (
                            <span className="text-[11px] text-muted">Break</span>
                          ) : (
                            cell.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setSelected(m)}
                                className="mb-1 block w-full border border-line bg-wash px-1 py-0.5 text-left text-[12px] hover:border-navy"
                              >
                                <div className="font-medium">{m.courseCode}</div>
                                <div className="font-mono text-[11px] text-muted">
                                  {view === "room" ? m.groupName : m.roomCode}
                                  {view !== "faculty" ? ` · ${m.facultyName}` : ` · ${m.groupName}`}
                                </div>
                              </button>
                            ))
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {selected ? (
        <aside className="border border-line bg-surface p-3 text-[13px]">
          <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Meeting</div>
          <dl className="grid gap-1 sm:grid-cols-2">
            <div>
              <dt className="text-muted">Course</dt>
              <dd>
                {selected.courseCode} · {selected.courseTitle}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Session</dt>
              <dd>
                {selected.delivery} · {selected.startTime}–{selected.endTime}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Group</dt>
              <dd>{selected.groupName}</dd>
            </div>
            <div>
              <dt className="text-muted">Teacher</dt>
              <dd>{selected.facultyName}</dd>
            </div>
            <div>
              <dt className="text-muted">Room</dt>
              <dd>
                {selected.roomCode} · {selected.buildingName}
              </dd>
            </div>
          </dl>
          <button type="button" className="mt-2 text-[12px] text-navy hover:underline" onClick={() => setSelected(null)}>
            Close
          </button>
        </aside>
      ) : null}
    </div>
  );
}
