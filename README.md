# .github

The shared standard for every public Quisharoo repo: one readme shape, one checker, one workflow.

## use

Add this file to a repo, then make its checks pass. [STANDARD.md](STANDARD.md) lists the rules.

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

## how it works

Every rule in [STANDARD.md](STANDARD.md) is enforced by [check-repo.mjs](check-repo.mjs), a single Node file with no dependencies, plus a link check. A rule that isn't checked isn't a rule. Each repo calls the same workflow at `@main`, so changing the standard here changes it everywhere, and the weekly run catches links that rot between pushes.

Every push to main runs [Verify public consumers](.github/workflows/consumers.yml) against the default branch of every active public non-fork repository. Each job uses the same standard at the triggering commit. The central repository checks itself separately.

The README summary is the only copy of a repo's one-line description: `--fix` copies it to GitHub, and the check fails if they differ.

## develop

```sh
node check-repo.mjs <path-to-a-clone> [--fix]
```

## license

MIT, see [LICENSE](LICENSE).
