# Backend workspace
Made by Disha Dewangan AP23110010433 dewangan_disha@srmap.edu.in

Node.js workspace: logging helper, vehicle scheduling API, notification priority script, and design notes.

## Requirements

- Node.js **18+** (global `fetch`)

## Setup

1. Clone the repository.
2. Copy `.env.example` to `.env` and fill all variables (do not commit `.env`).
3. Install dependencies:

```bash
npm install
```

## Scripts (from repository root)

| Command | Description |
|--------|-------------|
| `npm run pretest` | Starts pretest app (default `http://127.0.0.1:3020`). |
| `npm run vehicle` | Starts scheduling API (default `http://127.0.0.1:3001`). |
| `npm run notifications` | Fetches notifications and prints priority inbox JSON. |

### Other entrypoints

- Registration (one-time): `cd pretest_app && npm run register`
- Vehicle register script: `cd vehicle_scheduling && npm run register-once`

## Layout

- `logging_middleware` — remote `Log(stack, level, package, message)` helper
- `pretest_app` — minimal server to verify logging
- `vehicle_scheduling` — Express app, `GET /health`, `GET /schedule`
- `notification_app_be` — Stage 6 priority inbox (stdin/stdout via `npm start`)
- `notification_system_design.md` — Stages 1–6 write-up
- `screenshots` — Postman/Insomnia captures (see `screenshots/WHAT_TO_ADD.md`)

## API (local)

- `GET /health` — liveness
- `GET /schedule` — depot + vehicle data from configured evaluation URLs; knapsack per depot

Ports can be changed with `PRETEST_PORT` and `VEHICLE_PORT` in `.env`.
