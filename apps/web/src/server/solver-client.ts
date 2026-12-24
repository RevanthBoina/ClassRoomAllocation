import { solverConfig, solverConfigured } from "./env";

export type SolverAssignment = {
  session_id: string;
  day: string;
  period_index: number;
  duration_periods: number;
  room_id: string;
  faculty_ids: string[];
  group_ids: string[];
  start: string;
  end: string;
};

export type SolverResponse = {
  status: "OPTIMAL" | "FEASIBLE" | "INFEASIBLE" | "UNKNOWN" | "ERROR";
  assignments: SolverAssignment[];
  objective: Record<string, unknown>;
  diagnostics: Record<string, unknown>;
  elapsed_ms: number;
  solver_version: string;
  model_version: string;
  job_id?: string;
};

export class SolverUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SolverUnavailableError";
  }
}

async function call(path: string, body?: unknown): Promise<unknown> {
  if (!solverConfigured()) {
    throw new SolverUnavailableError(
      "The scheduling engine is not configured. The solver service binding (SOLVER_URL) and SOLVER_KEY must be set on the server. Your data was not changed.",
    );
  }
  const { url: baseUrl, key } = solverConfig();
  const url = new URL(path.replace(/^\//, ""), baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  let res: Response;
  try {
    res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "x-solver-key": key,
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new SolverUnavailableError(
      "The scheduling engine is not reachable. Nothing was generated. Check that the solver service is running.",
    );
  }
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401) {
      throw new SolverUnavailableError("The scheduling engine rejected the server key.");
    }
    if (res.status === 503) {
      throw new SolverUnavailableError(
        "The scheduling engine is not configured on the server. Set SOLVER_KEY on both services. Your data was not changed.",
      );
    }
    throw new SolverUnavailableError(`Scheduling engine returned ${res.status}: ${text.slice(0, 240)}`);
  }
  return res.json();
}

export async function solverHealth() {
  try {
    const data = (await call("/health")) as { status?: string };
    return data.status === "ok";
  } catch {
    return false;
  }
}

export async function solverVersion() {
  return call("/version") as Promise<{ model_version: string; ortools: string }>;
}

export async function solverSolve(payload: unknown) {
  return call("/solve", payload) as Promise<SolverResponse>;
}

export async function solverRepair(payload: unknown) {
  return call("/repair", payload) as Promise<SolverResponse>;
}
