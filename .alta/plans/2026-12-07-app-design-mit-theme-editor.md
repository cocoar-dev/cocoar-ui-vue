---
title: Apps gemeinsam gestalten – Theme Editor steuerbar, Mockup-Kit und MCP-Server
status: in-progress
created: 2026-12-07
summary: Ein Agent entwirft Mockups mit den echten Cocoar-Komponenten und steuert den Theme Editor über einen MCP-Server; der User dreht im selben Editor nach. Steuer-API, Doku, Mockup-Kit, MCP-Server und Skill sind gemergt (#123–#127). Offen sind Checkpoints im Editor und im Kit, der Abschluss der Abnahme, die Überarbeitung des Editors (mehr Tokens, bessere Gliederung) und von Grund auf neue Presets.
---

# Apps gemeinsam gestalten: Theme Editor steuerbar, Mockup-Kit und MCP-Server

## Ziel

Ein Satz wie „Mach ein Mockup für eine Zeiterfassungs-App“ soll genügen. Der Agent

1. weiß, welche Komponenten, Parameter und Tokens es gibt (Skill `cocoar-vue-ui`, existiert),
2. kennt die **Gestaltungsmöglichkeiten** des Themes und nutzt sie, statt Cocoar im Standard-Look zu nehmen,
3. baut das Mockup mit den **echten Komponenten** und schlägt ein Theme vor,
4. **dreht am Theme Editor, während der User zusieht**, und liest zurück, was der User selbst nachgezogen hat.

Ergebnis einer Sitzung: die Screens als `.vue`-Dateien und eine `theme.json`, aus der die CSS für die echte App entsteht.

```mermaid
flowchart LR
  A["Agent"] -- "MCP-Tools" --> S["MCP-Server cocoar-theme"]
  S <-- "WebSocket" --> M["Mockup (Vite-App)<br/>echte Komponenten + Theme Editor"]
  U["User"] -- "Regler, Notizen" --> M
  M -- "theme.json, Änderungen" --> S
  M -- "theme.css" --> APP["echte App"]
```

## Ausgangslage (geprüft auf `origin/develop @ da5ab6fc`)

- **Der Theme-Vertrag existiert.** `packages/ui/src/theme/role-theme.ts`: `CoarRoleTheme` (`tokens`, `mobileTokens`, `roles`) und `serializeRoleTheme(selector, theme)`. Alles Abgeleitete rechnet `styles/tokens/derived.css`. Presets: `ENTERPRISE_THEME`, `COMPACT_THEME`.
- **Der Theme Editor ist nicht Teil des veröffentlichten Pakets.** `packages/ui/package.json` hat keinen Export `./theme-editor`; `@cocoar/vue-ui/theme-editor` ist nur ein Vite-Alias in `apps/docs/.vitepress/config.ts:53` und `apps/playground/vite.config.ts:15`. `packages/ui/src/index.ts` exportiert nur `CoarThemeScope`.
- **Der Zustand des Editors ist ein Modul-Singleton** (`theme-editor/theme-editor-state.ts`): Refs für rund 45 Regler (`DEFAULTS`: 5 Grundfarben, Radius- und Spacing-Skala, Dichte, Radius und Schatten pro Komponente, Feld-Padding, Schriften, Motion), dazu Paletten- und Semantik-Overrides getrennt für hell und dunkel, fünf Presets (`enterprise`, `saas`, `playful`, `minimal`, `compact`), `applyPreset`, `setRoleValue`, `themeFileCss`, `downloadCSS`. Eine Schnittstelle zum Laden oder Melden von Werten gibt es nicht; nach außen geht nur „Download CSS“.
- **Die Doku erklärt die Möglichkeiten nicht.** `apps/docs/guide/theming.md` behandelt die fünf Grundfarben; der Skill gibt das als „Theming is a handful of base colors“ weiter. Presets und Regler kommen dort nicht vor.
- **Page-Artifacts scheiden für das Mockup aus:** kein `eval`/`new Function`, also kein Vue-Template-Compiler zur Laufzeit. Eine Vite-App im CodeAlta-Browser kann `.vue`-Dateien und hat die Annotate-Toolbar.

## Entscheidungen

Mit der Freigabe des Plans am 2026-12-07 gelten die Empfehlungen.

- [x] **E1 – Wo leben Mockup-Vorlage und MCP-Server?** Empfehlung: zwei neue Pakete in diesem Repo, `packages/mockup-kit` (`@cocoar/vue-mockup-kit`: Vite-Plugin, Shell-Komponente, Vorlage) und `packages/theme-mcp` (`@cocoar/theme-mcp`, Bin `cocoar-theme-mcp`). Sie versionieren mit der Bibliothek und brauchen deren Theme-Code. Alternative: eigenes Repository.
- [x] **E2 – Theme Editor veröffentlichen?** Empfehlung: ja, als Subpath `@cocoar/vue-ui/theme-editor` mit Preview-Badge. Ohne das kann keine App außerhalb dieses Repos den Editor einbinden.
- [x] **E3 – Format von `theme.json`.** Empfehlung: die Regler des Editors (`controls`) plus Overrides, nicht das fertige `CoarRoleTheme`. Das bleibt lesbar und der Diff „was hat der User geändert“ wird verständlich. `toRoleTheme()` leitet daraus ab.
- [x] **E4 – Design-System-Artifact `cocoar-ds`** (liegt lokal unter `artifacts/`, von git ignoriert): behalten für Folien und Berichte im Cocoar-Look, oder löschen? Empfehlung: behalten, nicht weiter ausbauen, nicht ins Repo.

## Schritte

Jeder Schritt ist ein eigener Pull Request nach AGENTS.md (Branch von `origin/develop`, Titel als Conventional Commit, `pnpm lint && pnpm typecheck && pnpm build`, `pnpm test` als Hintergrundjob).

### 1. Steuer-API des Theme Editors (gemergt, #123) – `feat(ui): theme editor can be driven and read from code (Preview)`

- [x] Subpath-Export `./theme-editor` in `packages/ui/package.json` und im Build (`src/theme-editor.ts`: `CoarThemeEditor` als Default, Controller, Typen, `serializeRoleTheme`); die Aliasse in Docs und Playground zeigen jetzt auf diesen Einstieg. Die Doku nannte den Import schon, das Paket lieferte ihn nicht. Die Styles des Editors stecken im Einstieg selbst (Vite-Plugin `themeEditorStyles` in `packages/ui/vite.config.ts`) und nicht in `dist/index.css`: Wer den Editor nicht importiert, trägt nichts davon.
- [x] `THEME_CONTROLS` (`theme-controls.ts`): die Regler als Daten – `id`, `label`, `group` (Brand, Radius, Spacing, Density, Component radius, Component shadow, Typography, Motion), `type` (`color` | `number` | `select` | `font`), `options` bzw. `min`/`max`/`step`, `default`, die betroffenen `--coar-*`-Tokens. Das Panel liest seine Optionslisten (`RADIUS_OPTIONS`, `SHADOW_OPTIONS`, `FONT_OPTIONS_*`, `DENSITY_OPTIONS`) aus derselben Quelle, damit Beschreibung und Oberfläche nicht auseinanderlaufen.
- [x] `useThemeEditorController()` (`theme-editor-controller.ts`) über dem bestehenden Zustand:
  - `getState()` / `setState(patch)` – `{ preset, scheme, controls, palette, semantic, schemeColors, roleValues }`; ein Patch gilt ganz oder gar nicht, `CoarThemeEditorError.issues` nennt jede Stelle. `fieldPaddingX: null` schaltet den Regler ab, `preset: null` entspricht `reset()`.
  - `applyPreset(id)`, `reset()`, `setScheme('light' | 'dark')`.
  - `toRoleTheme()`, `toCss(name)` (die Datei von „Download CSS“ für `.coar-theme--<name>`).
  - `onChange(listener)` mit `source: 'user' | 'api'`, damit die Brücke Änderungen des Users von denen des Agents unterscheidet.
  - `open(section?)` / `close()`: Panel öffnen und einen Abschnitt zeigen (`data-te-section` an den 13 Akkordeons).
  - Ändern setzt einen gemounteten Editor voraus; mit `hideDarkToggle` gehört hell/dunkel der App, `setScheme` lehnt dann ab.
- [x] Tests (`theme-editor-controller.test.ts`): Round-trip `getState` → `setState` → gleiche CSS für alle fünf Presets; Validierung; `source` richtig gesetzt; Abschnitt im Panel; bestehende Editor-Tests unverändert grün. Im Playground und gegen das gebaute Paket im Browser geprüft. Ein Review (Sub-Agent) fand sieben Mängel im Controller; alle behoben und getestet, dabei `source: 'app'` ergänzt.
- [x] Doku: Abschnitt „Driving the editor from code“ auf `apps/docs/foundations/theming.md`, Preview-Badge; `pnpm skill:sync`.
- [x] Visual: `node apps/playground/scripts/visual.mjs` – kein Bild geändert (506 Vergleiche; sechs Kalender-Stories liefen im ersten Lauf unter Parallel-Last in die Wartezeit und bestehen einzeln).

> [!WARNING]
> Der Zustand ist heute ein Modul-Singleton mit einem Editor pro Seite. Der Controller übernimmt das so (eine Instanz); mehrere Editoren pro Seite sind nicht Teil dieses Plans.

### 2. Doku „Den Look einer App gestalten“ (gemergt, #124) – `docs: guide to shaping an app's look with presets and theme controls`

- [x] Neue Seite `apps/docs/guide/app-look.md`: was ein Theme alles verändert, die fünf Presets als Live-Demo (`AppLookPresets.vue` steuert den Editor der Seite über den Controller) mit Einsatzzweck, die Regler nach Gruppe mit Wirkung, drei durchgespielte Beispiele (z. B. Behörden-Fachanwendung, Consumer-App, dichtes Dashboard), Weg vom Editor zur `theme.css` in der App.
- [x] `guide/theming.md` verweist darauf; der Satz „a handful of base colors“ in der Skill-Einleitung (`apps/docs/skill/SKILL.header.md`) wird ersetzt durch: erst Preset und Regler, Grundfarben sind ein Teil davon.
- [x] `pnpm skill:sync`, `pnpm skill:check`; Seite in Sidebar und `sections.mjs`.

### 3. Mockup-Kit (gemergt, #125) – `chore(mockup-kit): mockup shell with a live theme editor bridge (private package)`

> [!IMPORTANT]
> Das Paket ist `private`: Laut `RELEASING.md` muss die erste Version eines neuen Pakets von Hand auf npm
> veröffentlicht werden, bevor die Pipeline es übernimmt; ein öffentliches Paket ohne diesen Schritt ließe den
> nächsten Release-Lauf scheitern. Bis dahin wird es aus einem Checkout benutzt (`init` verlinkt die Pakete).
> Veröffentlichen ist ein eigener Schritt des Maintainers: `private` entfernen, erste Version von Hand,
> `node scripts/release/trust-npm.mjs`; der Titel jenes Pull Requests ist dann `feat(mockup-kit)`.

- [x] `packages/mockup-kit` (`@cocoar/vue-mockup-kit`):
  - **Vite-Plugin** `cocoarMockup({ name, dir })` (`./vite`): liefert der Seite das gespeicherte Theme (`virtual:cocoar-mockup`), schreibt `theme.json` und `coar-theme--<name>.css` bei jeder Änderung, reicht eine von Hand geänderte `theme.json` an die offene Seite weiter, schreibt Adresse und Token nach `.cocoar-mockup/bridge.json`. Statt eines eigenen WebSockets läuft alles über den Socket von Vite; für Tools gibt es `POST /__cocoar-mockup/call` (nur von diesem Rechner, mit Token, feste Methodenliste).
  - **`<CoarMockupShell>`** und `createMockup()`: Leiste für Screen, Gerät (Phone = 390 px mit `.coar-mobile`, Tablet 820 px) und hell/dunkel, Screens aus `src/screens/*.vue`, Theme Editor und Overlay-Host; Adresse `#/<screen>?device=…`.
  - **Vorlage** `template/` (im Workspace lauffähig) und `cocoar-mockup init <ordner>`; `pnpm export` für den statischen Stand.
- [x] Tests: 21 Unit-Tests (Brücke, `init`); `apps/playground/e2e/mockup-kit.spec.ts` (7 Tests gegen den echten Dev-Server: Aufruf von außen → Seite und Dateien; abgelehnte Werte; Screen/Gerät/Schema; Änderung im Panel → `theme.json`, Neuladen; von Hand geänderte, fehlerhafte und ungültige Datei; Änderung ohne offene Seite; zwei offene Seiten).
- [x] Review (Sub-Agent): sechs Befunde behoben – ungültige `theme.json` galt als „nichts gespeichert“, abgelehnte Hand-Änderung wurde später überschrieben, mehrere Seiten überschrieben einander, CSS-Datei konnte veralten, Socket nahm ungeprüfte Inhalte von überall an (jetzt nur Seiten dieses Rechners, Form- und Größenprüfung, Antworten nur von der gefragten Seite), Verbindung der Shell konnte hängen bleiben. Bleibt: Ein anderes lokales Programm, das sich mit dem Socket des Dev-Servers verbindet, kann die beiden Theme-Dateien ändern (README „Who can reach it“). Dafür ist das Kit im Playground eingebunden (`/mockup-kit`), weil `ci.yml` zum Visual-Harness gehört und keinen eigenen Job bekommt.
- [x] README des Pakets. Die Doku-Seite `guide/mockups.md` folgt mit der Veröffentlichung: Eine öffentliche Seite über ein Paket, das man nicht installieren kann, würde in die Irre führen.

### 4. MCP-Server (gemergt, #126) – `chore(mockup-kit): MCP server to drive the theme editor of a running mockup`

Abweichung vom Plan: kein eigenes Paket `theme-mcp`, sondern das Kommando `cocoar-mockup mcp` im Kit. Der Server ist
ohne die Brücke des Kits nutzlos, und jedes weitere Paket bräuchte eine Erstveröffentlichung von Hand.

- [x] `packages/mockup-kit/src/mcp/`: MCP über stdio, von Hand geschrieben (JSON-RPC 2.0, eine Nachricht pro Zeile; `initialize`, `ping`, `tools/list`, `tools/call`), ohne SDK-Abhängigkeit. Gegen den offiziellen Client (`@modelcontextprotocol/sdk` 1.32.2) geprüft.
- [x] Elf Tools über `.cocoar-mockup/bridge.json`:

| Tool | Zweck |
| --- | --- |
| `mockup_status` | Läuft der Dev-Server, ist die Seite offen, wo liegen die Dateien |
| `describe_theme_controls` | Presets, Regler mit Typ, Bereich oder Optionen und Standard, Abschnitte, Screens, Geräte |
| `get_theme` | Theme und Ansicht; aus `theme.json`, wenn keine Seite offen ist |
| `set_theme` | Patch anwenden (geprüft, ganz oder gar nicht); `show` öffnet den Abschnitt im Editor |
| `apply_preset`, `reset_theme` | Preset laden; alle Änderungen entfernen |
| `show` | Screen, Gerät, hell/dunkel |
| `open_editor` | Panel an einem Abschnitt öffnen oder schließen |
| `mark_proposal` | Aktuellen Stand als Vorschlag des Agents festhalten (`.cocoar-mockup/proposal.json`) |
| `get_user_changes` | Unterschied zum Vorschlag: `{ path, proposed, now }` je Wert |
| `export_css` | Wo die CSS-Datei liegt und wie eine App sie benutzt |

- [x] Ändern geht immer über die offene Seite, wo der Editor prüft. Anders als zuerst geplant schreibt der Server ohne offene Seite kein Theme in die Datei: Er hätte keine Prüfung dafür. Lesen (`get_theme`, `get_user_changes`) geht ohne Seite aus `theme.json`.
- [x] Tests: Protokoll, Tools mit nachgestelltem Dev-Server, Diff (Unit); ein Browser-Test im Playground führt die Tools gegen die echte Seite aus (Vorschlag, Änderung im Panel, `get_user_changes`).
- [x] README: Abschnitt „Designing with an AI agent“; die Vorlage bringt `.mcp.json` mit.
- [x] Review (Sub-Agent): keine Sicherheitslücke; behoben, wo ein Tool Falsches melden konnte – „gespeichert“ trotz unbrauchbarer `theme.json` (Antworten tragen jetzt `saved` und eine Warnung), Fehler nach angewendetem Patch, eigene Änderungen des Agents als die des Users, stiller Rückfall auf die Datei, liegen gebliebene `bridge.json` eines beendeten Servers (Prozessprüfung, Zeitlimit); dazu Stapel-Nachrichten, Nachrichten ohne Id und ein abgebrochener Client im Protokoll.
- [x] Behoben: `cocoar-mockup` lief nicht über den Link in `node_modules/.bin` (seit #125), also auch nicht `pnpm exec cocoar-mockup init`.

### 5. Skill `cocoar-mockup` (gemergt, #127) – `ci: skill for designing an app mockup together with the user`

- [x] `.alta/skills/cocoar-mockup/SKILL.md` (interner Skill; **nicht** unter `skills/`, das mit `@cocoar/vue-ui` ausgeliefert wird): fragen (Zweck, Nutzer, Geräte, Marke, wichtigste Screens) und eine Richtung nennen → Mockup mit `init` anlegen, Dev-Server als Hintergrundjob, Seite öffnen → Screens mit echten Komponenten → Look über die MCP-Tools setzen (`mockup_status`, `describe_theme_controls`, `set_theme` in einem Patch, `show`, `mark_proposal`), mit Rückfall auf die HTTP-Brücke → übergeben und den Zug beenden → `get_user_changes` lesen, Absicht übertragen → Dateien, die bleiben. Dazu eine Tabelle „was ein Theme entscheidet“ und eine Liste, was zu unterlassen ist.
- [x] `AGENTS.md`: Zeile in der Aufgabentabelle; README des Kits verweist auf den Skill.
- [x] Benutzerweite Nutzung im Skill beschrieben (Ordner nach `~/.agents/skills/` verlinken, `npx @cocoar/vue-ui skill -g`). Eingerichtet wird das auf dem Rechner des Maintainers, nicht im Repository.

### 6. Abnahme

Sitzung „Abnahme: Mockup Zeiterfassung“ vom 2026-12-07, Auftrag in einem Satz, Mockup unter `tmp/abnahme-zeiterfassung`.

- [x] Erster Teil: Der Agent fand den Skill, legte das Mockup mit dem Kit an, wählte `playful` mit eigenem Akzent, abgestimmten Statusfarben, Onest und angehobener Radius-Skala und begründete es; vier Screens (784 Zeilen) mit 15 verschiedenen `Coar…`-Komponenten, ohne fest codierte Farben, Größen oder Rundungen; Vorschlag markiert.
- [ ] Zweiter Teil: Der Maintainer verstellt Regler und markiert eine Stelle; der Agent benennt die Änderungen und überträgt die Absicht. Wartet auf Schritt 8 (Checkpoints), damit es zugleich deren Probe ist.
- [ ] `theme.css` aus dem Mockup in einer leeren Vue-App: gleiche Darstellung (Screenshot-Vergleich eines Screens).
- Befunde, die in Schritt 8 behoben werden:
  - **„Reset“ im Editor setzte im Mockup auf den nackten Standard und überschrieb `theme.json`.** Das Theme des Mockups lebt nur in der Schicht des Editors; „ohne Editor“ ist dort der Standard. Führt zu den Schritten 7 und 8.
  - Der MCP-Server wurde nicht benutzt: Der Agent wollte keine `.mcp.json` ins Repository legen und nahm die HTTP-Brücke.
  - Ein Mockup innerhalb eines pnpm-Workspace braucht `pnpm install --ignore-workspace`; das steht nirgends.
  - `CoarTimePicker` ist exportiert, aber nicht dokumentiert (vorgeschlagene Aufgabe `9g7z`).

### 7. Checkpoints im Theme Editor – `feat(ui): checkpoints in the theme editor, and no reset button (Preview)`

Der Editor legt seine Änderungen als Schicht über die Tokens der Seite. Daraus folgen drei Arten von „zurück“, die sich nicht überschneiden:

| Eintrag | Wo | Wirkung |
| --- | --- | --- |
| Ausgangsstand | Checkpoints, immer zuerst | Entfernt die Schicht des Editors; die Seite zeigt ihre eigenen Tokens. Nichts gespeichert, nicht löschbar. |
| Library default | Presets, erste Karte | Setzt den Standard-Look aktiv, auch über ein eigenes Theme der App. |
| Benannte Checkpoints | Checkpoints | Gespeicherte Stände, von einer Person oder einem Tool. |

- [ ] Modell und Controller: `editor.checkpoints` mit `list`, `add(name, { by })`, `restore(id)`, `rename`, `remove`, `replace(list)`, `onChange`; ein Checkpoint ist `{ id, name, createdAt, by: 'user' | 'agent' | 'auto', theme }` mit dem Zustand des Editors ohne Schema. Ablage austauschbar (`use(store)`): Vorgabe `localStorage`, das Kit setzt seine eigene.
- [ ] Panel: oben zwei Tabs, **Presets** und **Checkpoints**; die Regler bleiben darunter. Im Tab Checkpoints: „Checkpoint setzen“, „Ausgangsstand“ als fester erster Eintrag, darunter die Liste (neueste zuerst) mit Wiederherstellen, Umbenennen, Löschen und einer Kennzeichnung für Einträge eines Tools.
- [ ] Der Reset-Knopf im Kopf entfällt; die Rücksetz-Pfeile einzelner Regler bleiben. `reset()` des Controllers bleibt als „Ausgangsstand“.
- [ ] Tests (Unit, `compact-interaction.spec.ts` benutzt den Reset-Knopf), Doku (`foundations/theming.md`: „Resetting“ wird „Checkpoints“), `pnpm skill:sync`.
- [ ] Visual: Die Stories `compact-interaction-theme-editor-open` und `…-palette-editor-open` zeigen das offene Panel; ihre vier `--default-`-Bilder ändern sich. **Braucht das ausdrückliche OK des Maintainers für diesen Pull Request.**

Mit Blick auf Schritt 9 gebaut: Die Checkpoint-Logik hängt am Zustand und am Controller, nicht an der Form des Panels; die beiden Tabs sind wenig Oberfläche, die eine Neugliederung übersteht.

### 8. Checkpoints im Mockup-Kit und für den Agent – `chore(mockup-kit): checkpoints, and what the acceptance run found`

- [x] Kit: `checkpoints.json` neben `theme.json` (über die Brücke gelesen und geschrieben, an alle offenen Seiten verteilt; eine unbrauchbare Datei bleibt liegen und die Seite sagt es). Öffnet die Seite mit einem gespeicherten Theme, setzt das Kit den Checkpoint „On opening“: genau einen, einmal je Seitenaufruf, erneuert, wenn das Theme ein anderes war, und unberührt, wenn die Seite ohne Theme öffnet (nach „Starting point“ und Neuladen bleibt also der Rückweg).
- [x] MCP: neue Tools `list_checkpoints`, `save_checkpoint`, `restore_checkpoint`; `mark_proposal` setzt zusätzlich einen Checkpoint `by: 'agent'`; `get_user_changes` vergleicht mit dem Vorschlag oder einem genannten Checkpoint. **Abweichung:** `.cocoar-mockup/proposal.json` bleibt als Vergleichsbasis (`{ checkpoint, theme }`). Ein Checkpoint ändert sich nie; nur die Basis folgt den späteren Änderungen des Agents. Der erste Entwurf ließ den Checkpoint mitlaufen und machte ihn damit als Rückkehrpunkt wertlos (vom Browser-Test gefunden).
- [x] Befunde aus Schritt 6: `cocoar-mockup tool [<name> [<json>]] --project <ordner>` ruft ein Tool einmal aus der Shell auf, ohne dass ein MCP-Server im Projekt eingetragen wird; `init` erkennt einen umgebenden pnpm-Workspace und nennt `pnpm install --ignore-workspace`; README, Vorlage und Skill auf Checkpoints umgestellt.
- [x] Review (Sub-Agent): sieben Befunde behoben – „On opening“ ging bei erneutem Mounten und nach „Starting point“ + Neuladen verloren; eine unbrauchbare `checkpoints.json` sah wie gespeichert aus; die Brücke prüfte lockerer als der Editor; alte `proposal.json` galt als „kein Vorschlag“; `mark_proposal` stapelte gleichnamige Checkpoints. Bleibt: Die Liste wird als Ganzes geschrieben; eine Seite, die gerade lädt, kann die Ergänzung einer anderen verpassen.
- [ ] Danach Schritt 6 zu Ende führen.

### 9. Editor überarbeiten: was veränderbar ist, und wie er gegliedert ist

Eigener Abschnitt mit eigener Durchsicht, bevor gebaut wird. Ziel des Maintainers: Viele Tokens sind im Editor nicht erreichbar; kommen sie dazu, muss das Panel leichter zu überblicken sein als heute.

- [ ] Inventur: welche `--coar-*`-Eingaben es gibt (rund 1365 Variablen in `styles/tokens`, davon die Eingaben eines Role Themes), welche der Editor heute anbietet (37 Regler, 25 „Values of this theme“, Paletten- und Semantik-Ebene) und welche fehlen; je fehlender Eingabe: gehört sie in ein Theme oder ist sie Sache einer einzelnen Komponente.
- [ ] Vorschlag zur Durchsicht: Gliederung nach Absicht (Marke, Form, Raum, Schrift, Tiefe, Bewegung, Komponenten), Suche, was „Advanced“ ist, wie der Editor aussieht.
- [ ] Umsetzung: Das Panel entsteht aus den Reglern als Daten (`THEME_CONTROLS`), sodass ein neuer Regler ein Eintrag ist und kein Stück Template. Der Controller und der MCP-Server bekommen neue Regler damit ohne weiteres Zutun.

### 10. Presets von Grund auf neu

Nach Schritt 9, damit die Presets alles nutzen, was ein Theme setzen kann; vorher gestaltete müssten danach noch einmal angefasst werden.

- [ ] Fünf bis sechs Presets nach Produkttyp, jedes vollständig durchgestaltet (Farbe, Form, Raum, Dichte, Tiefe, Schrift, Bewegung), sodass man sieht, was die Bibliothek kann.
- [ ] Gemeinsam im Mockup: Kandidaten als Checkpoints, der Maintainer dreht nach; in die Bibliothek kommt, was er freigibt.
- [ ] Die heutigen Ids (`enterprise`, `saas`, `playful`, `minimal`, `compact`) stehen in der Doku und in Tests: Umbenennen oder Entfernen ist ein Bruch und wird als solcher behandelt (`!`, Migrationshinweis). `enterprise` bleibt als „Library default“ der Standard-Look.

## Reihenfolge und Abhängigkeiten

```mermaid
flowchart LR
  S1["1 Steuer-API"] --> S3["3 Mockup-Kit"] --> S4["4 MCP-Server"] --> S5["5 Skill"] --> S6a["6 Abnahme, Teil 1"]
  S2["2 Doku: Look gestalten"] --> S5
  S6a --> S7["7 Checkpoints im Editor"] --> S8["8 Checkpoints im Kit"] --> S6b["6 Abnahme, Teil 2"]
  S8 --> S9["9 Editor überarbeiten"] --> S10["10 Presets neu"]
```

Die Schritte 1 bis 5 sind gemergt (#123 bis #127). Die Checkpoints kommen vor der Überarbeitung des Editors, weil sie den gemeinsamen Ablauf sofort tragen und ihre Logik unabhängig von der Form des Panels ist. Die Presets kommen zuletzt: Ihr Vokabular ist das, was der Editor nach Schritt 9 setzen kann.

## Nicht Teil dieses Plans

- Mehrere Theme Editoren auf einer Seite, Themes pro `CoarThemeScope` im Editor.
- Ein Mockup-Format ohne Build (Page-Artifact mit Render-Funktionen).
- Ausbau des Design-System-Artifacts `cocoar-ds` zu einer Komponentenreferenz: Diese Rolle hat der Skill `cocoar-vue-ui`.
- Veröffentlichung auf npm: läuft wie immer über Beta und Release-Skill.

## Risiken

- **Neue Pakete im Release-Ablauf** (`mockup-kit`, `theme-mcp`): geprüft. `scripts/release/lib.mjs` nimmt jedes nicht private Paket unter `packages/*`; ein neues braucht eine erste Veröffentlichung von Hand (`RELEASING.md`). Deshalb bleiben beide zunächst `private`.
- **API-Fläche des Editors**: Was einmal exportiert ist, bindet. Deshalb Preview und ein schmaler Controller statt der internen Refs.
- **Visual-Harness**: Schritt 1 und 3 dürfen keine Datei aus `VISUAL_HARNESS` und keine bestehende Story ändern; neue Stories nur als neue Einträge.
- **Sicherheit der Brücke**: nur `localhost`, Token, keine Ausführung von Code aus Nachrichten – nur Reglerwerte, gegen `THEME_CONTROLS` geprüft.
