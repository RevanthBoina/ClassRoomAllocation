function read(name: string, fallback = "") {
  const value = process.env[name];
  return value ? value : fallback;
}

// Service bindings inject their URLs into functions at runtime, so read them per call instead of caching at import time.
export function solverConfig() {
  return {
    url: read("SOLVER_URL"),
    key: read("SOLVER_KEY"),
  };
}

export function solverConfigured() {
  const { url, key } = solverConfig();
  return Boolean(url && key);
}
