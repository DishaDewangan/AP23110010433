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

function expressRouteLogger() {
  return (req, res, next) => {
    const t = Date.now();
    res.on("finish", () => {
      void Log(
        "backend",
        "info",
        "route",
        `${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - t}ms`
      );
    });
    next();
  };
}

async function bootstrap() {
  configureLogger(createLoggerConfig(getEvaluationToken));

  await Log("backend", "info", "middleware", "pretest server bootstrap");

  const app = express();
  const port = Number(process.env.PRETEST_PORT ?? 3020);

  app.use(expressRouteLogger());

  app.get("/", async (_req, res) => {
    await Log(
      "backend",
      "info",
      "handler",
      "hello from first HTTP handler"
    );
    res.json({ ok: true, step: "pretest_logging_integrated" });
  });

  app.get("/probe-log", async (_req, res) => {
    const out = await Log(
      "backend",
      "debug",
      "handler",
      "explicit probe log line"
    );
    res.json(out);
  });

  app.listen(port, () => {
    void Log("backend", "info", "route", `pretest listening ${port}`);
    process.stderr.write(`pretest_app http://127.0.0.1:${port}/\n`);
  });
}

void bootstrap();
