function optional(name: string, fallback = "") {
  return process.env[name] ?? fallback;
}

export const env = {
  databaseUrl: optional("DATABASE_URL", "file:./data/classroom.db"),
  solverUrl: optional("SOLVER_URL"),
  solverKey: optional("SOLVER_KEY"),
};

export function solverConfigured() {
  return Boolean(env.solverUrl && env.solverKey);
}
