'use strict';
// Kindle Inhaltsverzeichnis: feste Seitenleiste für den Kindle-Web-Reader.
// Das Verzeichnis wird einmal pro Buch aus dem Kindle-eigenen Menü gelesen (das nur existiert, solange
// es offen ist), samt der Kapitelpositionen aus den React-Daten des Menüs, und gespeichert. Danach braucht
// es das Kindle-Menü nicht mehr: Angesprungen wird über Kindles eigene Navigation (moveToPosition), das
// aktuelle Kapitel ergibt sich passiv aus der Leseposition des Readers. Fehlen die Positionen (etwa nach
// einem Umbau durch Amazon), wird wie früher über das unsichtbar geöffnete Kindle-Menü gesprungen und
// nachgeschaut.
(() => {
  const api = globalThis.browser;
  const SEL = {
    tocButton: 'ion-button[data-testid="top_menu_table_of_contents"]',
    menu: 'ion-menu.side-menu',
    entry: '.side-menu-content nav.toc-nav .toc-item-button',
    title: '.chapter-title',
    children: '.show-children',
    scrubber: '#kr-scrubber-bar',
    readerLayer: '[class*="kr-interaction-layer"]',
    renderer: '#kr-renderer',
  };
  const TRACK_DELAY = 1000; // Ersatzweg: so lange nach dem letzten Umblättern warten, dann im Menü nachschauen
  const POLL_MS = 500;      // so oft wird die Leseposition abgefragt
  const MIN_W = 180, MAX_W = 640;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const html = document.documentElement;
  // Texte aus _locales (Englisch als Standard, Deutsch je nach Browsersprache).
  const msg = (key, ...subs) => api.i18n.getMessage(key, subs) || key;

  let settings = { width: 320, collapsed: false, push: true, depth: 99, track: true };
  // current: zuletzt über die Leiste angesprungener Eintrag; position: Eintrag der aktuellen Leseposition
  // entries[].pos: Kindle-Position des Kapitelanfangs (gleiche Einheit wie die Fortschrittsleiste) oder null
  let book = null; // { asin, entries: [{ title, level, pos }], current, position }
  let busy = false;
  let hovering = false;     // Maus über der Leiste: dann nicht automatisch scrollen
  let ignoreTurnsUntil = 0; // eigene Sprünge lösen keine Positionsprüfung aus

  const asinOf = () => new URLSearchParams(location.search).get('asin');
  const titleOf = btn => norm(btn.querySelector(SEL.title)?.textContent) || norm(btn.getAttribute('aria-label'));
  const menuOpen = () => !!document.querySelector(SEL.menu)?.classList.contains('show-menu');

  async function waitFor(fn, timeout = 5000) {
    const end = Date.now() + timeout;
    for (;;) {
      const v = fn();
      if (v || Date.now() > end) return v;
      await sleep(100);
    }
  }

  // ---------- Kindle-Menü auslesen und bedienen ----------

  // Kindle-Position eines Eintrags aus den React-Daten des Menüs (tocNode.position).
  function positionOf(btn) {
    try {
      const raw = btn.wrappedJSObject;
      const key = Object.keys(raw).find(k => k.startsWith('__reactFiber'));
      for (let f = key && raw[key], n = 0; f && n < 12; f = f.return, n++) {
        const pos = f.memoizedProps?.tocNode?.position;
        if (typeof pos === 'number') return pos;
      }
    } catch {
      // React-Interna nicht erreichbar: dann ohne Positionen weiter
    }
    return null;
  }

  function readEntries() {
    let position = -1;
    const entries = [...document.querySelectorAll(SEL.entry)].map((btn, i) => {
      const title = titleOf(btn);
      // Kindle verschachtelt Unterkapitel im DOM nur eine Ebene tief: Ebene aus der Nummerierung
      // ("4.1.2 …" = Ebene 3) nehmen, sonst aus der Verschachtelung.
      const num = title.match(/^(\d+(?:\.\d+)*)\.?\s/);
      let level = 0;
      if (num) level = num[1].split('.').length - 1;
      else for (let p = btn.parentElement; p && !p.matches('nav'); p = p.parentElement) {
        if (p.matches(SEL.children)) level++;
      }
      const cur = btn.getAttribute('aria-current');
      if (cur && cur !== 'false') position = i;
      return { title, level, pos: positionOf(btn) };
    });
    return { entries, position };
  }

  function clickTocButton() {
    const host = document.querySelector(SEL.tocButton);
    if (!host) return false;
    (host.shadowRoot?.querySelector('button') || host).click();
    return true;
  }

  // Schließt das Kindle-Menü über Ionics eigene Methode, ohne Animation. Ionic ignoriert das Schließen,
  // solange die Öffnungsanimation läuft – deshalb wiederholen, bis es wirklich zu ist.
  async function closeMenu() {
    for (let i = 0; i < 10 && menuOpen(); i++) {
      try {
        document.querySelector(SEL.menu).wrappedJSObject.close(false);
      } catch {
        clickTocButton();
      }
      await waitFor(() => !menuOpen(), 300);
    }
    return !menuOpen();
  }

  // Ist gerade ein Kindle-Dialog, ein anderes Menü o. Ä. offen? Dann keine Prüfung im Hintergrund.
  const overlayOpen = () => [...document.querySelectorAll(
    'ion-menu.show-menu, ion-modal, ion-alert, ion-popover, ion-action-sheet, ion-loading, [role="dialog"], [role="alertdialog"]',
  )].some(el => !el.classList.contains('overlay-hidden') && el.getClientRects().length > 0);

  // Öffnet das Kindle-Menü (unsichtbar, falls es nicht schon offen war), führt fn aus und schließt es wieder.
  // selfClosing: Kindle schließt das Menü nach einem Eintrags-Klick selbst – dem kurz Zeit lassen.
  async function withMenu(fn, { selfClosing = false } = {}) {
    const wasOpen = menuOpen() && document.querySelector(SEL.entry);
    const focused = document.activeElement;
    if (!wasOpen) html.classList.add('ktoc-busy');
    try {
      if (!wasOpen) {
        if (!clickTocButton()) throw new Error(msg('errNoButton'));
        if (!await waitFor(() => document.querySelector(SEL.entry))) {
          throw new Error(msg('errNotOpened'));
        }
      }
      return await fn();
    } finally {
      if (!wasOpen) {
        if (selfClosing) await waitFor(() => !menuOpen(), 800);
        const closed = await closeMenu();
        await sleep(150);
        html.classList.remove('ktoc-busy');
        if (!closed) setStatus(msg('errNotClosed'));
        // Fokus zurückgeben, damit Blättern mit den Pfeiltasten weitergeht.
        if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
      }
    }
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    setStatus('');
    try {
      await fn();
    } catch (err) {
      setStatus(err.message);
    } finally {
      busy = false;
    }
  }

  const harvest = () => run(() => withMenu(async () => {
    const r = readEntries();
    if (!r.entries.length) throw new Error(msg('errNoEntries'));
    book.entries = r.entries;
    if (r.position >= 0) book.position = r.position;
    lastReaderPos = null; // mit den neuen Kapitelpositionen neu einordnen
    await saveBook();
    render();
  }));

  // Anspringen: direkt über Kindles eigene Navigation (moveToPosition), sonst über das Kindle-Menü.
  const go = i => run(async () => {
    const want = book.entries[i];
    ignoreTurnsUntil = Date.now() + 2500;
    let moved = false;
    if (typeof want.pos === 'number') {
      try {
        const nav = readerNavigation();
        if (nav) { nav.moveToPosition(want.pos); moved = true; }
      } catch {
        // Navigation nicht erreichbar: Menü-Weg
      }
    }
    if (!moved) {
      await withMenu(async () => {
        const btns = [...document.querySelectorAll(SEL.entry)];
        const btn = btns[i] && titleOf(btns[i]) === want.title ? btns[i] : btns.find(b => titleOf(b) === want.title);
        if (!btn) throw new Error(msg('errEntryMissing'));
        btn.click();
      }, { selfClosing: true });
    }
    book.current = book.position = i;
    await saveBook();
    render();
  });

  // Leseposition unsichtbar im Kindle-Menü nachschauen.
  const checkPosition = () => !overlayOpen() && run(() => withMenu(async () => {
    const r = readEntries();
    if (r.position < 0 || r.position === book.position) return;
    book.position = r.position;
    await saveBook();
    render();
  }));

  // ---------- Leseposition ----------
  const hasPositions = () => !!book?.entries.length && book.entries.every(e => typeof e.pos === 'number');

  // Letzter Eintrag, dessen Anfang vor oder auf der Position liegt (Einträge sind nach Position sortiert).
  function indexAt(value) {
    const es = book.entries;
    let lo = 0, hi = es.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (es[mid].pos <= value) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  // React-Fibers vom Reader-Element bis zur Wurzel. Der Verweis am DOM-Element kann auf die veraltete
  // Kopie des React-Baums zeigen; dann die jeweils aktuelle Kopie (alternate) nehmen.
  function readerFibers() {
    const raw = (document.querySelector(SEL.readerLayer) || document.querySelector(SEL.renderer))?.wrappedJSObject;
    const key = raw && Object.keys(raw).find(k => k.startsWith('__reactFiber'));
    if (!key) return [];
    const path = [];
    for (let f = raw[key]; f && path.length < 200; f = f.return) path.push(f);
    const top = path[path.length - 1];
    return top.stateNode && top.stateNode.current !== top ? path.map(f => f.alternate || f) : path;
  }

  // Kindles Navigations-Kontext (moveToPosition, moveToPage, …).
  function readerNavigation() {
    for (const f of readerFibers()) {
      const v = f.memoizedProps?.value;
      if (typeof v?.moveToPosition === 'function') return v;
    }
    return null;
  }

  // Aktuelle Kindle-Position: steht im Zustand einer React-Komponente des Readers (currentPosition).
  // Gesucht wird über Eigenschaftsnamen, weil sich die minifizierten Komponentennamen ändern.
  // Ersatz: der Wert der Fortschrittsleiste (die gibt es nur, solange die Fußzeile eingeblendet ist).
  function readerPosition() {
    try {
      for (const f of readerFibers()) {
        for (let s = f.memoizedState, i = 0; s && typeof s === 'object' && i < 30; s = s.next, i++) {
          const v = s.memoizedState?.currentPosition;
          if (typeof v === 'number') return v;
        }
      }
    } catch {
      // React-Interna nicht erreichbar: Fortschrittsleiste versuchen
    }
    const v = Number(document.querySelector(SEL.scrubber)?.getAttribute('value'));
    return Number.isFinite(v) && v > 0 ? v : null;
  }

  // Wird regelmäßig aufgerufen. Mit Kapitelpositionen rein passiv; ohne sie wird nach dem Umblättern
  // unsichtbar im Kindle-Menü nachgeschaut.
  let lastReaderPos = null, turnTimer = 0;
  function pollPosition() {
    if (!settings.track || !book?.entries.length) return;
    const value = readerPosition();
    if (value === null || value === lastReaderPos) return;
    const first = lastReaderPos === null;
    lastReaderPos = value;
    if (hasPositions()) {
      const i = indexAt(value);
      if (i >= 0 && i !== book.position) {
        book.position = i;
        saveBook();
        render();
      }
    } else if (!first && Date.now() >= ignoreTurnsUntil) {
      clearTimeout(turnTimer);
      turnTimer = setTimeout(() => { if (!busy) checkPosition(); }, TRACK_DELAY);
    }
  }

  // Öffnet die Person das Kindle-Menü selbst, übernehmen wir dort die Leseposition.
  function observeMenu(menu) {
    new MutationObserver(async () => {
      if (busy || !book || !menuOpen()) return;
      if (!await waitFor(() => document.querySelector(SEL.entry), 2000)) return;
      const r = readEntries();
      if (!r.entries.length) return;
      if (r.entries.length !== book.entries.length) book.entries = r.entries;
      if (r.position >= 0) book.position = r.position;
      await saveBook();
      render();
    }).observe(menu, { attributes: true, attributeFilter: ['class'] });
  }

  // ---------- Speicher ----------

  async function loadSettings() {
    const { settings: s } = await api.storage.local.get('settings');
    if (s) settings = { ...settings, ...s };
  }
  const saveSettings = () => api.storage.local.set({ settings });
  const saveBook = () => api.storage.local.set({
    ['book:' + book.asin]: { entries: book.entries, current: book.current, position: book.position },
  });

  // ---------- Leiste ----------

  const host = document.createElement('div');
  host.id = 'ktoc-host';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; font: 13px/1.35 system-ui, sans-serif; }
      :host([hidden]) { display: none !important; }
      [hidden] { display: none !important; }
      .panel, .tab { position: fixed; z-index: 2147483646;
        color: #222; background: #fafafa; box-sizing: border-box; }
      .panel { top: 0; left: 0; bottom: 0; width: var(--w); display: flex; flex-direction: column;
        border-right: 1px solid #ccc; }
      header { display: flex; align-items: center; gap: 2px; padding: 6px 6px 6px 10px;
        border-bottom: 1px solid #ddd; }
      header strong { flex: 1; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      button { font: inherit; color: inherit; cursor: pointer; }
      .icon { border: 1px solid transparent; background: none; padding: 2px 6px; border-radius: 4px; font-size: 14px; }
      .icon:hover { background: #e6e6e6; }
      .icon[aria-pressed="true"] { background: #dde7f5; border-color: #b5c8e6; }
      select { font: inherit; margin: 6px 10px 2px; }
      .status { margin: 0; padding: 4px 10px; color: #a32020; }
      .status:empty { display: none; }
      ol { list-style: none; margin: 0; padding: 4px 0; overflow: auto; flex: 1; }
      li button { display: block; width: 100%; text-align: left; border: 0; background: none;
        padding: 3px 10px 3px var(--indent); }
      li button:hover { background: #eaeaea; }
      li.l0 button { font-weight: 600; }
      li button.jumped { background: #ffe9a8; }
      li button[aria-current="location"] { font-weight: 700; box-shadow: inset 4px 0 #2f6fd0; }
      .resize { position: absolute; top: 0; right: -4px; width: 8px; height: 100%; cursor: ew-resize; }
      .tab { top: 40%; left: 0; border: 1px solid #ccc; border-left: 0; border-radius: 0 6px 6px 0;
        padding: 10px 4px; writing-mode: vertical-rl; }
      :focus-visible { outline: 2px solid #3b73c4; outline-offset: -2px; }
      @media (prefers-color-scheme: dark) {
        .panel, .tab { color: #ddd; background: #222; border-color: #444; }
        header { border-color: #3a3a3a; }
        .icon:hover, li button:hover { background: #333; }
        .icon[aria-pressed="true"] { background: #2d3b52; border-color: #3f5578; }
        li button.jumped { background: #5a4a14; }
        li button[aria-current="location"] { box-shadow: inset 4px 0 #6ea3ff; }
        .status { color: #ff8a80; }
      }
    </style>
    <button class="tab" type="button" data-i18n-title="tabTitle" data-i18n="tabLabel" hidden></button>
    <aside class="panel" data-i18n-label="sidebarLabel">
      <header>
        <strong data-i18n="heading"></strong>
        <button class="icon" type="button" data-act="refresh" data-i18n-title="refresh">↻</button>
        <button class="icon" type="button" data-act="track" data-i18n-title="track">◎</button>
        <button class="icon" type="button" data-act="push" data-i18n-title="push">⇔</button>
        <button class="icon" type="button" data-act="collapse" data-i18n-title="collapse">«</button>
      </header>
      <select data-i18n-label="levels">
        <option value="99" data-i18n="levelsAll"></option>
        <option value="1" data-i18n="levelsChapters"></option>
        <option value="2" data-i18n="levelsUpTo"></option>
        <option value="3" data-i18n="levelsUpTo"></option>
        <option value="4" data-i18n="levelsUpTo"></option>
      </select>
      <p class="status" role="status"></p>
      <ol></ol>
      <div class="resize" data-i18n-title="resize"></div>
    </aside>`;
  // Texte erst nach dem Einsetzen des (festen) Markups setzen, nie als HTML.
  for (const el of root.querySelectorAll('[data-i18n]')) {
    el.textContent = el.dataset.i18n === 'levelsUpTo' ? msg('levelsUpTo', el.value) : msg(el.dataset.i18n);
  }
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = msg(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', msg(el.dataset.i18nLabel));
  const $ = s => root.querySelector(s);
  const panel = $('.panel'), tab = $('.tab'), list = $('ol'), status = $('.status'), depth = $('select');

  function setStatus(msg) { status.textContent = msg; }

  function render() {
    list.replaceChildren();
    if (!book) return;
    if (!book.entries.length) {
      if (!status.textContent) setStatus(msg('notLoaded'));
      return;
    }
    let focusBtn = null;
    // Ist ◎ aus, wird die Leseposition weder markiert noch angesteuert.
    const position = settings.track ? book.position : -1;
    const target = position >= 0 ? position : book.current;
    book.entries.forEach((e, i) => {
      if (e.level >= settings.depth && i !== book.current && i !== position) return;
      const li = document.createElement('li');
      li.className = 'l' + e.level;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e.title;
      b.title = e.title;
      b.style.setProperty('--indent', 10 + e.level * 14 + 'px');
      if (i === position) b.setAttribute('aria-current', 'location');
      if (i === book.current) { b.classList.add('jumped'); b.title += msg('jumpedSuffix'); }
      if (i === target) focusBtn = b;
      b.addEventListener('click', () => go(i));
      li.append(b);
      list.append(li);
    });
    if (focusBtn && !hovering) {
      const top = focusBtn.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - focusBtn.offsetHeight) {
        list.scrollTop = top - list.clientHeight / 2;
      }
    }
  }

  // Der Reader berechnet die Seitengröße aus der Fensterbreite. Im Schiebemodus bekommt er die Breite
  // ohne Leiste gemeldet, sonst ragt im Doppelseiten-Layout die rechte Seite aus dem Bild.
  // Die Xray-Sicht des Content-Scripts (window.innerWidth hier) liefert weiterhin die echten Werte.
  function patchViewport() {
    const offset = () => (html.classList.contains('ktoc-push') ? settings.width : 0);
    const override = (target, prop, real) => Object.defineProperty(target, prop, {
      configurable: true,
      get: exportFunction(() => Math.max(0, real() - offset()), window),
    });
    try {
      override(window.wrappedJSObject, 'innerWidth', () => window.innerWidth);
      override(html.wrappedJSObject, 'clientWidth', () => html.clientWidth);
      if (window.visualViewport) {
        override(window.visualViewport.wrappedJSObject, 'width', () => window.visualViewport.width);
      }
    } catch (err) {
      console.warn('Kindle Inhaltsverzeichnis: Fensterbreite konnte nicht angepasst werden', err);
    }
  }

  let resizeTimer = 0;
  const notifyResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
  };

  function applyLayout() {
    host.hidden = !book;
    panel.hidden = settings.collapsed;
    tab.hidden = !settings.collapsed;
    panel.style.setProperty('--w', settings.width + 'px');
    html.style.setProperty('--ktoc-w', settings.width + 'px');
    $('[data-act="push"]').setAttribute('aria-pressed', String(settings.push));
    $('[data-act="track"]').setAttribute('aria-pressed', String(settings.track));
    depth.value = String(settings.depth);
    const push = !!book && settings.push && !settings.collapsed;
    if (html.classList.contains('ktoc-push') !== push) {
      html.classList.toggle('ktoc-push', push);
      notifyResize();
    }
  }

  function update(patch) {
    Object.assign(settings, patch);
    lastReaderPos = null; // z. B. nach dem Einschalten von ◎ sofort neu einordnen
    saveSettings();
    applyLayout();
  }

  root.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'refresh') harvest();
    else if (act === 'push') update({ push: !settings.push });
    else if (act === 'track') { update({ track: !settings.track }); render(); }
    else if (act === 'collapse') update({ collapsed: true });
  });
  tab.addEventListener('click', () => update({ collapsed: false }));
  panel.addEventListener('pointerenter', () => { hovering = true; });
  panel.addEventListener('pointerleave', () => { hovering = false; });
  depth.addEventListener('change', () => { update({ depth: Number(depth.value) }); render(); });

  $('.resize').addEventListener('pointerdown', e => {
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const move = ev => {
      settings.width = Math.round(Math.min(MAX_W, Math.max(MIN_W, ev.clientX)));
      applyLayout();
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      saveSettings();
      notifyResize();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  });

  // ---------- Buchwechsel ----------

  async function loadBook() {
    const asin = asinOf();
    if (book?.asin === asin) return;
    setStatus('');
    if (!asin) { book = null; render(); applyLayout(); return; }
    const key = 'book:' + asin;
    const stored = (await api.storage.local.get(key))[key];
    book = { asin, entries: stored?.entries || [], current: stored?.current ?? -1, position: stored?.position ?? -1 };
    lastReaderPos = null;
    render();
    applyLayout();

    const menu = await waitFor(() => document.querySelector(SEL.tocButton) && document.querySelector(SEL.menu), 60000);
    if (asinOf() !== asin) return;
    if (!menu) { setStatus(msg('readerNotFound')); return; }
    if (!menu.dataset.ktocObserved) { menu.dataset.ktocObserved = '1'; observeMenu(menu); }
    // Neu einlesen, wenn noch nichts gespeichert ist oder der Speicher aus einer Version ohne Positionen stammt.
    if (!book.entries.length || book.entries.some(e => e.pos === undefined)) {
      await sleep(1500); // Reader erst fertig laden lassen
      await harvest();
    }
  }

  (async () => {
    await loadSettings();
    patchViewport();
    html.append(host);
    applyLayout();
    let href = location.href;
    loadBook();
    setInterval(pollPosition, POLL_MS);
    setInterval(() => {
      if (location.href !== href) { href = location.href; loadBook(); }
    }, 1000);
  })();
})();
