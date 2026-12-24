# Balance

How the numbers were tuned and what the headless bot measured. Every figure below is a bot result, not a playtest with people.

Run it: `npm run balance -- players=1 seeds=8` (add `verbose` for a minute-by-minute log). A full solo game takes about 6 s.
`tests/sim-balance.test.ts` plays one solo game and fails if the pacing drifts far off.

## Results

Eight solo seeds, three each for two and four players. Times are game minutes, lowest to highest seed.

| End of chapter | Target (CONCEPT) | 1 player | 2 players | 4 players |
|---|---|---|---|---|
| 1 | 12 | 13-16 | 9-10 | 6-15 |
| 2 | 35 | 36-39 | 26-29 | 17-31 |
| 3 | 65 | 63-72 | 52-58 | 40-63 |
| 4 | 100 | 92-108 | 77-92 | 68-101 |
| 5 | 135 | 110-131 | 95-117 | 89-122 |
| Finished | 160 | 115-136 (median 120) | 100-122 | 94-127 |

| Check | Goal | Solo result |
|---|---|---|
| First purchase | under 3 min | 1.0-1.6 min (usually an upgrade; the first machines are free) |
| Longest time without a purchase | about 3 min at most | 77-141 s |
| Largest share of all spending in one item | none dominates | 8-18 % (people cannon or gold sealer) |
| Purchases / research levels / permits | - | 554-585 / 146-156 / 12-13 |

## Targets missed

- **The end comes early.** Chapters 1 to 4 land near the plan. Chapter 5 ends 4 to 25 minutes early, and half of the solo runs finish just under two hours. Raising costs barely helps: with 2.5x machine costs in chapter 4 and 4x in chapter 5, an earlier version still finished in 115-124 minutes, because the bot simply buys something else.
- **Early lines never retire.** In solo runs, folding tables serve 470,000 to 520,000 people. (All counters together pass one million, because they keep serving during the finale.) They stand at the end of automatic chapter 2 lines that the bot raises to level 5 and never rebuilds. A table that is 1.7x slower and steeper prices for levels 4 and 5 were both tried; tables still served 380,000 to 610,000 (solo and four players), so neither was kept. People may replace those lines; the bot cannot tell us.
- **Four players are hardly faster than two.** Building is limited by money, not by hands. Extra players mainly shorten chapters 1 to 3.
- **Parts the bot never tests.** In all eight solo runs it bought no copier, splitter, merger, tunnel, tube mail or storage, and none of Actual Gold, One for the Archive, Direct Mail and Overtime Pizza. It rarely buys the mega counter. It only builds straight lines and has no use for routing parts, so their prices are guesses.

## What the bot assumes

- Walking at 90 % of the player's speed; 1.6 s to place a machine, 0.45 s per belt, 1.2 s per level, 3.5 s per menu visit.
- About 6 s to read about anything new, about 3 s of thought before each purchase, and 12 % idle moments in which it does nothing for 2 to 12 s.
- Stamping by hand: 55 % perfect, 40 % plain, 5 % missed.
- It notices events after about 5 s and answers 70 % of them.
- It ranks purchases by estimated gain per Groschen with an error of up to 45 % either way, and never saves for longer than 75 s.
- From chapter 2 on, it counts on hands being free for manual work 35 % of the time.
- In co-op the bots share one plan and never get in each other's way. Real groups will be less tidy.

It is quick and never lost, so read it as a fast player. A first-time player should take longer; how much longer is unknown.

## Levers

| Lever | Where | Note |
|---|---|---|
| `FLOW_DISTANCE` | `src/sim/tuning.ts` | The queue ends farther away each chapter, so ropes and slides bring fewer people. It changes gradually within a chapter. |
| `LEVEL_SPEED`, `LEVEL_COST` | `src/sim/tuning.ts` | What a level gives and costs. |
| Cost and growth | `src/content/machines.ts` | Belts stay flat; production grows 1.22 to 1.35 per copy. |
| Multipliers | `src/content/upgrades.ts`, `permits.ts` | They multiply with each other, so small steps matter most here. Texts must quote the same numbers; a test checks this. |

Hand bonuses were cut late in tuning. Hero of the Office, Certified Handicraft and Paper Plane Course multiplied to such a degree that two of three four-player runs finished in 73 and 76 minutes, about half of it by throwing forms. The same seeds now take 94 and 127 minutes.
