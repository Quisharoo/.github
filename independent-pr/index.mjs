import { readFileSync } from "node:fs";
import { check } from "./check.mjs";

const { GITHUB_EVENT_PATH, GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
const { pull_request, repository } = JSON.parse(readFileSync(GITHUB_EVENT_PATH));
await check(pull_request, repository.default_branch, async path => {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
    headers: { Authorization: `Bearer ${GH_TOKEN}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path}`);
  return response.json();
});
console.log("No dependency on another open pull request.");
