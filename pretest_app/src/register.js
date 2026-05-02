"use strict";

const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

async function main() {
  const registerUrl = process.env.REGISTER_URL;
  if (!registerUrl) {
    process.stderr.write("Missing REGISTER_URL\n");
    process.exit(1);
    return;
  }

  const style = (process.env.REGISTER_PAYLOAD_STYLE ?? "github").toLowerCase();

  let body;

  if (style === "company") {
    body = {
      companyName: process.env.EVAL_COMPANY_NAME,
      ownerName: process.env.EVAL_NAME,
      rollNo: process.env.EVAL_ROLL_NO,
      ownerEmail: process.env.EVAL_EMAIL,
      accessCode: process.env.EVAL_ACCESS_CODE,
    };
  } else {
    // evaluation-service/register often wants: email, name, rollNo, mobileNo, githubUsername, accessCode
    body = {
      email: process.env.EVAL_EMAIL,
      name: process.env.EVAL_NAME,
      rollNo: process.env.EVAL_ROLL_NO,
      mobileNo: process.env.EVAL_MOBILE_NO,
      githubUsername: process.env.EVAL_GITHUB_USERNAME,
      accessCode: process.env.EVAL_ACCESS_CODE,
    };
  }

  const res = await fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  process.stdout.write(`status ${res.status}\n${text}\n`);

  if (!res.ok) process.exitCode = 1;
}

void main();
