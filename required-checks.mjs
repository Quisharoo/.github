#!/usr/bin/env node
// The one parser of .github/required-checks: one status context per line.
// GitHub Actions posts each check, unless its line starts with "any source:",
// for a status another account posts (codex-review from ops-sync).
// check-repo.mjs imports it; settings.sh pipes the file through it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ACTIONS_APP = 15368;
const ANY_SOURCE = /^any source:\s*/;
export const ANY_SOURCE_PREFIX = "any source: ";

/**
 * @param {string} text the contents of .github/required-checks
 * @returns {Array<{context: string, integration_id?: number}>} ruleset entries
 */
export function parseRequiredChecks(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      ANY_SOURCE.test(line)
        ? { context: line.replace(ANY_SOURCE, "") }
        : { context: line, integration_id: ACTIONS_APP },
    );
}

// settings.sh: required-checks text on stdin, ruleset entries as JSON on stdout.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(JSON.stringify(parseRequiredChecks(readFileSync(0, "utf8"))));
}
