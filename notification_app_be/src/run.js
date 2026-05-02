"use strict";

const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const { configureLogger, createLoggerConfig, Log } = require("logging_middleware");
const { getEvaluationToken } = require("./token");
const { priorityInbox } = require("./priorityInbox");

async function main() {
  configureLogger(createLoggerConfig(getEvaluationToken));

  await Log("backend", "info", "middleware", "priority inbox run starting");

  const token = await getEvaluationToken();
  if (!token) {
    await Log("backend", "error", "auth", "no bearer token");
    process.stderr.write("Configure .env (auth + client credentials)\n");
    process.exitCode = 1;
    return;
  }

  const url = process.env.NOTIFICATIONS_URL;
  if (!url) {
    await Log("backend", "fatal", "config", "NOTIFICATIONS_URL missing");
    process.exitCode = 1;
    return;
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    await Log("backend", "error", "handler", `notifications ${res.status}`);
    process.exitCode = 1;
    return;
  }

  const data = await res.json();
  const list = data.notifications ?? [];
  const rows = list.map((n) => {
    const rawRead = n.isRead ?? n.IsRead ?? n.is_read;
    const isRead =
      typeof rawRead === "boolean"
        ? rawRead
        : rawRead === "true" || rawRead === 1
          ? true
          : rawRead === "false" || rawRead === 0
            ? false
            : undefined;
    return {
      id: String(n.id ?? n.ID ?? ""),
      type: String(n.type ?? n.Type ?? ""),
      message: String(n.message ?? n.Message ?? ""),
      timestamp: String(n.timestamp ?? n.Timestamp ?? ""),
      ...(typeof isRead === "boolean" ? { isRead } : {}),
    };
  });

  const topN = Number(process.env.PRIORITY_TOP_N ?? 10);
  const top = priorityInbox(rows, topN);

  await Log(
    "backend",
    "info",
    "service",
    `priority inbox selected ${top.length} (from ${rows.length} fetched)`
  );

  process.stdout.write(`${JSON.stringify({ topNotifications: top }, null, 2)}\n`);
}

void main();
