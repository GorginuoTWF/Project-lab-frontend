# Dev setup: Claude Code permissions

This repo (and its sibling `Project-lab-backend`) ships a `.claude/settings.json`
(committed — this is project configuration, not a personal preference file) that
pre-approves the everyday commands an assistant working in this repo actually needs, so
routine work doesn't require confirming every `ng test` or `git status` by hand.

**The permission rules are enforced by Claude Code itself, not by anything in a prompt.**
Text asking an assistant to "not push" or "not read .env" is a request it can choose to
follow; a `deny` rule in this file is enforced by the tool before the action ever runs.
That distinction is the entire reason this file exists.

## What's allowed

`defaultMode: "acceptEdits"` — file edits inside the working tree don't require
confirmation, but anything NOT explicitly listed in `allow` still prompts. The `allow`
list covers the routine build/test/git-inspection commands for both repos' stacks
(`npm`/`ng`/`npx playwright`, and read-only or local-only git commands, plus the
backend's `go`/`gofmt` commands in case both repos are worked on side by side).

**No new dependency is added to run this list day to day.** `npx playwright` only does
anything once Playwright itself is installed as a devDependency (Блок 4) — the allow
rule pre-approves running it, it doesn't install it.

## What's denied — and why

- **`git push` is blocked outright.** This used to be a rule stated in prompt text only
  — something an assistant was asked to honor, not something it was prevented from
  doing. Now it's enforced by the tool. Lift it by hand (edit this file) once a push is
  actually intended; don't add a broader `allow` rule to work around it.
- **Reading `.env` (root or nested) is blocked.** This frontend doesn't itself hold
  secrets, but the rule is kept identical across both repos rather than special-cased,
  so one settings file can be copied to the other without editing it.
- **Reading `evidence-storage/**` is blocked.** That path doesn't exist in this repo
  (it's the backend's uploaded-certificate-document directory) — kept for the same
  copy-without-editing reason as above; a rule denying a nonexistent path is a no-op,
  not a risk.

## `.claude/settings.local.json`

Anything a user approves with "don't ask again" during a session lands in
`.claude/settings.local.json`, not `settings.json` — that file is per-machine, per-user
scratch state and stays in `.gitignore`. `settings.json` itself is committed: the
permission *policy* is part of the project, same as `.gitignore` or `package.json`.

## Running the e2e suite (Блок 4)

See the "e2e" section of the main `README.md` for what needs to be running (backend on
`:8080`, frontend dev server — Playwright's own `webServer` config starts this for you)
and where screenshots land (`e2e/screenshots/`, gitignored except the one committed
reference set — see that directory's own note).
