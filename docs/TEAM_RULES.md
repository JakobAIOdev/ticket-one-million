# Team Rules for All Agents

Read first: `docs/CONCEPT.md`, `docs/ARCHITECTURE.md`, `src/shared/*`, `src/content/machines.ts`.

**Language.** Everything in English: game, code, comments, commits, docs, reports.

**Ownership.** Write only in your own folder. `src/shared/`, `src/app/`, `package.json`, configs and `docs/{CONCEPT,ARCHITECTURE,TEAM_RULES}.md` belong to the lead. Footprints, ports and categories in `machines.ts` are fixed. If you need more from the contract: solve it locally and report it. Do not install anything.

**Coordinators** first fix the split within their folder (files per worker, internal types), then start 2–4 workers in parallel, check their results themselves, integrate and deliver. Workers do not start further agents. Do small things yourself.

**Work independently.** Other modules are being built at the same time and may be missing. Visual modules build their own test page `dev/<module>.html` + `dev/<module>.ts` with fake state per `types.ts`.

**Git.** Branch `main`. Only the lead pushes. Commit only your own paths: `git add <paths> && git commit -m "..." -- <paths>`. On `index.lock` wait briefly and retry, do not delete the file. No stash, reset, checkout, rebase, clean. Do not change the git identity. Commits run solely under the repo's configured identity: no `Co-Authored-By`, no "Generated with" lines, no mention of AI tools in commit messages.

**Go easy on the machine.** At most one dev server (own port) and one headless browser per team at a time. Stop both at the end, only the ones you started. Temporary files go into the team folder of the session scratchpad.

**Stay fast.** Avoid slow commands: check scripts in about a minute, independent checks in parallel in one call, reuse the browser. Never skip a check for that reason.

**Done means:** `npx tsc --noEmit` without errors in your folder, own tests green, visuals checked and improved by looking at Playwright screenshots yourself. No TODO stubs. No assets, texts or characters from other games.

**Report** (max 40 lines): what works and how it was checked, what does not work or is unchecked, deviations from the contract, wishes for other teams.

**Privacy.** No names, emails or paths of the user in code, texts or network requests.

| Team | Folders | Port |
|---|---|---|
| Sim & Content | `src/sim`, `src/content`, `tools/balance*`, `tests/sim*`, `docs/BALANCE.md` | – |
| World & Crowd | `src/world`, `src/crowd`, `dev/{world,crowd}*` | 5181 |
| Machines | `src/machines`, `dev/machines*` | 5182 |
| Player & Net | `src/player`, `src/net`, `server`, `tests/{player,net}*`, `dev/{player,net}*` | 5183 (relay 8791) |
| UI & Audio | `src/ui`, `src/audio`, `tests/ui*`, `dev/{ui,audio}*` | 5184 |
