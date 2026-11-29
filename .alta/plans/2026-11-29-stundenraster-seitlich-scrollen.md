---
title: Stundenraster - Tage seitlich scrollen, mit Einrasten und fester Stundenleiste (VCAL-003)
status: in-progress
created: 2026-11-29
summary: amZettel will im Stundenraster am Handy Tage frei seitlich schieben, am Tagesanfang einrasten, eine Achse je Geste und eine feste Stundenleiste, auch in WebKit. Die Bibliothek bekommt dafür einen virtualisierten Modus dayScroll (Preview) mit Meldung des ersten sichtbaren Tags; amZettel baut seinen Umbau danach zurück.
---

# Stundenraster: Tage seitlich scrollen, mit Einrasten (VCAL-003)

Quelle: amZettel, `docs/calendar-library-hour-grid-wishes.md` (29.11.2026), Wunsch VCAL-003. amZettel baut das heute
um das Raster herum (`src/shared/calendar/FamilyHours.vue`, `family-skin.css`, Abschnitt „Days in an hour grid“).

## Voraussetzungen

- [x] PR `feat(calendar): eventDrag(false) …` gemergt (#117): Termine lassen Touch durch, `.coar-time-grid__body` ist
      `overflow: clip` (kein Scroll-Container, der die sticky Stundenleiste fängt), Band-Ecke in voller Höhe.
- [x] PR `perf(calendar): a tap on an event no longer lays out every day …` gemergt (#118): Layout je Tag gecacht, ein
      Raster mit einem Monat Tagen bleibt flüssig.
- [x] Branch `feat/calendar-day-scroll` von `origin/develop` nach beiden Merges.

## Ziel

```ts
builder.dayMode('multiDay').timeGridRange({ anchor: 'cursor', span: 2, filter: 'all', step: 2 })
  .dayScroll(true)                                  // Preview
  .onVisibleDaysChange(({ first, last }) => …);     // meldet, schreibt den date-Ref nicht
api.scrollToDate(day);                              // gleitet hin
```

- Tage seitlich frei schieben, mit Schwung, Einrasten am Tagesanfang, auch nach einem Schwung über mehrere Tage.
- Eine Achse je Geste: senkrecht = Stunden, seitlich = Tage.
- Stundenleiste, Kopf und Ganztags-Band bleiben fest, auch in WebKit.
- Virtualisiert: ein Fenster von Tagen, das unbemerkt nachrückt, nie alle Tage auf einmal.
- Nur vertikale Ausrichtung (Tage als Spalten), ohne Ressourcen. `swipeNavigation` ist dabei aus.

## Entscheidung (29.11.2026, Maintainer): eigene Geste

Gebaut wird die eigene Geste (rechte Spalte), nach dem Merge von PR 1 und PR 2. Die Abwägung:

| | Nativ: `overflow-x: auto` + `scroll-snap-type: x mandatory` am Scroller, `scroll-snap-align: start` an den Spalten | Eigene Geste: `touch-action: pan-y`, seitlich per Pointer-Events, eigenes Gleiten (rAF) |
|---|---|---|
| Schwung, Gefühl | das der Plattform | nachgebaut, auf jeder Plattform gleich |
| Achsensperre | Chrome Android hat „Rails“, iOS-WebKit nicht verlässlich | eigene Regel (10 px, doppelt so weit seitlich wie senkrecht) |
| Nachrücken des Fensters | `scrollLeft` setzen bricht den Schwung in iOS ab: nur nach dem Ende (`scrollend`) | jederzeit, die Position gehört uns |
| Risiko | weniger Code; Verhalten je Browser | mehr Code; amZettel hat es am Pixel erprobt |

Umsetzung auf Basis von `usePageSwipe` (er hat Schwelle, Tap-Erkennung und Einrasten schon) als „freier“ Modus:
Offset statt Seitenwechsel, Einrasten am nächsten Tagesanfang, Schwung bis zu vier Tage. Sie verhält sich auf iOS und
Android gleich, und das Fenster rückt ohne Sprung nach.

## Schritte

- [x] Builder: `dayScroll(boolean)` (Preview; ein Schalter statt eines Spec-Objekts, Einrasten ist immer am Tag),
      `onVisibleDaysChange(fn)`, Typ `VisibleDaysChangeHandler` exportiert. `api.scrollToDate` erreicht das Raster über
      einen eigenen internen Kanal (`_setDayScrollToDate`), weil `CoarCalendar` `_setScrollToDate` mit seinem Verteiler belegt.
- [x] `CoarTimeGridSurface`: eine Position in Tagen ab dem ersten Tag des Bereichs treibt Fenster (sichtbar + je 2× Puffer + 1)
      und Versatz; `builder.state.date` wird nicht geschrieben, ein neues Cursor-Datum startet dort neu.
- [x] Geste: eigene Komposition `useDayScroll` (statt `usePageSwipe` zu erweitern: Zustand und Regeln sind andere) mit
      Achsensperre (10 px, 2:1), nicht-passivem `touchmove` gegen das Mitscrollen, Schwung bis 4 Tage, rAF-Gleiten,
      Abfangen mitten im Gleiten, Mausrad/Trackpad, `prefers-reduced-motion`.
- [x] Nachrücken: das Fenster folgt der Position im selben Render, ohne Sprung (dank #118 rechnet nur der neue Tag sein Layout).
- [x] Sticky: entfällt. Die Stundenleiste bewegt sich nicht; Kopf, Band und Spalten verschieben sich gemeinsam unter ihr
      (`--coar-time-grid-swipe-x` in Prozent der eigenen Breite), Körper und Kopfzeile schneiden ab.
- [x] Der Versatz wird pro Frame direkt am Element gesetzt, ohne Vue-Render des Rasters.
- [x] Termin-Fenster: ausgerichtete Blöcke von zwei Fensterlängen, Nachbarn vorgewärmt (Loader- und Serien-Modus).
- [x] Docs: Abschnitt „Scrolling days sideways“ in `day-view.md` (Preview), Setter in `coar-calendar.md`, `pnpm skill:sync`;
      Playground-Seite `/calendar-day-scroll`.
- [x] Tests: Unit `useDayScroll.test.ts`, Komponente `timeGridDayScroll.test.ts`, E2E `calendar-day-scroll.spec.ts`
      (Chromium per CDP; Tipp in WebKit-Tablet und -Phone).
- [x] Visueller Vergleich: neue Story `day-scroll-phone` (nur mobile, Phone-Viewport), 5× stabil; keine `--default-`-Baseline geändert. Bewusst ohne Präfix `calendar-`: `enterprise-preset-parity.spec.ts` nimmt jede `calendar-`-Story auch in der Default-Darstellung, und unter einer 844 px hohen Phone-Story färbt das Theme den Seitenhintergrund.
- [ ] Am Gerät: Pixel (Chrome-WebView) und iPhone-Simulator (WKWebView); amZettel-Team gibt Rückmeldung an einer Beta.

## Was amZettel danach entfernt

Fenster und Nachrücken, das eigene Gleiten, die Touch-Behandlung und die Überschreibungen in `family-skin.css`.