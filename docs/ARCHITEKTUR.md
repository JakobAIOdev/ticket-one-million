# Architektur

TypeScript (strict), Three.js, Preact + Signals fürs UI, Vite, Vitest, Playwright. Keine externen Assets: Geometrie, Texturen und Audio entstehen prozedural, damit Stil und Rechte in einer Hand bleiben.

## Grundregeln
1. `src/shared/types.ts` ist der Vertrag. Nur der Lead ändert ihn. Fehlt etwas: im eigenen Modul lösen und im Abschlussbericht melden.
2. Die Simulation (`src/sim`, `src/content`) ist reines TypeScript ohne DOM/Three und läuft headless und deterministisch (Seed-RNG im State, kein `Math.random`/`Date`).
3. Zustand ändert sich **nur** über `sim.dispatch(cmd)` und `sim.tick()`. Views lesen `sim.state` und hören auf Events.
4. Jeder sichtbare Text läuft über `t(key, params)` aus `src/shared/i18n.ts`; Texte in `src/content/i18n/{de,en}.ts`, UI-eigene in `src/ui/i18n.ts`.
5. Jedes Modul exportiert eine Factory (unten) und besitzt nur seinen Ordner.

## Factories
| Ordner | Export | Signatur |
|---|---|---|
| sim | `createSim` | `(seed?: number) => Sim` |
| content | `MACHINES`, `UPGRADES`, `PERMITS`, `ACHIEVEMENTS` | `Record<MachineId, MachineDef>`, Arrays |
| world | `createWorld` | `(ctx: RenderCtx, sim: Sim) => WorldView` |
| crowd | `createCrowd` | `(ctx: RenderCtx, sim: Sim, world: WorldView) => CrowdView` |
| machines | `createMachines` | `(ctx: RenderCtx, sim: Sim) => MachinesView` |
| player | `createPlayer` | `(ctx: RenderCtx, sim: Sim, world: WorldView, machines: MachinesView, crowd: CrowdView, avatars: AvatarsView, audio: AudioApi, canvas: HTMLCanvasElement) => PlayerView` |
| net | `createNet` | `(local: Sim) => NetSession` |
| net | `createAvatars` | `(ctx: RenderCtx, net: NetSession, world: WorldView) => AvatarsView` |
| server | `server/relay.ts` | Node-Relay (WebSocket), eigenständig startbar |
| ui | `mountUi` | `(root: HTMLElement, sim: Sim, host: UiHost, audio: AudioApi) => { update(dt: number): void; dispose(): void }` |
| audio | `createAudio` | `(sim: Sim) => AudioApi` |
| app | `main.ts` | verdrahtet alles (Lead) |

`RenderCtx`, Palette und Materialien liegen in `src/shared/render.ts`, Queue-Pfad in `src/shared/queuePath.ts` (beides Lead).

## Budget
60 fps bei 1080p auf einem M1 mit Qualität „medium": < 400 Draw Calls, < 2,5 Mio. Dreiecke. Alles Wiederholte wird instanziert. Keine Allokationen in Per-Frame-Schleifen.

## Multiplayer (1–8 Spieler, Koop)
- **Deterministischer Lockstep.** Jeder Client rechnet dieselbe Simulation. Der Host ordnet Befehle einem Tick zu und verteilt sie, der Relay-Server leitet nur weiter und kennt keine Spiellogik.
- Beitritt: Host schickt `sim.save()` samt Tick, danach laufen nur noch Befehle. Regelmäßig `checksum()`-Vergleich, bei Abweichung neuer Snapshot.
- Determinismus: keine `Math.random`, `Date`, `performance`, keine Iteration über unsortierte Objektschlüssel mit wechselnder Reihenfolge, keine `Math.sin/cos/pow/exp` in der Simulation, deren Ergebnis zwischen Browsern abweichen kann (Potenzen über Multiplikationsschleifen).
- Geteilt: Groschen, Forschung, Passierscheine, Fabrik. Pro Spieler: getragener Stapel, Name, Farbe.
- Position und Blickrichtung sind `Presence`, nie Teil der Simulation.
- Solo braucht keinen Server. Koop startet man mit `npm run relay` (LAN oder eigener Server).
- Eingehende Netzwerkdaten sind nicht vertrauenswürdig: Schema, Größe und Rate prüfen, Namen nur als Text rendern.
- Verlässt der Host das Spiel, können die anderen ihren Stand lokal weiterspielen.
