# Wartenummer 1.000.000 – Spielkonzept

**In einem Satz:** Du ziehst im Amt für Alles die Nummer 1.000.000 und beschließt, die 999.999 Leute vor dir eben selbst abzufertigen.

First-Person, stilisiertes 3D, Solo oder Online-Koop (1–8), Browser (später per Electron/Tauri verpackbar). Deutsch und Englisch. Ziel: 2–3 h für schnelle Spieler.

## Warum das trägt
- **Sichtbares Ziel:** Eine gigantische Schlange windet sich über den Vorplatz, durch den Park und spiralförmig um das kolossale Amt bis zu Schalter 1 ganz oben. Sie wird sichtbar kürzer.
- **Leute sind das Hindernis:** Wo die Schlange verschwindet, wird Bauland frei.
- **Neugier:** Niemand in der Schlange weiß noch, wofür er ansteht.
- **Eskalation:** Von „ein Zettel, ein Stempel" bis „Formularkanonen und Menschenkatapulte".

## Kernschleife
1. **Papier** holen → 2. zu **Formular** drucken → 3. **stempeln** → 4. am **Schalter** abgeben.
Jeder abgegebene Zettel fertigt Leute ab: Zähler sinkt, Groschen kommen rein, die Leute ziehen glücklich ab.
Zuerst alles per Hand (tragen, stempeln mit Timing, werfen), dann mit frei platzierbaren Maschinen und Bändern, Personal, Strom und Veredelung.

## Systeme
| System | Idee |
|---|---|
| Handarbeit | Greifen, Stapel tragen, Stempeln mit Timing-Ring (perfekt = Bonus), Formulare direkt auf Leute werfen, Leute anrempeln |
| Produktion | Papier → Formular → gestempelt, als echte Gegenstände auf Bändern |
| Veredelung | Laminieren, Binden, Goldsiegel, Kopieren. Hebt `value` eines Formulars (deckt mehr Leute ab, bringt mehr) |
| Schalter | Verbrauchen gestempelte Formulare, erzeugen Fortschritt und Groschen |
| Andrang (flow) | Schalter brauchen Nachschub an Leuten. Laufbänder, Rutschen und Kanonen erhöhen ihn: der zweite Engpass |
| Strom | Globales Angebot/Bedarf, Unterversorgung bremst alles proportional |
| Laune | Kaffee, Pflanzen, Katze, Musik. Bestimmt Tempo von Personal und Trinkgeld |
| Personal | Praktikanten tragen Dinge zwischen Maschinen |
| Forschung | Upgradebaum in 6 Ästen, wird mit Groschen gekauft |
| Passierscheine | Meilenstein-Währung für dauerhafte Sondergenehmigungen (Spielstil-Entscheidungen) |
| Ereignisse | Drängler, Mittagspause, Inspektor, Papierstau, Reisebus, Goldener Antragsteller … kurze, freiwillige Chancen, nie frustrierend |
| Erfolge | ca. 40, geben kleine Boni |

## Kapitel (verbleibende Leute)
| # | Name | Bis | Ziel-Spielzeit (schnell) | Neu |
|---|---|---|---|---|
| 1 | Das Ende der Schlange | 999.500 | 0–12 min | Handarbeit, Klapptisch, erstes Tragen/Werfen |
| 2 | Der Vorplatz | 990.000 | 12–35 min | Bänder, Drucker, Stempelautomat, Strom |
| 3 | Der Park | 900.000 | 35–65 min | Personal, Laune, Veredelung |
| 4 | Die Terrassen | 600.000 | 65–100 min | Rohrpost, Kanonen, Andrang |
| 5 | Der Turm | 100.000 | 100–135 min | Mega-Maschinen, Goldsiegel |
| 6 | Schalter 1 | 0 | 135–160 min | Finale |

## Finale
Bei 0 stehst du endlich vor Schalter 1. „Ihnen fehlt Formular 27B." Du fertigst ein goldenes 27B aus den besten Stationen deiner eigenen Fabrik und stempelst es per Hand. Die Beamtin nimmt es, stempelt, steht auf, gibt dir ihre Mütze und geht in Pension. Du setzt dich. Draußen zieht jemand Nummer 1.000.001. **„Der Nächste, bitte."**
Danach: freies Weiterspielen und „Neue Schicht" (NG+) mit dauerhaften Dienstgraden.

## Koop
Gemeinsame Kasse, gemeinsame Fabrik, eigene Hände. Stapel einander zuwerfen, sich gegenseitig mit der Menschenkanone verschießen, Emotes, Namensschilder. Der Bedarf skaliert nicht mit der Spielerzahl: mehr Kollegen heißt schlicht schneller fertig.

## Kein Prestige-Reset im Hauptspiel
Wer eine Fabrik gebaut hat, will sie nicht verlieren. Dauerhafte Entscheidungen laufen über Passierscheine, der Reset kommt erst freiwillig nach dem Ende.

## Look
Warmes, dunstiges Nachmittagslicht, weiche Schatten, Pastell-Brutalismus: cremefarbener Beton, Terrakotta, Salbeigrün, Messing, tiefes Amtsblau. Dicke, abgerundete Formen mit Fasen. Kapselförmige Figuren mit Glupschaugen, bunten Hüten/Frisuren und kleinen, vom Körper gelösten Händen. UI wie Amtspapier: Karteikarten, Stempel, Reiter. Eigenständig, keine Kopie von Assets, Texten oder Figuren anderer Spiele.

## Ton
Trocken, liebevoll-absurd. Das Amt ist nie böse, nur sehr, sehr gründlich.

## Selbsterklärend
Immer genau ein aktuelles Ziel im HUD mit Wegmarkierung in der Welt. Neue Systeme erscheinen erst, wenn sie gebraucht werden. Jede Maschine zeigt mit Symbol, was ihr fehlt.
