# Better TOC for Kindle Cloud Reader (Firefox)

**English** · [Deutsch](README.de.md)

Shows the table of contents of the Kindle Cloud Reader (read.amazon.com / .de / .co.uk) as a
permanently visible sidebar on the left – instead of Kindle's own menu, which keeps closing.

![Sidebar next to the reader](store/screenshot-1.png)

- **Read once per book:** the first time you open a book, the extension reads the table of contents
  from the Kindle menu, including the position of every chapter, and stores it locally per book
  (ASIN). To do so it opens the menu once, invisibly; with long tables of contents this can take a
  few seconds. After that the sidebar appears instantly.
- **Jump to a chapter:** click an entry. The extension uses Kindle's own navigation
  (`moveToPosition`) – the Kindle menu is not opened.
- **Two markers:**
  - **yellow:** the entry you last jumped to (stays put while you turn pages),
  - **blue bar, bold:** the chapter of your current reading position. The extension reads the
    reader's position twice per second and maps it to the chapter positions – read-only, without
    opening the menu. The list scrolls along unless the mouse is over the sidebar.
- **Fallback:** if chapter positions are not available (e.g. after Amazon changes the reader), the
  extension falls back to opening the Kindle menu invisibly to jump and to look up the current
  chapter after turning pages.
- **Buttons:** ↻ re-read the table of contents · ◎ follow the reading position (off: the blue bar is
  hidden) · ⇔ move the reader next to the sidebar (off: the sidebar overlaps the reader) · « collapse.
  The drop-down limits the levels shown; drag the right edge of the sidebar to change its width.

The extension only changes how the page is displayed. It does not read book content, does not touch
the books' copy protection, and sends nothing anywhere. Data is stored locally only (tables of
contents and settings).

> This is an unofficial personal project, not affiliated with Amazon.
> Kindle is a trademark of Amazon.com, Inc. or its affiliates.

The user interface is available in English and German (following the browser language).

## Install

From the Firefox Add-ons site: **[Better TOC for Kindle Cloud Reader](https://addons.mozilla.org/firefox/addon/kindle-better-toc/)** – or build it yourself:

### Build it yourself (Firefox ESR, Developer Edition, Nightly)

    zip -r -q -X -FS kindle-better-toc.xpi manifest.json content.js push.css _locales icons/icon.svg

1. Open `about:config` and set `xpinstall.signatures.required` to `false` (only possible in ESR,
   Developer Edition and Nightly).
2. Open `about:addons`, choose “Install Add-on From File…” in the gear menu and select
   `kindle-better-toc.xpi`.

To try it without installing: open `about:debugging#/runtime/this-firefox`, click “Load Temporary
Add-on…” and select `manifest.json`. This lasts until Firefox restarts.

## When Amazon changes the reader

Everything the extension relies on is listed at the top of `content.js` in `SEL`: the
table-of-contents button (`data-testid="top_menu_table_of_contents"`), the menu
(`ion-menu.side-menu`), the entries (`.toc-item-button`, `.chapter-title`) and the progress bar
(`#kr-scrubber-bar`, fallback for the reading position). In addition, React internals are located by
property name: `tocNode.position` on the menu entries, `currentPosition` in the reader's state and the
navigation context with `moveToPosition` (see `positionOf`, `readerPosition`, `readerNavigation` in
`content.js`).

## License

MIT, see [LICENSE](LICENSE).
