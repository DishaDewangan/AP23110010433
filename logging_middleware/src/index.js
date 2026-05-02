"use strict";

const BACKEND_PACKAGES = new Set([
  "cache",
  "controller",
  "cron_job",
  "db",
  "docker",
  "domain",
  "handler",
  "middleware",
  "repository",
  "route",
  "service",
]);

const FRONTEND_PACKAGES = new Set([
  "api",
  "component",
  "hook",
  "page",
  "state",
  "style",
  "util",
  "utils",
]);

const SHARED_PACKAGES = new Set([
  "auth",
  "config",
  "const",
  "model",
  "schema",
]);

/** @type {{ logUrl: string, getAccessToken?: () => Promise<string|undefined>, apiKey?: string } | null} */
let cfg = null;

function configureLogger(config) {
  cfg = config;
}

/**
 * Reads LOG_AUTH_MODE / LOG_API_KEY from env.
 * @param {() => Promise<string|undefined>} getAccessToken
 */
function createLoggerConfig(getAccessToken) {
  const logUrl = process.env.LOG_URL ?? "";
  const mode = (process.env.LOG_AUTH_MODE ?? "").toLowerCase();
  const apiKey = process.env.LOG_API_KEY ?? process.env.EVAL_API_KEY ?? "";
  if (mode === "apikey" && apiKey) {
    return { logUrl, apiKey };
  }
  return { logUrl, getAccessToken };
}

function validatePackage(stack, pkg) {
  const p = pkg.toLowerCase();
  if (SHARED_PACKAGES.has(p)) return;
  if (stack === "backend") {
    if (BACKEND_PACKAGES.has(p)) return;
    throw new Error(`invalid backend package: ${pkg}`);
  }
  if (FRONTEND_PACKAGES.has(p)) return;
  throw new Error(`invalid frontend package: ${pkg}`);
}

function normalize(stack, level, pkg, message) {
  const s = stack.toLowerCase();
  const l = level.toLowerCase();
  const p = pkg.toLowerCase();
  if (s !== "backend" && s !== "frontend") {
    throw new Error(`stack must be backend or frontend, got ${stack}`);
  }
  const allowedLevels = ["debug", "info", "warn", "error", "fatal"];
  if (!allowedLevels.includes(l)) {
    throw new Error(`invalid level: ${level}`);
  }
  validatePackage(s, p);
  return {
    stack: s,
    level: l,
    package: p,
    message: String(message),
  };
}

async function Log(stack, level, pkg, message) {
  const body = normalize(stack, level, pkg, message);
  if (!cfg) {
    return { ok: false };
  }

  const headers = {
    "Content-Type": "application/json",
  };

  if (cfg.apiKey) {
    headers["X-API-KEY"] = cfg.apiKey;
  } else {
    const token = await cfg.getAccessToken?.();
    if (!token) {
      return { ok: false };
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(cfg.logUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      stack: body.stack,
      level: body.level,
      package: body.package,
      message: body.message,
    }),
  });
  let parsed;
  try {
    parsed = await res.json();
  } catch {
    parsed = undefined;
  }
  return { ok: res.ok, status: res.status, body: parsed };
}

module.exports = {
  configureLogger,
  createLoggerConfig,
  Log,
};
