"use strict";

function typeWeight(t) {
  const x = t.trim().toLowerCase();
  if (x === "placement") return 3;
  if (x === "result") return 2;
  if (x === "event") return 1;
  return 0;
}

function parseTime(ts) {
  const d = new Date(ts.replace(" ", "T"));
  const ms = d.getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function unreadOnlyIfApplicable(rows) {
  if (!rows.length) return rows;
  const hasIsRead = rows.some((r) => typeof r.isRead === "boolean");
  if (!hasIsRead) return rows;
  return rows.filter((r) => r.isRead === false);
}

function priorityInbox(rows, topN) {
  const pool = unreadOnlyIfApplicable(rows);
  const ranked = [...pool].sort((a, b) => {
    const dw = typeWeight(b.type) - typeWeight(a.type);
    if (dw !== 0) return dw;
    return parseTime(b.timestamp) - parseTime(a.timestamp);
  });
  return ranked.slice(0, Math.max(0, topN));
}

module.exports = { priorityInbox };
