# Balance

How the numbers were tuned and what the headless bot measured. Every figure below is a bot result, not a playtest with people.

Run it: `npm run balance -- players=1 seeds=8` (add `verbose` for a minute-by-minute log). A full solo game takes about 6 s.
`tests/sim-balance.test.ts` plays one solo game and fails if the pacing drifts far off.

## Results

Eight solo seeds, three each for two and four players. Times are game minutes, lowest to highest seed.

| End of chapter | Target (CONCEPT) | 1 player | 2 players | 4 players |
|---|---|---|---|---|
| 1 | 12 | 11-12 | 8-9 | 6-7 |
| 2 | 35 | 25-27 | 19-20 | 15-19 |
| 3 | 65 | 51-57 | 42-44 | 38-42 |
| 4 | 100 | 86-100 | 73-82 | 72-80 |
| 5 | 135 | 111-135 | 110-112 | 103-104 |
| Finished | 160 | 119-143 (median 130.5) | 120-125 | 112-114 |

| Check | Goal | Solo result |
|---|---|---|
| First automation (self-pulling press) | about 4-5 min | 2-4 min |
| Paper tree | about 4-5 min | 4-6 min |
| First line that runs without hands | - | 6-8 min |
| Longest time without a purchase | 3 min at most | 69-132 s |
| Largest share of all spending in one item | none dominates | 8-21 % (people cannon or gold sealer) |
| Purchases / research levels / permits | - | 596-636 / 155-166 / 13 |

Who serves the people (solo): mega counter 36 %, counter 23 %, drive-in 18 %, folding table 15 %, double counter 8 %, cannons and pigeons 4 %. Before the late machines were reworked, folding tables served 47-50 %.

## Targets missed

- **Chapters 2 to 5 end earlier than the concept says**, and the whole game takes 130 instead of 160 minutes for the bot. That is the current target (130-140 min for a fast player).
- **Nobody buys the tunnel.** The bot plans without crossings, so its price (80) is a guess. Actual Gold, Thread Binding and One for the Archive are skipped in about half of the solo runs, because they come late.
- **Four players are hardly faster than two** from chapter 4 on. Building is limited by money, not by hands.

## What the bot assumes

- Walking at 90 % of the player's speed; 1.6 s to place a machine, 0.45 s per belt, 1.2 s per level, 3.5 s per menu visit.
- About 6 s to read about anything new, about 3 s of thought before each purchase, and 12 % idle moments in which it does nothing for 2 to 12 s.
- Stamping by hand: 55 % perfect, 40 % plain, 5 % missed.
- It notices events after about 5 s and answers 70 % of them.
- It ranks purchases by estimated gain per Groschen with an error of up to 45 % either way, and never saves for longer than 75 s.
- From chapter 2 on, it counts on hands being free for manual work 35 % of the time.
- It builds stages up to three machines wide with splitters and mergers, adds copiers, joins lines by tube mail to one big counter, and pulls down old lines for a refund when it runs out of room. It never uses tunnels.
- In co-op the bots share one plan and rarely get in each other's way. Real groups will be less tidy.

It is quick and never lost, so read it as a fast player. A first-time player should take longer; how much longer is unknown.

## Levers

| Lever | Where | Note |
|---|---|---|
| `FLOW_DISTANCE` | `src/sim/tuning.ts` | The queue ends farther away each chapter, so ropes and slides bring fewer people. It changes gradually within a chapter. |
| `CASE_COVER` | `src/sim/tuning.ts` | From chapter 2 on people bring thicker cases, so a form covers fewer of them. Also gradual. The strongest lever for the length of chapters 3 to 5. |
| `COUNTER_COVER` | `src/content/machines.ts` | People per form by counter: folding table 1, counter 1.25, double 1.75, drive-in 2, mega 4. Makes better counters worth the space. Texts quote it. |
| `LEVEL_SPEED`, `LEVEL_COST` | `src/sim/tuning.ts` | What a level gives and costs. |
| Cost and growth | `src/content/machines.ts` | Belts stay flat; production grows 1.22 to 1.4 per copy, hand tools 1.6. |
| Multipliers | `src/content/upgrades.ts`, `permits.ts` | They multiply with each other, so small steps matter most here. Texts must quote the same numbers; a test checks this. |

Hand bonuses are multiplied with each other. Hero of the Office, Certified Handicraft and Paper Plane Course once grew so strong together that four-player runs ended in 75 minutes, so change them carefully. Smaller Print and Family Form (+25 % people per level) speed up the whole economy; `CASE_COVER` makes up for them.

## Trying things out

- One-off changes without editing files: `m3=1.4 u3=1.4` (prices of chapter 3 machines and upgrades), `case5=0.1 flow5=0.04` (end of chapter 5), `cover=1.25,1.75,2,4` (people per form at counter, double, drive-in, mega), `from=7` (first seed), `hours=1` (stop early).
- `saves=<folder>` writes real saves of the first seed at the start of chapters 3 to 6 and just before the finale, for looking at a late office in the game.
