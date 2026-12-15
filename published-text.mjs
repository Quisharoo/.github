#!/usr/bin/env node
// A PR's title, body and commit messages are public as soon as they are pushed,
// so they meet the same rules as tracked files (private-data.mjs).
// The standard workflow runs it on pull_request: node published-text.mjs
// reads GITHUB_EVENT_PATH and the PR's commits from the checkout.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { privateReason } from "./private-data.mjs";

/**
 * @param {Array<{where: string, text?: string | null}>} parts
 * @returns {Array<{where: string, line: number, reason: string}>}
 */
export function scanPublished(parts) {
  return parts.flatMap(({ where, text }) =>
    (text ?? "").split("\n").flatMap((line, i) => {
      const reason = privateReason(line);
      return reason ? [{ where, line: i + 1, reason }] : [];
    }));
}

/** Every commit message in base..head, in the repository at cwd. Each message
 * is read on its own, so no character in it can be mistaken for a boundary. */
export function commitMessages(base, head, cwd = ".") {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 << 20 });
  return git("rev-list", `${base}..${head}`).split("\n").filter(Boolean)
    .map(sha => ({ where: `commit ${sha.slice(0, 12)}`, text: git("show", "-s", "--format=%B", sha) }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pr = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")).pull_request;
  if (!pr) {
    console.log("Not a pull request: no PR text to scan.");
    process.exit(0);
  }
  const found = scanPublished([
    { where: "PR title", text: pr.title },
    { where: "PR body", text: pr.body },
    ...commitMessages(pr.base.sha, pr.head.sha),
  ]);
  for (const { where, line, reason } of found) {
    console.error(`::error::${where}, line ${line}: ${reason}. Edit the PR text, or reword the commit and force-push; mark a harmless example with public-ok: and a reason on that line.`);
  }
  if (found.length) process.exit(1);
  console.log("PR title, body and commit messages hold no private data.");
}
