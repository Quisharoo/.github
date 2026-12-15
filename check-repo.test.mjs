import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("README describes what exists and keeps future work in beads", t => {
  const dir = mkdtempSync(join(tmpdir(), "standard-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["remote", "add", "origin", "https://github.com/example/tool"], { cwd: dir });
  mkdirSync(join(dir, ".github/workflows"), { recursive: true });
  writeFileSync(join(dir, ".github/workflows/standard.yml"),
    "Quisharoo/.github/.github/workflows/standard.yml@main\nQuisharoo/.github/.github/workflows/dependabot-automerge.yml@main");
  writeFileSync(join(dir, "LICENSE"), "MIT");
  writeFileSync(join(dir, "gh"), `#!/bin/sh
case "$2" in
  repos/example/tool) echo '{"description":"A tool.","default_branch":"main"}' ;;
  */rules/branches/main) echo '[{"type":"deletion"},{"type":"non_fast_forward"},{"type":"pull_request"},
    {"type":"required_status_checks","parameters":{"required_status_checks":[{"context":"standard / check"}]}}]' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });

  function check(body) {
    writeFileSync(join(dir, "README.md"), "# tool\n\nA tool.\n\n" + body + "\n\n```sh\ntool\n```\n\n## license\nMIT\n");
    return spawnSync(process.execPath, [fileURLToPath(new URL("./check-repo.mjs", import.meta.url)), dir], {
      encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: "example/tool", PATH: dir + ":" + process.env.PATH },
    });
  }

  const valid = check("## Unplanned outages\nRoadmap and future plans.\n\n````md\n```\n## TODO\n````\n\n~~~\n# Coming next\n~~~");
  assert.equal(valid.status, 0, valid.stderr);
  for (const heading of ["# Roadmap", "## Coming next", "### COMING SOON", "#### Planned features",
    "##### TODO", "###### Future work", "  ## Our future plans"]) {
    const result = check(heading);
    assert.equal(result.status, 1, heading);
    assert.match(result.stderr, /README.md.*delete the section and track it as a bead/i, heading);
  }
});
