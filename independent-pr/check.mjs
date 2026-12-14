// Compare immutable endpoints. The PR commits endpoint stops at 250 commits.
async function commits(pr, get) {
  const range = `${pr.base.sha}...${pr.head.sha}`;
  const result = new Set();
  for (let page = 1; ; page++) {
    const data = await get(`compare/${range}?per_page=100&page=${page}`);
    for (const commit of data.commits) result.add(commit.sha);
    if (result.size === data.total_commits) return result;
    if (!data.commits.length) throw new Error(`Incomplete comparison for #${pr.number}`);
  }
}

export async function check(current, main, get) {
  let own;
  for (let page = 1; ; page++) {
    const pulls = await get(`pulls?state=open&per_page=100&page=${page}`);
    for (const other of pulls) {
      if (other.number === current.number) continue;
      const reject = () => {
        throw new Error(`PR #${current.number} depends on #${other.number}: wait for #${other.number} to merge, then rebase onto ${main}`);
      };
      // A PR targeting the other branch excludes its parent from its own diff.
      if (current.base.ref === other.head.ref && current.base.repo.id === other.head.repo?.id) reject();
      own ??= await commits(current, get);
      if (own.has(other.head.sha) && current.head.sha !== other.head.sha) reject();
      // Keep the parent mergeable. If both branches advanced independently,
      // the first PR owns their common commits.
      if (other.number > current.number) continue;
      const theirs = await commits(other, get);
      if (theirs.has(current.head.sha) && current.head.sha !== other.head.sha) continue;
      for (const sha of theirs) if (own.has(sha)) reject();
    }
    if (pulls.length < 100) return;
  }
}
