"use strict";

let cachedToken;
let cachedAt = 0;
const TTL_MS = 4 * 60 * 1000;

async function getEvaluationToken() {
  const authUrl = process.env.AUTH_URL;
  if (!authUrl) return undefined;

  const clientID = process.env.EVAL_CLIENT_ID;
  const clientSecret = process.env.EVAL_CLIENT_SECRET;
  const rollNo = process.env.EVAL_ROLL_NO;
  const email = process.env.EVAL_EMAIL;

  if (!clientID || !clientSecret || !rollNo || !email) {
    return undefined;
  }

  const style = (
    process.env.AUTH_PAYLOAD_STYLE ??
    process.env.REGISTER_PAYLOAD_STYLE ??
    "github"
  ).toLowerCase();

  const now = Date.now();
  if (cachedToken && now - cachedAt < TTL_MS) {
    return cachedToken;
  }

  /** @type {Record<string, unknown>} */
  let body;

  if (style === "github" || style === "evaluation") {
    const name = process.env.EVAL_NAME;
    const accessCode = process.env.EVAL_ACCESS_CODE;
    if (!name || !accessCode) return undefined;
    body = {
      email,
      name,
      rollNo,
      accessCode,
      clientId: clientID,
      clientSecret,
    };
    if (process.env.EVAL_MOBILE_NO) {
      body.mobileNo = process.env.EVAL_MOBILE_NO;
    }
    if (process.env.EVAL_GITHUB_USERNAME) {
      body.githubUsername = process.env.EVAL_GITHUB_USERNAME;
    }
  } else {
    const companyName = process.env.EVAL_COMPANY_NAME;
    const ownerName = process.env.EVAL_NAME;
    if (!companyName || !ownerName) return undefined;
    body = {
      companyName,
      clientId: clientID,
      clientSecret,
      ownerName,
      ownerEmail: email,
      rollNo,
    };
  }

  const res = await fetch(authUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    cachedToken = undefined;
    return undefined;
  }

  const data = await res.json();
  cachedToken = data.access_token;
  cachedAt = now;
  return cachedToken;
}

module.exports = { getEvaluationToken };
