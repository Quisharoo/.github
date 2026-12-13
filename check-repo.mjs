#!/usr/bin/env node
// Checks a repo against STANDARD.md. Usage: node check-repo.mjs [dir] [--fix]
// Needs `gh` signed in (or GH_TOKEN in CI) to read the GitHub description.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const fix = args.includes("--fix");
const dir = args.find((a) => !a.startsWith("--")) ?? ".";
const failures = [];
const fail = (message) => failures.push(message);

const sh = (cmd, cmdArgs) =>
  execFileSync(cmd, cmdArgs, { cwd: dir, encoding: "utf8" }).trim();

const remote = sh("git", ["remote", "get-url", "origin"]);
const slug = process.env.GITHUB_REPOSITORY ?? remote.match(/github\.com[:/](.+?)(\.git)?$/)[1];
const name = slug.split("/")[1];
const meta = JSON.parse(sh("gh", ["api", `repos/${slug}`]));
const topics = meta.topics ?? [];
// prose and websites only need a title, summary and license; other sections are optional
const writing = topics.some((t) => ["writing", "website"].includes(t));

const SECTIONS = ["use", "how it works", "develop", "license"];
const MAX_LINES = 120;

// readme
const readmePath = join(dir, "README.md");
if (!existsSync(readmePath)) {
  fail("README.md is missing");
} else {
  const readme = readFileSync(readmePath, "utf8");
  const lines = readme.split("\n");
  const blocks = readme.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);

  // "# how i engineer" and "# how-i-engineer" both name how-i-engineer
  const normal = (s) => s.toLowerCase().replace(/[-_\s]+/g, " ").trim();
  if (normal(lines[0].replace(/^# /, "")) !== normal(name) || !lines[0].startsWith("# ")) {
    fail(`README.md must start with "# ${name}" (spaces for hyphens are fine), found "${lines[0]}"`);
  }

  const summary = blocks[1] ?? "";
  if (!summary || summary.startsWith("#") || summary.includes("\n")) {
    fail("the second block of README.md must be a one-line summary");
  } else if (summary.length > 160) {
    fail(`the summary is ${summary.length} characters; keep it under 160`);
  } else if (/\]\(|`/.test(summary)) {
    fail("the summary must be plain text: no links or code");
  } else if (meta.description !== summary) {
    if (fix) {
      sh("gh", ["repo", "edit", slug, "--description", summary]);
      console.log(`fixed: GitHub description set to the README summary`);
    } else {
      fail(`the GitHub description must equal the README summary (run with --fix)\n    readme: ${summary}\n    github: ${meta.description ?? ""}`);
    }
  }

  // headings outside code blocks
  let inCode = false;
  const headings = [];
  for (const line of lines) {
    if (line.startsWith("```")) inCode = !inCode;
    else if (!inCode && /^#{1,6} /.test(line)) headings.push(line);
  }
  for (const h of headings) {
    const text = h.replace(/^#+ /, "");
    if (h !== lines[0] && text !== text.toLowerCase()) fail(`headings are lowercase: "${h}"`);
  }

  const h2 = headings.filter((h) => h.startsWith("## ")).map((h) => h.slice(3));
  const expected = writing ? h2.filter((h) => h === "license") : SECTIONS;
  if (writing) {
    if (!h2.includes("license")) fail('README.md needs a "## license" section');
  } else if (h2.join("|") !== expected.join("|")) {
    fail(`README.md sections must be exactly: ${SECTIONS.map((s) => `"## ${s}"`).join(", ")}\n    found: ${h2.map((s) => `"## ${s}"`).join(", ") || "none"}`);
  }

  if (!writing) {
    const section = (title) => readme.split(/^## /m).find((s) => s.startsWith(`${title}\n`)) ?? "";
    for (const title of ["use", "develop"]) {
      if (!section(title).includes("```")) fail(`"## ${title}" needs a code block`);
    }
  }

  if (lines.length > MAX_LINES) fail(`README.md has ${lines.length} lines; keep it to ${MAX_LINES}`);
  if (/img\.shields\.io|badge\.svg|badgen\.net/.test(readme)) fail("README.md has badges; remove them");
  if (/\p{Extended_Pictographic}/u.test(readme.replace(/[©®™]/g, ""))) fail("README.md has emoji; remove them");
}

// license
if (!["LICENSE", "LICENSE.md", "LICENSE.txt"].some((f) => existsSync(join(dir, f)))) {
  fail("LICENSE is missing");
}

// agent instructions: one owner
const claude = join(dir, "CLAUDE.md");
if (existsSync(claude) && readFileSync(claude, "utf8").trim() !== "@AGENTS.md") {
  fail('CLAUDE.md may only contain "@AGENTS.md"; put instructions in AGENTS.md');
}
const tracked = sh("git", ["ls-files"]).split("\n");
if (tracked.includes("agents.md")) fail("rename agents.md to AGENTS.md");

// the checks run on their own
// settings: ./settings.sh applies these; the default branch must be protected by them
const rules = JSON.parse(sh("gh", ["api", `repos/${slug}/rules/branches/${meta.default_branch}`]));
const ruleTypes = new Set(rules.map((r) => r.type));
for (const type of ["deletion", "non_fast_forward", "pull_request", "required_status_checks"]) {
  if (!ruleTypes.has(type)) fail(`${meta.default_branch} is missing the ${type} rule: run settings.sh`);
}
const required = rules
  .filter((r) => r.type === "required_status_checks")
  .flatMap((r) => r.parameters.required_status_checks.map((c) => c.context));
if (!required.includes("standard / check")) fail(`${meta.default_branch} must require the "standard / check" status: run settings.sh`);
// merge settings are only visible with push access, so CI's read-only token skips this
if ("delete_branch_on_merge" in meta && (meta.allow_merge_commit || meta.allow_rebase_merge || !meta.delete_branch_on_merge)) {
  fail("merging must be squash only, deleting the branch after: run settings.sh");
}

const caller = join(dir, ".github/workflows/standard.yml");
if (!existsSync(caller) || !readFileSync(caller, "utf8").includes("Quisharoo/.github/.github/workflows/standard.yml")) {
  fail(".github/workflows/standard.yml must call Quisharoo/.github/.github/workflows/standard.yml@main");
}

if (failures.length) {
  console.error(`${slug} does not meet the standard:\n` + failures.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}
console.log(`${slug} meets the standard`);
