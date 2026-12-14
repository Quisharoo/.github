import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./check.mjs";

const pr = (number, sha) => ({
  number, base: { ref: "main", sha: "base", repo: { id: 1 } },
  head: { ref: "branch-" + number, sha, repo: { id: 1 } },
});
const parent = pr(64, "a");
const child = pr(70, "b");
const fix = /wait for #64 to merge, then rebase onto main/;
function fixture(pulls, histories = { a: ["a"], b: ["a", "b"] }) {
  return async path => {
    const url = new URL(path, "https://example.org/");
    const offset = (Number(url.searchParams.get("page")) - 1) * 100;
    if (url.pathname === "/pulls") {
      assert.equal(url.searchParams.get("state"), "open");
      return pulls.slice(offset, offset + 100);
    }
    const ids = histories[url.pathname.split("...")[1]];
    return { total_commits: ids.length, commits: ids.slice(offset, offset + 100).map(sha => ({ sha })) };
  };
}

test("reject the child even when opened first, allow its parent", async () => {
  for (const current of [child, pr(60, "b")]) {
    const get = fixture([current, parent]);
    await assert.rejects(check(current, "main", get), fix);
    await check(parent, "main", get);
  }
});
test("shared intermediate commits still count after both branches advance", async () => {
  const get = fixture([pr(64, "c")], { c: ["a", "c"], b: ["a", "b"] });
  await assert.rejects(check(child, "main", get), fix);
});
test("ignore self, independent work and closed parents", async () => {
  await check(child, "main", fixture([child, pr(61, "c")], { b: ["a", "b"], c: ["c"] }));
});
test("reject an explicit base branch even when the diff excludes the parent", async () => {
  await assert.rejects(check({ ...child, base: parent.head }, "main", fixture([parent])), fix);
});
test("follow both pagination boundaries", async () => {
  const get = fixture([...Array(100).fill(child), parent], { b: [...Array(260).keys(), "a", "b"] });
  await assert.rejects(check(child, "main", get), fix);
});
