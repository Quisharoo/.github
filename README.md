# .github

The shared standard for every public Quisharoo repo: one readme shape, one checker, one workflow.

Read [STANDARD.md](STANDARD.md) for the rules. Each repo opts in with:

```yaml
# .github/workflows/standard.yml
name: standard
on:
  pull_request:
  push:
    branches: [main]
  schedule:
    - cron: "17 6 * * 1"
jobs:
  standard:
    uses: Quisharoo/.github/.github/workflows/standard.yml@main
```

Check a local clone with `node check-repo.mjs <path>`.

## license

MIT, see [LICENSE](LICENSE).
