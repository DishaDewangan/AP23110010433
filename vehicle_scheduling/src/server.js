"use strict";

const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const express = require("express");
const {
  configureLogger,
  createLoggerConfig,
  Log,
} = require("logging_middleware");
const { getEvaluationToken } = require("./token");
const { selectTasks } = require("./knapsack");

async function fetchJson(url, token) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status}`);
  }
  return res.json();
}

function mapVehicles(raw) {
  const list = raw?.vehicles ?? [];
  return list.map((v) => ({
    taskId: String(
      v.TaskID ?? v.taskID ?? v.TaskId ?? v.taskId ?? ""
    ),
    duration: Number(v.Duration ?? v.duration ?? 0),
    impact: Number(v.Impact ?? v.impact ?? 0),
  }));
}

function mapDepots(raw) {
  const list = raw?.depots ?? [];
  return list.map((d) => ({
    id: Number(d.id ?? d.Id ?? d.ID ?? 0),
    mechanicHours: Number(
      d.MechanicHours ?? d.mechanicHours ?? d.mechanic_hours ?? 0
    ),
  }));
}

async function main() {
  configureLogger(createLoggerConfig(getEvaluationToken));

  await Log(
    "backend",
    "info",
    "middleware",
    "vehicle scheduler process starting"
  );

  const app = express();
  const port = Number(process.env.VEHICLE_PORT ?? 3001);

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/schedule", async (_req, res) => {
    try {
      const token = await getEvaluationToken();
      if (!token) {
        await Log("backend", "error", "auth", "missing token or env");
        return res.status(503).json({ error: "auth_not_configured" });
      }

      const depotsUrl = process.env.DEPOTS_URL;
      const vehiclesUrl = process.env.VEHICLES_URL;
      if (!depotsUrl || !vehiclesUrl) {
        await Log(
          "backend",
          "fatal",
          "config",
          "DEPOTS_URL or VEHICLES_URL unset"
        );
        return res.status(503).json({ error: "urls_not_configured" });
      }

      await Log("backend", "info", "service", "fetching depots and vehicles");

      const [depotsRaw, vehiclesRaw] = await Promise.all([
        fetchJson(depotsUrl, token),
        fetchJson(vehiclesUrl, token),
      ]);

      const depots = mapDepots(depotsRaw);
      const tasks = mapVehicles(vehiclesRaw).filter(
        (t) => t.taskId && t.duration >= 0
      );

      const results = depots.map((depot) => {
        const plan = selectTasks(tasks, depot.mechanicHours);
        return {
          depotId: depot.id,
          mechanicHours: depot.mechanicHours,
          selectedTaskIds: plan.selected,
          totalDuration: plan.totalDuration,
          totalImpact: plan.totalImpact,
        };
      });

      await Log(
        "backend",
        "info",
        "handler",
        `computed schedules for ${results.length} depots`
      );

      res.json({ depots: results });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await Log("backend", "error", "handler", msg);
      res.status(500).json({ error: msg });
    }
  });

  app.listen(port, () => {
    void Log("backend", "info", "route", `listening on port ${port}`);
  });
}

void main();
