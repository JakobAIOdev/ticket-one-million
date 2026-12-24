# Architecture

TypeScript (strict), Three.js, Preact + Signals for the UI, Vite, Vitest, Playwright. No external assets: geometry, textures and audio are procedural, which keeps style and rights in one hand.

## Ground rules
1. `src/shared/types.ts` is the contract. Only the lead changes it. If something is missing, solve it in your module and report it.
2. The simulation (`src/sim`, `src/content`) is plain TypeScript without DOM/Three, runs headless and deterministic (seeded RNG in the state, no `Math.random`/`Date`).
3. State changes **only** through `sim.dispatch(cmd)` and `sim.tick()`. Views read `sim.state` and listen to events.
4. All visible text goes through `t(key, params)` from `src/shared/i18n.ts`; content texts in `src/content/i18n/en.ts`, UI texts in `src/ui/i18n.ts`. English is the only shipped language.
5. Each module exports a factory (below) and owns only its folder.

## Factories
| Folder | Export | Signature |
|---|---|---|
| sim | `createSim` | `(seed?: number) => Sim` |
| content | `MACHINES`, `UPGRADES`, `PERMITS`, `ACHIEVEMENTS` | `Record<MachineId, MachineDef>`, arrays |
| world | `createWorld` | `(ctx: RenderCtx, sim: Sim) => WorldView` |
| crowd | `createCrowd` | `(ctx: RenderCtx, sim: Sim, world: WorldView) => CrowdView` |
| machines | `createMachines` | `(ctx: RenderCtx, sim: Sim) => MachinesView` |
| player | `createPlayer` | `(ctx: RenderCtx, sim: Sim, world: WorldView, machines: MachinesView, crowd: CrowdView, avatars: AvatarsView, audio: AudioApi, canvas: HTMLCanvasElement) => PlayerView` |
| net | `createNet` | `(local: Sim) => NetSession` |
| net | `createAvatars` | `(ctx: RenderCtx, net: NetSession, world: WorldView) => AvatarsView` |
| server | `server/relay.ts` | Node relay (WebSocket), runs standalone |
| ui | `mountUi` | `(root: HTMLElement, sim: Sim, host: UiHost, audio: AudioApi) => { update(dt: number): void; dispose(): void }` |
| audio | `createAudio` | `(sim: Sim) => AudioApi` |
| app | `main.ts` | wires everything (lead) |

`RenderCtx`, palette and materials live in `src/shared/render.ts`, the queue path in `src/shared/queuePath.ts` (both lead).

## Budget
60 fps at 1080p on an M1 at "medium" quality: < 400 draw calls, < 2.5 M triangles. Everything repeated is instanced. No allocations in per-frame loops.

## Multiplayer (1–8 players, co-op)
- **Deterministic lockstep.** Every client runs the same simulation. The host assigns commands to a tick and distributes them; the relay server only forwards and knows no game logic.
- Joining: the host sends `sim.save()` with its tick, after that only commands. Regular `checksum()` comparison, a fresh snapshot on mismatch.
- Determinism: no `Math.random`, `Date`, `performance`, no iteration over object keys whose order can differ, no `Math.sin/cos/pow/exp` in the simulation, since results may differ between browsers (use multiplication loops for powers).
- Shared: Groschen, research, permits, factory. Per player: carried stack, name, colour.
- Position and view direction are `Presence`, never part of the simulation.
- Solo needs no server. Co-op starts with `npm run relay` (LAN or your own server).
- Incoming network data is untrusted: check schema, size and rate, render names as text only.
- If the host leaves, the others can continue their state locally.
