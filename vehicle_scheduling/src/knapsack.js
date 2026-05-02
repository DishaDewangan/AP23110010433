"use strict";

/**
 * @param {{ taskId: string, duration: number, impact: number }[]} tasks
 * @param {number} capacity
 */
function selectTasks(tasks, capacity) {
  if (capacity < 0 || tasks.length === 0) {
    return { selected: [], totalDuration: 0, totalImpact: 0 };
  }
  const n = tasks.length;
  const cap = Math.floor(capacity);
  const dp = Array.from({ length: n + 1 }, () => new Array(cap + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    const { duration, impact } = tasks[i - 1];
    const d = Math.floor(duration);
    for (let w = 0; w <= cap; w++) {
      if (d > w) {
        dp[i][w] = dp[i - 1][w];
      } else {
        dp[i][w] = Math.max(dp[i - 1][w], dp[i - 1][w - d] + impact);
      }
    }
  }
  const selected = [];
  let w = cap;
  for (let i = n; i >= 1; i--) {
    const { duration, taskId } = tasks[i - 1];
    const d = Math.floor(duration);
    if (dp[i][w] !== dp[i - 1][w]) {
      selected.push(taskId);
      w -= d;
    }
  }
  selected.reverse();
  let totalDuration = 0;
  let totalImpact = 0;
  const idSet = new Set(selected);
  for (const t of tasks) {
    if (idSet.has(t.taskId)) {
      totalDuration += t.duration;
      totalImpact += t.impact;
    }
  }
  return { selected, totalDuration, totalImpact };
}

module.exports = { selectTasks };
