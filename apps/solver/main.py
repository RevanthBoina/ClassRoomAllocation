"""Stateless CP-SAT timetable solver for ClassRoomAllocation.

The application owns academic data. This service only builds and solves a
joint assignment model. It never invents a timetable when the model is
infeasible or the solver is uncertain.
"""

from __future__ import annotations

import hmac
import os
import time
from collections import defaultdict
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from ortools.sat.python import cp_model
from pydantic import BaseModel, Field

MODEL_VERSION = "1"
SOLVER_KEY = os.environ.get("SOLVER_KEY") or None

app = FastAPI(title="ClassRoomAllocation solver", version=MODEL_VERSION)


class PeriodIn(BaseModel):
    index: int
    start: str
    end: str
    is_break: bool = False


class CalendarIn(BaseModel):
    days: list[str]
    periods: list[PeriodIn]
    timezone: str = "UTC"


class SessionIn(BaseModel):
    id: str
    duration_periods: int
    delivery: str = "theory"
    group_ids: list[str] = Field(default_factory=list)
    faculty_ids: list[str] = Field(default_factory=list)
    eligible_room_ids: list[str]
    group_size: int = 0
    locked: dict[str, Any] | None = None


class RoomIn(BaseModel):
    id: str
    capacity: int | None = None
    features: list[str] = Field(default_factory=list)
    building_id: str | None = None
    floor_id: str | None = None
    room_type: str | None = None


class FacultyIn(BaseModel):
    id: str
    unavailable: list[dict[str, Any]] = Field(default_factory=list)


class GroupIn(BaseModel):
    id: str
    size: int = 0


class ReservationIn(BaseModel):
    resource_type: str
    resource_id: str
    day: str
    period_index: int


class TravelIn(BaseModel):
    from_building_id: str
    to_building_id: str
    minutes: int


class ObjectivesIn(BaseModel):
    minimize_travel: bool = True
    same_room_continuous: bool = True
    compactness: bool = True


class SolveRequest(BaseModel):
    job_id: str
    model_version: str = MODEL_VERSION
    calendar: CalendarIn
    sessions: list[SessionIn]
    rooms: list[RoomIn]
    faculty: list[FacultyIn] = Field(default_factory=list)
    groups: list[GroupIn] = Field(default_factory=list)
    reservations: list[ReservationIn] = Field(default_factory=list)
    travel: list[TravelIn] = Field(default_factory=list)
    objectives: ObjectivesIn = Field(default_factory=ObjectivesIn)
    time_limit_seconds: int = 20
    repair: bool = False


def _check_key(x_solver_key: str | None) -> None:
    if not SOLVER_KEY:
        raise HTTPException(status_code=503, detail="Solver key is not configured")
    if not x_solver_key or not hmac.compare_digest(x_solver_key, SOLVER_KEY):
        raise HTTPException(status_code=401, detail="Invalid solver key")


def _legal_starts(days: list[str], periods: list[PeriodIn], duration: int) -> list[int]:
    n_p = len(periods)
    legal: list[int] = []
    for d in range(len(days)):
        for p in range(n_p):
            if p + duration > n_p:
                continue
            slots = range(p, p + duration)
            if any(periods[i].is_break for i in slots):
                continue
            legal.append(d * n_p + p)
    return legal


def _abs_index(day: str, period_index: int, days: list[str], n_p: int) -> int:
    if day not in days:
        raise ValueError(f"Unknown day {day}")
    return days.index(day) * n_p + period_index


def run_model(req: SolveRequest) -> dict[str, Any]:
    started = time.time()
    days = req.calendar.days
    periods = sorted(req.calendar.periods, key=lambda p: p.index)
    n_p = len(periods)
    if n_p == 0 or not days:
        return {
            "status": "ERROR",
            "assignments": [],
            "objective": {},
            "diagnostics": {"error": "Calendar has no days or periods"},
            "elapsed_ms": 0,
            "solver_version": getattr(cp_model, "__version__", "ortools"),
            "model_version": MODEL_VERSION,
        }

    rooms_by_id = {r.id: r for r in req.rooms}
    travel_map: dict[tuple[str, str], int] = {}
    for t in req.travel:
        travel_map[(t.from_building_id, t.to_building_id)] = t.minutes
        travel_map.setdefault((t.to_building_id, t.from_building_id), t.minutes)

    model = cp_model.CpModel()
    starts: dict[str, cp_model.IntVar] = {}
    room_idx: dict[str, cp_model.IntVar] = {}
    intervals_by_room: dict[str, list] = defaultdict(list)
    intervals_by_faculty: dict[str, list] = defaultdict(list)
    intervals_by_group: dict[str, list] = defaultdict(list)
    session_interval: dict[str, Any] = {}
    room_presence: dict[tuple[str, str], cp_model.BoolVar] = {}

    diagnostics: dict[str, Any] = {"notes": []}

    for s in req.sessions:
        if s.duration_periods < 1:
            return _error("Session duration must be at least 1 period", started)
        if not s.eligible_room_ids:
            return _error(f"Session {s.id} has no eligible rooms", started)
        for rid in s.eligible_room_ids:
            if rid not in rooms_by_id:
                return _error(f"Session {s.id} refers to unknown room {rid}", started)

        legal = _legal_starts(days, periods, s.duration_periods)
        if not legal:
            return _error(
                f"Session {s.id} has no legal start slots for duration {s.duration_periods}",
                started,
            )

        if s.locked:
            try:
                locked_abs = _abs_index(s.locked["day"], int(s.locked["period_index"]), days, n_p)
            except (KeyError, ValueError) as exc:
                return _error(f"Locked session {s.id} is invalid: {exc}", started)
            if locked_abs not in legal:
                return _error(f"Locked session {s.id} starts on a forbidden slot", started)
            start = model.NewIntVar(locked_abs, locked_abs, f"start_{s.id}")
        else:
            start = model.NewIntVarFromDomain(
                cp_model.Domain.FromValues(legal), f"start_{s.id}"
            )

        end = start + s.duration_periods
        interval = model.NewIntervalVar(start, s.duration_periods, end, f"itv_{s.id}")
        starts[s.id] = start
        session_interval[s.id] = interval

        eligible = s.eligible_room_ids
        if s.locked and s.locked.get("room_id"):
            if s.locked["room_id"] not in eligible:
                return _error(f"Locked room for {s.id} is not eligible", started)
            rvar = model.NewIntVar(eligible.index(s.locked["room_id"]), eligible.index(s.locked["room_id"]), f"room_{s.id}")
        else:
            rvar = model.NewIntVar(0, len(eligible) - 1, f"room_{s.id}")
        room_idx[s.id] = rvar

        for i, rid in enumerate(eligible):
            pres = model.NewBoolVar(f"s_{s.id}_r_{rid}")
            model.Add(rvar == i).OnlyEnforceIf(pres)
            model.Add(rvar != i).OnlyEnforceIf(pres.Not())
            opt = model.NewOptionalIntervalVar(
                start, s.duration_periods, end, pres, f"itv_{s.id}_{rid}"
            )
            intervals_by_room[rid].append(opt)
            room_presence[(s.id, rid)] = pres

        for fid in s.faculty_ids:
            intervals_by_faculty[fid].append(interval)
        for gid in s.group_ids:
            intervals_by_group[gid].append(interval)

    for rid, itvs in intervals_by_room.items():
        if itvs:
            model.AddNoOverlap(itvs)
    for fid, itvs in intervals_by_faculty.items():
        if itvs:
            model.AddNoOverlap(itvs)
    for gid, itvs in intervals_by_group.items():
        if itvs:
            model.AddNoOverlap(itvs)

    # Fixed reservations occupy a 1-period dummy interval on that resource.
    dummy_i = 0
    for res in req.reservations:
        try:
            abs_t = _abs_index(res.day, res.period_index, days, n_p)
        except ValueError:
            diagnostics["notes"].append(f"Skipped reservation on unknown day {res.day}")
            continue
        dummy_i += 1
        st = model.NewIntVar(abs_t, abs_t, f"res_s_{dummy_i}")
        itv = model.NewIntervalVar(st, 1, st + 1, f"res_i_{dummy_i}")
        if res.resource_type == "room":
            intervals_by_room[res.resource_id].append(itv)
            model.AddNoOverlap(intervals_by_room[res.resource_id])
        elif res.resource_type == "faculty":
            intervals_by_faculty[res.resource_id].append(itv)
            model.AddNoOverlap(intervals_by_faculty[res.resource_id])

    for fac in req.faculty:
        for u in fac.unavailable:
            day = u.get("day")
            start = u.get("startTime") or u.get("start_time")
            end = u.get("endTime") or u.get("end_time")
            if not day or not start or not end:
                continue
            try:
                sh, sm = str(start).split(":")
                eh, em = str(end).split(":")
                start_m = int(sh) * 60 + int(sm)
                end_m = int(eh) * 60 + int(em)
            except Exception:
                continue
            for p in periods:
                try:
                    ph, pm = p.start.split(":")
                    qh, qm = p.end.split(":")
                    ps = int(ph) * 60 + int(pm)
                    pe = int(qh) * 60 + int(qm)
                except Exception:
                    continue
                if ps < end_m and pe > start_m and not p.is_break:
                    try:
                        abs_t = _abs_index(day, p.index, days, n_p)
                    except ValueError:
                        continue
                    dummy_i += 1
                    st = model.NewIntVar(abs_t, abs_t, f"unav_s_{dummy_i}")
                    itv = model.NewIntervalVar(st, 1, st + 1, f"unav_i_{dummy_i}")
                    intervals_by_faculty[fac.id].append(itv)
            if intervals_by_faculty[fac.id]:
                model.AddNoOverlap(intervals_by_faculty[fac.id])

    # Travel feasibility: consecutive sessions of the same group cannot start
    # in the next period if known walking time exceeds the gap.
    period_len_min = 60
    if periods:
        try:
            h1, m1 = periods[0].start.split(":")
            h2, m2 = periods[0].end.split(":")
            period_len_min = (int(h2) * 60 + int(m2)) - (int(h1) * 60 + int(m1))
        except Exception:
            period_len_min = 60

    group_sessions: dict[str, list[SessionIn]] = defaultdict(list)
    for s in req.sessions:
        for gid in s.group_ids:
            group_sessions[gid].append(s)

    travel_terms: list[cp_model.IntVar] = []
    room_change_terms: list[cp_model.IntVar] = []

    for gid, slist in group_sessions.items():
        for i, a in enumerate(slist):
            for b in slist[i + 1 :]:
                # same-day consecutive: start_b == start_a + dur_a
                consec = model.NewBoolVar(f"consec_{a.id}_{b.id}")
                model.Add(starts[b.id] == starts[a.id] + a.duration_periods).OnlyEnforceIf(consec)
                model.Add(starts[b.id] != starts[a.id] + a.duration_periods).OnlyEnforceIf(consec.Not())
                consec2 = model.NewBoolVar(f"consec_{b.id}_{a.id}")
                model.Add(starts[a.id] == starts[b.id] + b.duration_periods).OnlyEnforceIf(consec2)
                model.Add(starts[a.id] != starts[b.id] + b.duration_periods).OnlyEnforceIf(consec2.Not())

                # Travel hard constraint when known and gap is one period (no extra idle).
                ba = a.eligible_room_ids
                bb = b.eligible_room_ids
                for ra in ba:
                    for rb in bb:
                        blda = rooms_by_id[ra].building_id
                        bldb = rooms_by_id[rb].building_id
                        if not blda or not bldb or blda == bldb:
                            continue
                        mins = travel_map.get((blda, bldb))
                        if mins is None:
                            continue
                        if mins > 0:
                            # If consecutive (zero gap) and travel > 0, infeasible pair.
                            both = model.NewBoolVar(f"pair_{a.id}_{ra}_{b.id}_{rb}")
                            model.AddBoolAnd(
                                [room_presence[(a.id, ra)], room_presence[(b.id, rb)]]
                            ).OnlyEnforceIf(both)
                            model.AddBoolOr(
                                [
                                    room_presence[(a.id, ra)].Not(),
                                    room_presence[(b.id, rb)].Not(),
                                    both,
                                ]
                            )
                            if mins > 0:
                                model.Add(consec == 0).OnlyEnforceIf(both)
                                model.Add(consec2 == 0).OnlyEnforceIf(both)

                if req.objectives.same_room_continuous:
                    # Cost 1 if consecutive and rooms differ.
                    diff = model.NewBoolVar(f"rchg_{a.id}_{b.id}")
                    # room indices may be over different eligible lists — compare ids via presence
                    # Approximate: if any shared room is chosen for both, not a change.
                    # Simpler cost: 1 when consecutive and not same room id.
                    # We add diff only when consec and rooms unequal.
                    # Encode: for each common id... skip if lists disjoint.
                    model.Add(diff == 0).OnlyEnforceIf(consec.Not())
                    # If consecutive, diff == 1 unless some room id is used by both.
                    same_room_options = []
                    common = set(a.eligible_room_ids) & set(b.eligible_room_ids)
                    for rid in common:
                        bothr = model.NewBoolVar(f"same_{a.id}_{b.id}_{rid}")
                        model.AddBoolAnd(
                            [room_presence[(a.id, rid)], room_presence[(b.id, rid)]]
                        ).OnlyEnforceIf(bothr)
                        same_room_options.append(bothr)
                    if same_room_options:
                        model.AddBoolOr(same_room_options + [diff, consec.Not()])
                        for br in same_room_options:
                            model.Add(diff == 0).OnlyEnforceIf([consec, br])
                    else:
                        model.Add(diff == 1).OnlyEnforceIf(consec)
                    room_change_terms.append(diff)

                if req.objectives.minimize_travel:
                    # 1 if consecutive and buildings differ (only when travel known).
                    moved = model.NewBoolVar(f"move_{a.id}_{b.id}")
                    model.Add(moved == 0).OnlyEnforceIf(consec.Not())
                    room_change_terms  # keep lint quiet
                    travel_terms.append(moved)
                    # moved if consec and buildings differ
                    same_bldg = []
                    for ra in a.eligible_room_ids:
                        for rb in b.eligible_room_ids:
                            if rooms_by_id[ra].building_id and rooms_by_id[ra].building_id == rooms_by_id[rb].building_id:
                                bothb = model.NewBoolVar(f"sb_{a.id}_{ra}_{b.id}_{rb}")
                                model.AddBoolAnd(
                                    [room_presence[(a.id, ra)], room_presence[(b.id, rb)]]
                                ).OnlyEnforceIf(bothb)
                                same_bldg.append(bothb)
                    if same_bldg:
                        model.AddBoolOr(same_bldg + [moved, consec.Not()])
                        for sb in same_bldg:
                            model.Add(moved == 0).OnlyEnforceIf([consec, sb])
                    else:
                        model.Add(moved == 1).OnlyEnforceIf(consec)

    # Compactness: span per group (end max - start min). Bounded by horizon.
    compactness_terms: list[cp_model.IntVar] = []
    horizon = len(days) * n_p
    if req.objectives.compactness:
        for gid, slist in group_sessions.items():
            if not slist:
                continue
            gmin = model.NewIntVar(0, horizon, f"gmin_{gid}")
            gmax = model.NewIntVar(0, horizon, f"gmax_{gid}")
            for s in slist:
                model.Add(gmin <= starts[s.id])
                model.Add(gmax >= starts[s.id] + s.duration_periods)
            span = model.NewIntVar(0, horizon, f"span_{gid}")
            model.Add(span == gmax - gmin)
            compactness_terms.append(span)

    # Lexicographic-ish weights. Documented, not magic: travel >> room change >> span.
    # Weights are bounded so compactness cannot overtake a room change.
    W_TRAVEL = 10_000
    W_ROOM = 100
    W_SPAN = 1
    objective_bits = []
    if travel_terms:
        objective_bits.append(sum(travel_terms) * W_TRAVEL)
    if room_change_terms:
        objective_bits.append(sum(room_change_terms) * W_ROOM)
    if compactness_terms:
        objective_bits.append(sum(compactness_terms) * W_SPAN)
    if objective_bits:
        model.Minimize(sum(objective_bits))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(req.time_limit_seconds)
    solver.parameters.num_search_workers = 4
    solver.parameters.random_seed = 1

    result = solver.Solve(model)
    elapsed_ms = int((time.time() - started) * 1000)

    status_map = {
        cp_model.OPTIMAL: "OPTIMAL",
        cp_model.FEASIBLE: "FEASIBLE",
        cp_model.INFEASIBLE: "INFEASIBLE",
        cp_model.MODEL_INVALID: "ERROR",
        cp_model.UNKNOWN: "UNKNOWN",
    }
    status = status_map.get(result, "UNKNOWN")

    assignments: list[dict[str, Any]] = []
    objective: dict[str, Any] = {
        "weights": {"travel": W_TRAVEL, "room_change": W_ROOM, "compactness": W_SPAN},
        "travel_moves": None,
        "room_changes": None,
        "compactness": None,
        "total": None,
    }

    if status in ("OPTIMAL", "FEASIBLE"):
        for s in req.sessions:
            abs_t = solver.Value(starts[s.id])
            day_i = abs_t // n_p
            period_i = abs_t % n_p
            r_i = solver.Value(room_idx[s.id])
            rid = s.eligible_room_ids[r_i]
            assignments.append(
                {
                    "session_id": s.id,
                    "day": days[day_i],
                    "period_index": period_i,
                    "duration_periods": s.duration_periods,
                    "room_id": rid,
                    "faculty_ids": s.faculty_ids,
                    "group_ids": s.group_ids,
                    "start": periods[period_i].start,
                    "end": periods[min(period_i + s.duration_periods - 1, n_p - 1)].end,
                }
            )
        if travel_terms:
            objective["travel_moves"] = int(sum(solver.Value(v) for v in travel_terms))
        else:
            objective["travel_moves"] = 0
        if room_change_terms:
            objective["room_changes"] = int(sum(solver.Value(v) for v in room_change_terms))
        else:
            objective["room_changes"] = 0
        if compactness_terms:
            objective["compactness"] = int(sum(solver.Value(v) for v in compactness_terms))
        else:
            objective["compactness"] = 0
        objective["total"] = int(solver.ObjectiveValue()) if objective_bits else 0
        diagnostics["conflicts"] = []
    elif status == "INFEASIBLE":
        diagnostics["conflicts"] = [
            "The joint model has no assignment that satisfies every hard constraint.",
            "Inspect overlapping reservations, missing rooms, lunch blocks, and session duration.",
        ]
        diagnostics["assumption"] = (
            "This is not a proven minimal conflict set; it is a status from CP-SAT."
        )
    elif status == "UNKNOWN":
        diagnostics["notes"].append("Solver reached the time limit without a feasible solution.")

    try:
        import ortools

        solver_version = getattr(ortools, "__version__", "unknown")
    except Exception:
        solver_version = "unknown"

    return {
        "status": status if status != "ERROR" else "ERROR",
        "assignments": assignments,
        "objective": objective,
        "diagnostics": diagnostics,
        "elapsed_ms": elapsed_ms,
        "solver_version": solver_version,
        "model_version": MODEL_VERSION,
        "job_id": req.job_id,
    }


def _error(message: str, started: float) -> dict[str, Any]:
    return {
        "status": "ERROR",
        "assignments": [],
        "objective": {},
        "diagnostics": {"error": message},
        "elapsed_ms": int((time.time() - started) * 1000),
        "solver_version": "ortools",
        "model_version": MODEL_VERSION,
    }


def score_assignments(req: SolveRequest, assignments: list[dict[str, Any]]) -> dict[str, Any]:
    """Read-only scoring. Does not search."""
    rooms_by_id = {r.id: r for r in req.rooms}
    by_session = {a["session_id"]: a for a in assignments}
    room_changes = 0
    travel_moves = 0
    group_sessions: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for s in req.sessions:
        a = by_session.get(s.id)
        if not a:
            continue
        for gid in s.group_ids:
            group_sessions[gid].append(a)
    for slist in group_sessions.values():
        slist.sort(key=lambda x: (x["day"], x["period_index"]))
        for i in range(len(slist) - 1):
            a, b = slist[i], slist[i + 1]
            if a["day"] != b["day"]:
                continue
            if b["period_index"] == a["period_index"] + a["duration_periods"]:
                if a["room_id"] != b["room_id"]:
                    room_changes += 1
                ba = rooms_by_id.get(a["room_id"])
                bb = rooms_by_id.get(b["room_id"])
                if ba and bb and ba.building_id and bb.building_id and ba.building_id != bb.building_id:
                    travel_moves += 1
    return {
        "travel_moves": travel_moves,
        "room_changes": room_changes,
        "note": "UI must label these as measured from the saved assignments.",
    }


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/version")
def version() -> dict[str, str]:
    try:
        import ortools

        ov = getattr(ortools, "__version__", "unknown")
    except Exception:
        ov = "unknown"
    return {"model_version": MODEL_VERSION, "ortools": ov}


@app.post("/solve")
def solve(req: SolveRequest, x_solver_key: str | None = Header(default=None)) -> dict[str, Any]:
    _check_key(x_solver_key)
    if req.model_version != MODEL_VERSION:
        raise HTTPException(status_code=400, detail="Unsupported model_version")
    return run_model(req)


@app.post("/repair")
def repair(req: SolveRequest, x_solver_key: str | None = Header(default=None)) -> dict[str, Any]:
    _check_key(x_solver_key)
    req.repair = True
    return run_model(req)


class ScoreRequest(BaseModel):
    job_id: str = "score"
    model_version: str = MODEL_VERSION
    calendar: CalendarIn
    sessions: list[SessionIn]
    rooms: list[RoomIn]
    assignments: list[dict[str, Any]]
    faculty: list[FacultyIn] = Field(default_factory=list)
    groups: list[GroupIn] = Field(default_factory=list)
    reservations: list[ReservationIn] = Field(default_factory=list)
    travel: list[TravelIn] = Field(default_factory=list)
    objectives: ObjectivesIn = Field(default_factory=ObjectivesIn)
    time_limit_seconds: int = 1


@app.post("/score")
def score(req: ScoreRequest, x_solver_key: str | None = Header(default=None)) -> dict[str, Any]:
    _check_key(x_solver_key)
    solve_req = SolveRequest(
        job_id=req.job_id,
        model_version=req.model_version,
        calendar=req.calendar,
        sessions=req.sessions,
        rooms=req.rooms,
        faculty=req.faculty,
        groups=req.groups,
        reservations=req.reservations,
        travel=req.travel,
        objectives=req.objectives,
        time_limit_seconds=req.time_limit_seconds,
    )
    return {"status": "ok", "objective": score_assignments(solve_req, req.assignments)}
