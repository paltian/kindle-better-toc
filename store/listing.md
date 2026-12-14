# Store listing (addons.mozilla.org)

Texts to paste into the Developer Hub. Name and description in the package come from `_locales`.

- **Name:** Kindle Chapter Sidebar (TOC) (en) / Kindle Inhaltsverzeichnis Plus (de) – keep in sync with `extName` in `_locales`
- **Slug:** kindle-better-toc (max. 30 characters) – https://addons.mozilla.org/firefox/addon/kindle-better-toc/
- **Platforms:** Firefox (desktop) only, not tested on Android. Do not add `gecko_android` to the
  manifest: AMO treats it as "compatible with Firefox for Android".
- **Source code upload:** not needed (no build step, no minifier)
- **Categories:** Other
- **Tags:** not offered for this add-on in the Developer Hub
- **License:** MIT
- **Homepage:** https://github.com/paltian/kindle-better-toc
- **Support site:** https://github.com/paltian/kindle-better-toc/issues
- **Privacy policy:** not needed – the extension collects and transmits no data
  (`data_collection_permissions: none`).
- **Icon:** `icons/icon-128.png`
- **Screenshots:** `store/screenshot-1.png`, `store/screenshot-2.png` (1280×800; book pages blurred)

## English

Search terms people use: Kindle TOC, Kindle contents, Kindle table of contents, Kindle chapters. Keep them in
the summary and the first sentence of the description – AMO weights name and summary most.

**Summary** (max. 250 characters)

> Kindle TOC sidebar: shows the table of contents (TOC) of the Kindle Cloud Reader permanently next to the book, highlights the current chapter and jumps to any chapter instantly.

**Description**

> A permanent table of contents (TOC) for the Kindle Cloud Reader (read.amazon.com). Kindle's own contents menu closes again and again – this extension shows all chapters in a fixed sidebar next to the book.
>
> • Click an entry to jump straight to the chapter.
> • A blue bar marks the chapter you are currently reading and moves along as you turn pages.
> • A yellow marker shows the entry you last jumped to, so you can find your way back.
> • Limit the list to chapters or a few levels, resize or collapse the sidebar.
> • The reader moves next to the sidebar (two-page layout stays fully visible) – or let the sidebar overlap it.
>
> The table of contents is read once per book from Kindle's own menu and stored locally. The extension does not read book content, does not touch copy protection and sends no data anywhere.
>
> English and German user interface.
>
> This is an unofficial project and not affiliated with Amazon. Kindle is a trademark of Amazon.com, Inc. or its affiliates.

## Deutsch

**Zusammenfassung** (max. 250 Zeichen)

> Zeigt das Inhaltsverzeichnis des Kindle-Web-Readers als dauerhaft sichtbare Seitenleiste, markiert das aktuelle Kapitel und springt sofort zu Kapiteln. Inoffiziell, keine Verbindung zu Amazon.

**Beschreibung**

> Das Inhaltsverzeichnis im Kindle Cloud Reader von Amazon (read.amazon.com) steckt in einem Menü, das sich immer wieder schließt. Diese Erweiterung zeigt es als feste Leiste neben dem Buch.
>
> • Klick auf einen Eintrag springt direkt zum Kapitel.
> • Ein blauer Balken markiert das Kapitel, in dem du gerade liest, und wandert beim Blättern mit.
> • Eine gelbe Markierung zeigt den zuletzt angesprungenen Eintrag, damit du zurückfindest.
> • Liste auf Kapitel oder einige Ebenen begrenzen, Leiste in der Breite ändern oder einklappen.
> • Der Reader rückt neben die Leiste (die Doppelseite bleibt vollständig sichtbar) – oder die Leiste liegt darüber.
>
> Das Inhaltsverzeichnis wird einmal pro Buch aus Kindles eigenem Menü gelesen und lokal gespeichert. Die Erweiterung liest keine Buchinhalte, berührt den Kopierschutz nicht und sendet keine Daten.
>
> Oberfläche auf Deutsch und Englisch.
>
> Inoffizielles Projekt, keine Verbindung zu Amazon. Kindle ist eine Marke von Amazon.com, Inc. oder verbundenen Unternehmen.

## Notes for reviewers

> The extension runs a single content script on the Kindle Cloud Reader (read.amazon.com and regional variants). No remote code, no minification, no network requests, only the `storage` permission.
>
> To avoid re-opening Kindle's slow table-of-contents menu, the content script reads three values from the page's React component data via `wrappedJSObject` (read-only, located by property name): `tocNode.position` of the menu entries (chapter positions, read once per book), `currentPosition` in the reader state (polled twice per second to highlight the current chapter), and calls the page's own `moveToPosition(position)` navigation function when the user clicks a chapter – the same function Kindle's own menu uses. It also reports a narrower `innerWidth` to the page while the sidebar takes up space, so the reader lays out its pages in the remaining area (`patchViewport` in `content.js`).
>
> The book content and its DRM are not accessed.
>
> Testing requires an Amazon account with at least one Kindle book (free books work), opened at https://read.amazon.com.
