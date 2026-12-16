# agents

Delegation principles: [the delegation manifesto](https://github.com/Quisharoo/delegation-manifesto).
Enforce them with the strongest mechanism that fits (types, generated copies, behaviour tests), never a regex over source.
When a breach slips through, the fix adds the check that would have caught it, and that check's failure names the principle and the fix.

## Before you push

Run the standard check locally; CI runs the same script. From the root of the repo you are changing, with this repo checked out beside it:

`GITHUB_REPOSITORY=Quisharoo/<repo> node ../.github/check-repo.mjs .`

## Review guidelines

- A new second owner of an existing decision is a blocking finding.
