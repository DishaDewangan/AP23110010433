# Notification system design

## Stage 1 — REST API & real-time

**Core actions**

- List notifications (filter: unread, type, date range, paginated).
- Mark one or many as read.
- Register device / session for push (optional token).
- Subscribe to real-time stream for new items.

**Endpoints (examples)**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/v1/notifications` | Paginated inbox; query: `cursor`, `limit`, `unreadOnly`, `type` |
| PATCH | `/v1/notifications/read` | Body: `{ "ids": ["uuid", ...] }` |
| GET | `/v1/notifications/stream` | SSE or upgrade to WebSocket (see below) |

**Headers**

- `Authorization: Bearer <student_access_token>`
- `Accept: application/json`
- For SSE: `Accept: text/event-stream`

**Real-time mechanism**

- **Server-Sent Events (SSE)** from `GET /v1/notifications/stream`: server pushes `event: notification` with JSON payload when a new row exists for that student. Simpler than WebSockets; works over HTTP/2 and most proxies.
- Alternative: **WebSocket** `/ws` with auth in first frame if bidirectional chat is needed later.

**JSON shapes (essential fields)**

```json
{
  "id": "uuid",
  "type": "Placement | Result | Event",
  "title": "string",
  "body": "string",
  "createdAt": "ISO-8601",
  "readAt": null,
  "priority": "high | normal"
}
```

---

## Stage 2 — Persistent storage

**Choice: PostgreSQL**

- Strong consistency for read/unread counts, relational joins with students and courses.
- Partial indexes and JSONB if metadata grows.

**Schema (simplified)**

```sql
CREATE TABLE students (
  id BIGSERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(255) NOT NULL
);

CREATE TYPE notification_type AS ENUM ('Placement', 'Result', 'Event');

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id BIGINT NOT NULL REFERENCES students(id),
  notification_type notification_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_notifications_student_created ON notifications (student_id, created_at DESC);
```

**Scale issues**

- Table grows quickly (millions of rows): partition `notifications` by month on `created_at` or hash-partition by `student_id` ranges.
- Hot student IDs: cache last page of notifications in Redis with short TTL.

**Queries matching Stage 1**

```sql
-- List first page unread for student 1042
SELECT id, notification_type, title, body, created_at, read_at
FROM notifications
WHERE student_id = 1042 AND read_at IS NULL
ORDER BY created_at DESC
LIMIT 20;

UPDATE notifications SET read_at = now()
WHERE student_id = 1042 AND id = ANY($1::uuid[]);
```

---

## Stage 3 — Slow query

**Query**

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

**Accuracy**

- Logically fine for “all columns for unread rows for one student”, but `SELECT *` pulls unnecessary payload and hurts cache.

**Why slow at scale**

- Without a supporting index, Postgres scans many rows for that student.
- Sorting large intermediate sets before `LIMIT` if the planner chooses a bad path.

**Changes**

1. Composite index matching filter + order: `(studentID, isRead, createdAt DESC)` or partial index `WHERE isRead = false` on `(studentID, createdAt DESC)`.
2. Replace `SELECT *` with needed columns only.
3. Add `LIMIT` in application if the UI only shows the first N.

**Cost**

- Index build: one-time O(n) scan + storage; writes pay small extra index maintenance.

**“Index every column”**

- Bad idea: many useless indexes slow inserts/updates and confuse the planner.

**Placement in last 7 days**

```sql
SELECT DISTINCT student_id
FROM notifications
WHERE notification_type = 'Placement'
  AND created_at >= now() - interval '7 days';
```

---

## Stage 4 — Fetch on every page load

**Problem**

- Full inbox query on each navigation overloads DB and adds latency.

**Mitigations**

- **Pagination + cursors** instead of full table pulls.
- **Short TTL cache** (Redis) keyed by `(studentId, cursor)` for read-mostly lists.
- **ETag / If-None-Match** on API so unchanged pages return 304.
- **Background prefetch** only for first screen; deeper pages on demand.

**Trade-offs**

- Caching introduces staleness; TTL must be low for urgent placements or use invalidation on write.

---

## Stage 5 — Notify 50k users

**Issues with naive loop**

- Single thread: hours of runtime; any exception aborts whole batch.
- External APIs (email) rate-limit and fail partially.
- DB inserts one-by-one saturate connections.

**If email fails for 200 users mid-run**

- Persist progress (cursor / last successful id), retry failed IDs with exponential backoff, dead-letter queue for manual replay.

**Redesign**

- **Queue** (Kafka/SQS/Rabbit): one message per student; workers scale horizontally.
- **Idempotent** notification ids so retries are safe.
- **Separate paths**: persist in-app notification first (fast path), enqueue email asynchronously.

**DB vs email ordering**

- Usually **decouple**: write durable in-app row first (source of truth), then publish email job. If email fails, user still sees in-app item; email retries independently.

**Revised pseudocode**

```text
function notify_all(student_ids, message, placement_meta):
  batch_id = uuid()
  enqueue_rows(student_ids, message, batch_id)   -- fast bulk insert or COPY
  for chunk in chunks(student_ids, 500):
    publish_email_jobs(chunk, message, batch_id)

workers:
  on_email_job(job):
    try send_email(job)
    except: requeue_with_backoff(job)
```

---

## Stage 6

Implementation: `notification_app_be/src/priorityInbox.js` — if the API includes boolean `isRead` on items, only **unread** rows are ranked; then sort by type weight (Placement > Result > Event), then timestamp descending; take top N in memory.

Run (after `.env` auth URLs and token credentials):

`cd notification_app_be && npm start`

Maintaining top-N under a stream: keep a **min-heap of size N** ordered by the same comparator as new events arrive; each insert is O(log N).
