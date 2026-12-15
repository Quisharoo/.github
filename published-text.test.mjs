import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { commitMessages, scanPublished } from "./published-text.mjs";

const script = fileURLToPath(new URL("./published-text.mjs", import.meta.url));
// Assembled at runtime, so this file passes the scan it tests.
const ADDRESS = ["100", "64", "0", "7"].join(".");
const TAILNET = ["box", "ts", "net"].join(".");

test("PR text meets the file rules; prose about machines passes", () => {
  assert.deepEqual(scanPublished([
    { where: "PR title", text: "Fix the deploy on the hub (seen from the laptop)" },
    { where: "PR body", text: `Restarted the ops-sync unit.\nIt reached ${ADDRESS}.\nvia ${TAILNET}\nexample ${TAILNET} public-ok: synthetic` },
    { where: "commit abc", text: null },
  ]), [
    { where: "PR body", line: 2, reason: "shared network address" },
    { where: "PR body", line: 3, reason: "private DNS name" },
  ]);
});

function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "published-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "-q", "--allow-empty", "-m", "base");
  const base = git("rev-parse", "HEAD");
  git("commit", "-q", "--allow-empty", "-m", "Fix it\n\nSeen on the hub at 17:57.");
  git("commit", "-q", "--allow-empty", "-m", `Reach it at ${ADDRESS}`);
  return { dir, base, head: git("rev-parse", "HEAD") };
}

test("every commit in the PR is scanned, each with its own location", t => {
  const { dir, base, head } = repo(t);
  const found = scanPublished(commitMessages(base, head, dir));
  assert.equal(found.length, 1);
  assert.match(found[0].where, /^commit [\da-f]{12}$/);
  assert.equal(found[0].reason, "shared network address");
});

test("a commit message cannot hide text behind a separator character", t => {
  const { dir, head } = repo(t);
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-F", "-"], { cwd: dir, input: `Fix deploy\x1e\nAddress ${ADDRESS}\n` });
  const tip = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
  const found = scanPublished(commitMessages(head, tip, dir));
  assert.deepEqual(found.map(f => [f.line, f.reason]), [[2, "shared network address"]]);
});

test("in CI a finding fails with its location and the fix; clean text passes", t => {
  const { dir, base, head } = repo(t);
  const run = (body, commits) => {
    const event = join(dir, "event.json");
    writeFileSync(event, JSON.stringify({ pull_request: { title: "T", body, base: { sha: base }, head: { sha: commits ? head : base } } }));
    return spawnSync(process.execPath, [script], { cwd: dir, env: { ...process.env, GITHUB_EVENT_PATH: event }, encoding: "utf8" });
  };
  const clean = run("Deployed on the hub.", false);
  assert.equal(clean.status, 0, clean.stderr);
  const bad = run(`See ${TAILNET}`, true);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /::error::PR body, line 1: private DNS name\. Edit the PR text, or reword the commit/);
  assert.match(bad.stderr, /::error::commit [\da-f]{12}, line 1: shared network address/);
  // A push event carries no PR text.
  writeFileSync(join(dir, "push.json"), "{}");
  const push = spawnSync(process.execPath, [script], { cwd: dir, env: { ...process.env, GITHUB_EVENT_PATH: join(dir, "push.json") }, encoding: "utf8" });
  assert.equal(push.status, 0, push.stderr);
});
