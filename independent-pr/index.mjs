import { readFileSync } from "node:fs";
import { check } from "./check.mjs";

const { GITHUB_EVENT_PATH, GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
const { pull_request, repository } = JSON.parse(readFileSync(GITHUB_EVENT_PATH));
await check(pull_request, repository.default_branch, async path => {
  const url = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`;
  let response = await fetch(url, {
    headers: { Authorization: `Bearer ${GH_TOKEN}` },
    signal: AbortSignal.timeout(30000),
  });
  // Public standard callers only grant contents:read. GitHub can deny the
  // token access to the public PR list even though anonymous reads work.
  if (!repository.private && path.startsWith("pulls?") && response.status === 403) {
    response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  }
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path}`);
  return response.json();
});
console.log("No dependency on another open pull request.");
