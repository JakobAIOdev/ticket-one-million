# Teamregeln für alle Agents

Zuerst lesen: `docs/KONZEPT.md`, `docs/ARCHITEKTUR.md`, `src/shared/*`, `src/content/machines.ts`.

**Besitz.** Nur im eigenen Ordner schreiben. `src/shared/`, `src/app/`, `package.json`, Configs und `docs/{KONZEPT,ARCHITEKTUR,TEAMREGELN}.md` gehören dem Lead. Grundflächen, Ports und Kategorien in `machines.ts` sind fix. Brauchst du mehr vom Vertrag: lokal lösen und im Bericht melden. Nichts installieren.

**Koordinatoren** legen zuerst die Schnitte im eigenen Ordner fest (Dateien pro Worker, interne Typen), starten dann 2–4 Worker parallel, prüfen deren Ergebnis selbst, integrieren und liefern. Worker starten keine weiteren Agents. Kleinkram selbst machen.

**Unabhängig arbeiten.** Andere Module entstehen gleichzeitig und fehlen evtl. noch. Visuelle Module bauen eine eigene Testseite `dev/<modul>.html` + `dev/<modul>.ts` mit gefälschtem State nach `types.ts`.

**Git.** Lokales Repo, Branch `main`, kein Push, kein Remote. Nur eigene Pfade committen: `git add <pfade> && git commit -m "..." -- <pfade>`. Bei `index.lock` kurz warten und wiederholen, die Datei nicht löschen. Kein stash, reset, checkout, rebase, clean. Commit-Nachrichten enden mit:
`Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`

**Rechner schonen.** Pro Team höchstens ein Dev-Server (eigener Port) und ein Headless-Browser gleichzeitig. Am Ende beide beenden, nur die selbst gestarteten. Temporäres nur in `/private/tmp/claude-501/s/578617379994/scratchpad/<team>/`.

**Schnell bleiben.** Langsame Befehle vermeiden: Prüfskripte in etwa einer Minute, unabhängige Prüfungen parallel in einem Aufruf, Browser wiederverwenden. Keine Prüfung deshalb weglassen.

**Fertig heißt:** `npx tsc --noEmit` ohne Fehler im eigenen Ordner, eigene Tests grün, Visuelles per Playwright-Screenshot selbst angesehen und nachgebessert. Keine TODO-Stummel. Keine Assets, Texte oder Figuren aus anderen Spielen.

**Bericht** (max. 40 Zeilen): was funktioniert und wie geprüft, was nicht oder ungeprüft ist, Abweichungen vom Vertrag, Wünsche an andere Teams.

**Datenschutz.** Keine Namen, E-Mails oder Pfade des Nutzers in Code, Texten oder Netzwerkanfragen.

| Team | Ordner | Port |
|---|---|---|
| Sim & Inhalt | `src/sim`, `src/content`, `tools/balance*`, `tests/sim*`, `docs/BALANCE.md` | – |
| Welt & Menge | `src/world`, `src/crowd`, `dev/{world,crowd}*` | 5181 |
| Maschinen | `src/machines`, `dev/machines*` | 5182 |
| Spieler & Netz | `src/player`, `src/net`, `server`, `tests/{player,net}*`, `dev/{player,net}*` | 5183 (Relay 8791) |
| UI & Audio | `src/ui`, `src/audio`, `tests/ui*`, `dev/{ui,audio}*` | 5184 |
