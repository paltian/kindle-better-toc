# Better TOC for Kindle Cloud Reader (Firefox)

[English](README.md) · **Deutsch**

Zeigt im Kindle-Web-Reader (read.amazon.com / .de / .co.uk) das Inhaltsverzeichnis als feste Leiste
am linken Rand an, statt im Kindle-Menü, das sich immer wieder schließt.

- Beim ersten Öffnen eines Buchs liest die Erweiterung das Verzeichnis einmal aus dem Kindle-Menü,
  samt der Position jedes Kapitels, und speichert es pro Buch (ASIN). Dafür öffnet sie das Menü einmal
  unsichtbar, was bei langen Verzeichnissen ein paar Sekunden dauern kann. Danach erscheint es sofort.
- Klick auf einen Eintrag: Die Erweiterung springt über Kindles eigene Navigation (`moveToPosition`)
  direkt an die Kapitelposition – ohne das Kindle-Menü zu öffnen.
- Zwei Markierungen:
  - **gelb**: der zuletzt über die Leiste angesprungene Eintrag (bleibt beim Blättern stehen),
  - **blauer Balken, fett**: das Kapitel der aktuellen Leseposition. Die Erweiterung liest dafür
    zweimal pro Sekunde die Leseposition des Readers und ordnet sie den Kapitelpositionen zu – rein
    lesend, ohne das Menü zu öffnen. Die Liste scrollt mit, solange die Maus nicht über der Leiste ist.
- Ersatzweg: Sind keine Kapitelpositionen verfügbar (etwa nach einem Umbau durch Amazon), springt die
  Erweiterung wie früher über das unsichtbar geöffnete Kindle-Menü und schaut dort nach dem Umblättern
  nach dem aktuellen Kapitel.
- Knöpfe: ↻ Verzeichnis neu einlesen · ◎ Leseposition beim Blättern mitführen · ⇔ Reader neben die
  Leiste schieben (aus: Leiste liegt über dem Reader) · « einklappen. Die Auswahlliste begrenzt die
  angezeigten Ebenen.
  Die Breite lässt sich am rechten Rand der Leiste ziehen.

Die Erweiterung verändert nur die Darstellung der Seite. Sie liest keine Buchinhalte und
sendet nichts irgendwohin. Gespeichert wird nur lokal (Verzeichnis und Einstellungen).
Den Kopierschutz der Bücher berührt sie nicht.

> Dies ist ein privates, inoffizielles Projekt. Es steht in keiner Verbindung zu Amazon.
> „Kindle“ ist eine Marke von Amazon.com, Inc. oder verbundenen Unternehmen.

## Installieren

Aus dem Firefox-Add-on-Store: **[Better TOC for Kindle Cloud Reader](https://addons.mozilla.org/firefox/addon/kindle-better-toc/)** – oder selbst gebaut:

### Selbst gebaut (Firefox ESR, Developer Edition, Nightly)

1. `about:config` öffnen und `xpinstall.signatures.required` auf `false` setzen
   (das geht nur in ESR, Developer Edition und Nightly).
2. `about:addons` öffnen, dann im Zahnrad-Menü „Add-on aus Datei installieren…“ wählen
   und `kindle-better-toc.xpi` auswählen.

Zum Ausprobieren ohne Installation: `about:debugging#/runtime/this-firefox` öffnen,
„Temporäres Add-on laden…“ wählen und `manifest.json` auswählen. Das gilt nur bis zum Neustart.

## Paket neu bauen

    zip -r -q -X -FS kindle-better-toc.xpi manifest.json content.js push.css _locales icons/icon.svg

Danach die Version in `manifest.json` erhöhen und die Datei erneut installieren.

## Wenn es nach einem Amazon-Update nicht mehr geht

Alle Stellen, an denen die Erweiterung den Reader erkennt, stehen oben in `content.js` in `SEL`:
den Knopf für das Inhaltsverzeichnis (`data-testid="top_menu_table_of_contents"`), das Menü
(`ion-menu.side-menu`), die Einträge (`.toc-item-button`, `.chapter-title`) und die
Fortschrittsleiste (`#kr-scrubber-bar`, Ersatz für die Leseposition). Dazu kommen React-Interna, die
über Eigenschaftsnamen gesucht werden: `tocNode.position` an den Menü-Einträgen, `currentPosition` im
Zustand des Readers und der Navigations-Kontext mit `moveToPosition` (siehe `positionOf`,
`readerPosition`, `readerNavigation` in `content.js`).

## Lizenz

MIT, siehe [LICENSE](LICENSE).
