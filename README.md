# ClassRoomAllocation

University classroom allocation and timetable publication. The web application owns academic data, approvals and audit. A separate Python service runs Google OR-Tools CP-SAT. Solver output is always a draft. Publishing is a human action.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Drizzle ORM + SQLite (relational schema; PostgreSQL can replace the file database later)
- FastAPI + OR-Tools CP-SAT (`apps/solver`)
- No login screen in this sandbox: a local operator is created on first use. Roles still exist on memberships.

## Run

```bash
python3 -m venv .venv
.venv/bin/pip install -r apps/solver/requirements.txt

cd apps/web
cp .env.example .env
npm install
npm run dev
```

In another terminal:

```bash
SOLVER_KEY=dev-solver-key .venv/bin/uvicorn --app-dir apps/solver main:app --host 0.0.0.0 --port 8000
```

Open the web app, create a university or load the fictional sample campus, then walk Overview → Academic → Data → Rules → Generate → Timetables.

## Boundaries

- The browser never talks to the solver. `SOLVER_KEY` stays on the server.
- Unknown room capacity is not treated as enough space.
- LTP strings are stored, not interpreted, until an administrator confirms hours.
- Historical imports are not live bookings unless marked current.
- If the solver is down, the UI says so. No fallback timetable is generated.
