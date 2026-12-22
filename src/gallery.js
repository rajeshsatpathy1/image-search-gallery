// The full-window viewer.
//
// `levels` is a stack. The bottom level is the search results; choosing a related
// image pushes that related set on top, so left/right stays inside it until "Back".
//
// A level is { all, current, seen }: every image in it, the one on screen, and those
// already shown. "Large only" hides small images, but never one that has been shown,
// so the image you clicked stays put and left always leads back to where you were.
(() => {
  const { css, related, isLarge } = globalThis.ISG;
  const MAX_ZOOM = 8;
  const MAX_UPSCALE = 1.5;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k in node) node[k] = v; else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
  }

  class Gallery {
    constructor({ onClose, openInGoogle, onLargeOnly }) {
      this.onLargeOnly = onLargeOnly;
      this.onClose = onClose;
      this.openInGoogle = openInGoogle;
      this.isOpen = false;
      this.build();
      for (const type of ['keydown', 'keyup', 'keypress']) {
        window.addEventListener(type, (e) => this.onKey(e), true);
      }
      new ResizeObserver(() => this.isOpen && this.layout()).observe(this.stage);
    }

    get level() { return this.levels.at(-1); }
    get current() { return this.level.current; }
    get inResults() { return this.levels.length === 1; }
    // The list of result pages that left/right is drawing from.
    get pages() { return this.largeOnly ? this.results.large : this.results.all; }

    // The images left/right moves through.
    get items() {
      const { all, seen } = this.level;
      return this.largeOnly ? all.filter((i) => isLarge(i) || seen.has(i)) : all;
    }

    pushLevel(all, current) {
      this.levels.push({ all, current, seen: new Set([current]) });
    }

    goTo(item) {
      this.level.current = item;
      this.level.seen.add(item);
      this.show();
    }

    build() {
      const button = (text, title, onclick, className = '') =>
        el('button', { type: 'button', textContent: text, title, onclick, className });

      this.backBtn = button('← Results', 'Back (Backspace)', () => this.back());
      this.titleEl = el('div', { className: 'title' });
      this.siteEl = el('div', { className: 'site' });
      this.countEl = el('span', { className: 'count' });
      this.playBtn = button('Slideshow', 'Slideshow (Space)', () => this.setPlaying(!this.playing), 'wide');
      this.speed = el('select', { title: 'Seconds per image', 'aria-label': 'Seconds per image', className: 'wide' },
        ...[3, 5, 10].map((s) => el('option', { value: String(s), textContent: `${s}s` })));
      this.speed.value = '5';
      this.speed.onchange = () => this.schedule();
      this.largeBtn = button('Large only', 'Show only images of 2 megapixels or more (L)', () => this.setLargeOnly(!this.largeOnly), 'wide');
      this.relatedBtn = button('Related', 'Related images (R)', () => this.togglePanel());
      this.visit = el('a', { className: 'btn', textContent: 'Visit', title: 'Open the source page (V)', target: '_blank', rel: 'noopener noreferrer' });
      const closeBtn = button('✕', 'Close (Esc)', () => this.close());
      closeBtn.setAttribute('aria-label', 'Close gallery');

      this.img = el('img', { draggable: false, referrerPolicy: 'no-referrer' });
      this.prevBtn = button('‹', 'Previous (←)', () => this.step(-1), 'nav prev');
      this.nextBtn = button('›', 'Next (→)', () => this.step(1), 'nav next');
      this.prevBtn.setAttribute('aria-label', 'Previous image');
      this.nextBtn.setAttribute('aria-label', 'Next image');
      this.noteEl = el('div', { className: 'note', role: 'status', hidden: true });
      this.loadingEl = el('div', { className: 'loading', hidden: true });
      this.stage = el('div', { className: 'stage' }, this.img, this.prevBtn, this.nextBtn, this.noteEl, this.loadingEl);

      this.panelTitle = el('div', { className: 'panel-title' });
      this.moreBtn = button('More like this', 'Images related to the one on screen (M)', () => this.digDeeper());
      this.grid = el('div', { className: 'grid' });
      this.panel = el('aside', { className: 'panel', 'aria-label': 'Related images' },
        el('div', { className: 'panel-head' }, this.panelTitle, this.moreBtn), this.grid);

      this.root = el('div', { className: 'root', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Image gallery', tabIndex: -1, hidden: true },
        el('div', { className: 'bar' }, this.backBtn,
          el('div', { className: 'info' }, this.titleEl, this.siteEl),
          this.countEl, this.playBtn, this.speed, this.largeBtn, this.relatedBtn, this.visit, closeBtn),
        this.stage, this.panel);
      // Mouse clicks must not leave focus on a button, or Space would press it again.
      this.root.addEventListener('mousedown', (e) => { if (e.target.closest('button, a')) e.preventDefault(); });

      this.host = el('div', { id: 'image-search-gallery' });
      const shadow = this.host.attachShadow({ mode: 'open' });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
      shadow.append(this.root);
      this.shadow = shadow;
      this.bindZoom();
    }

    open(results, item, largeOnly) {
      this.results = results;
      this.levels = [];
      this.pushLevel(results.items, item);
      this.largeOnly = largeOnly;
      this.deeper = false;
      this.isOpen = true;
      document.documentElement.append(this.host);
      this.overflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      document.body.inert = true;
      this.root.hidden = false;
      this.togglePanel(false);
      this.root.focus();
      this.show();
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.setPlaying(false);
      this.token = null;
      this.root.hidden = true;
      this.img.removeAttribute('src');
      this.host.remove();
      document.body.inert = false;
      document.documentElement.style.overflow = this.overflow;
      this.onClose(this.levels[0].current.id);
    }

    // ---- moving around ----

    async step(delta) {
      const level = this.level;
      const from = level.current;
      const neighbour = () => {
        const { items } = this;
        return items[items.indexOf(from) + delta];
      };
      if (!neighbour() && delta > 0 && this.inResults) {
        const { pages } = this;
        // With "Large only" a page may hold nothing to show, so look a little further.
        for (let tries = 0; !neighbour() && !pages.done && tries < 5; tries++) {
          this.loadingEl.hidden = false;
          await this.results.loadMore(pages).catch(() => {});
          // The user may have moved on while the page loaded.
          if (!this.isOpen || this.level !== level || level.current !== from || this.pages !== pages) return;
          this.loadingEl.hidden = true;
        }
      }
      const next = neighbour();
      if (next) return this.goTo(next);
      if (delta < 0) return this.note('This is the first image');
      this.setPlaying(false);
      this.updateBar();
      const what = this.inResults ? 'results' : 'related images';
      this.note(this.largeOnly ? `No more large ${what}` : `End of ${what}`);
    }

    setLargeOnly(on) {
      this.largeOnly = on;
      // Start afresh from the image on screen.
      for (const level of this.levels) level.seen = new Set([level.current]);
      this.onLargeOnly(on);
      this.updateBar();
      this.preload();
      if (this.panelOpen) this.renderPanel();
      this.note(on ? 'Showing large images only' : 'Showing all sizes');
    }

    back() {
      if (this.inResults) return;
      this.levels.pop();
      this.deeper = false;
      this.show();
    }

    show() {
      const item = this.current;
      const token = this.token = {};
      clearTimeout(this.timer);
      this.note('');
      this.resetZoom();
      this.updateBar();
      this.img.alt = item.title;
      this.img.src = item.thumb || item.full;
      this.layout();
      this.loadFull(item, token);
      this.preload();
      if (this.panelOpen) this.renderPanel();
    }

    updateBar() {
      const { items } = this;
      const item = this.current;
      const index = items.indexOf(item);
      const more = this.inResults && !this.pages.done;
      this.largeBtn.setAttribute('aria-pressed', String(this.largeOnly));
      this.titleEl.textContent = item.title || item.site || 'Untitled';
      this.siteEl.textContent = [item.site, item.full && `${item.width} × ${item.height}`].filter(Boolean).join(' · ');
      this.countEl.textContent = `${this.inResults ? '' : 'Related '}${index + 1} / ${items.length}${more ? '+' : ''}`;
      this.visit.hidden = !item.pageUrl;
      if (item.pageUrl) this.visit.href = item.pageUrl;
      this.backBtn.hidden = this.inResults;
      this.backBtn.textContent = this.levels.length > 2 ? '← Back' : '← Results';
      this.prevBtn.disabled = index === 0;
      this.nextBtn.disabled = !more && index === items.length - 1;
    }

    async loadFull(item, token) {
      this.loadingEl.hidden = false;
      // Results that Google added while scrolling have no full-size link until their page is read.
      const pageLimit = Math.ceil(this.results.items.length / 90) + 1;
      const { all } = this.results;
      while (!item.full && !all.done && all.nextPage <= pageLimit) {
        await this.results.loadMore(all).catch(() => {});
        if (this.token !== token) return;
      }
      if (item.full) this.updateBar();
      const loaded = Boolean(item.full) && await this.fetchImage(item.full);
      if (this.token !== token) return;
      this.loadingEl.hidden = true;
      if (loaded) {
        // The file itself is the authority on its size.
        if (loaded.width) Object.assign(item, loaded);
        this.updateBar();
        this.img.src = item.full;
        this.layout();
      } else {
        this.note('Preview only: the full-size image is not available', true);
      }
      this.schedule();
    }

    fetchImage(url) {
      return new Promise((resolve) => {
        const img = new Image();
        const timeout = setTimeout(() => resolve(false), 20000);
        const finish = (result) => { clearTimeout(timeout); resolve(result); };
        img.referrerPolicy = 'no-referrer';
        img.onload = () => finish({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => finish(false);
        img.src = url;
      });
    }

    preload() {
      const { items, pages } = this;
      const index = items.indexOf(this.current);
      for (const i of [index + 1, index + 2, index - 1]) {
        const item = items[i];
        if (item?.full && !item.preloaded) {
          item.preloaded = true;
          this.fetchImage(item.full);
        }
      }
      if (this.inResults && !pages.done && index >= items.length - 10) {
        this.results.loadMore(pages).catch(() => {}).then(() => this.isOpen && this.updateBar());
      }
    }

    note(text, sticky = false) {
      clearTimeout(this.noteTimer);
      this.noteEl.textContent = text;
      this.noteEl.hidden = !text;
      if (text && !sticky) this.noteTimer = setTimeout(() => { this.noteEl.hidden = true; }, 1800);
    }

    // ---- slideshow ----

    setPlaying(on) {
      this.playing = on;
      this.playBtn.textContent = on ? 'Pause' : 'Slideshow';
      this.playBtn.setAttribute('aria-pressed', String(on));
      this.schedule();
    }

    // Starts the countdown to the next image, unless one is still loading.
    schedule() {
      clearTimeout(this.timer);
      if (!this.playing || !this.loadingEl.hidden) return;
      this.timer = setTimeout(() => this.step(1), Number(this.speed.value) * 1000);
    }

    // ---- related images ----

    get panelOpen() { return this.root.classList.contains('panel-open'); }

    togglePanel(on = !this.panelOpen) {
      this.root.classList.toggle('panel-open', on);
      this.relatedBtn.setAttribute('aria-pressed', String(on));
      this.deeper = false;
      if (on) this.renderPanel();
    }

    digDeeper() {
      this.togglePanel(true);
      this.deeper = !this.inResults;
      this.renderPanel();
    }

    // In results (or after "More like this") the panel follows the image on screen.
    // Inside a related set it shows that set.
    async renderPanel() {
      this.relatedBtn.setAttribute('aria-pressed', 'true');
      const follows = this.inResults || this.deeper;
      this.moreBtn.hidden = follows;
      this.panelTitle.textContent = follows ? 'Related images' : 'Browsing related images';
      if (!follows) return this.fillGrid(this.items, (item) => this.goTo(item), this.current);

      const request = this.panelRequest = {};
      const item = this.current;
      this.grid.replaceChildren(el('div', { className: 'message', textContent: 'Loading…' }));
      // Skip lookups for images the user is only passing through.
      await new Promise((r) => setTimeout(r, 250));
      if (this.panelRequest !== request) return;
      let items = null;
      try { items = await related(item); } catch { /* reported below */ }
      if (this.panelRequest !== request || !this.isOpen || this.current !== item) return;
      const shown = this.largeOnly ? items?.filter(isLarge) : items;
      if (items?.length && !shown.length) {
        this.grid.replaceChildren(
          el('div', { className: 'message', textContent: 'None of the related images are large.' }),
          el('button', { type: 'button', className: 'text', textContent: 'Show all sizes', onclick: () => this.setLargeOnly(false) }));
        return;
      }
      if (!items?.length) {
        const textContent = items ? 'No related images found for this one.' : 'Could not load related images.';
        const inGoogle = el('button', {
          type: 'button', className: 'text', textContent: 'Try Google’s own panel',
          onclick: () => this.openInGoogle(item.id) || this.note('This image is not on the page behind the gallery'),
        });
        this.grid.replaceChildren(el('div', { className: 'message', textContent }), ...(this.inResults ? [inGoogle] : []));
        return;
      }
      this.fillGrid(shown, (chosen) => {
        this.pushLevel(items, chosen);
        this.deeper = false;
        this.show();
      });
    }

    fillGrid(items, choose, current) {
      this.panelRequest = null;
      const same = this.gridItems?.length === items.length && items.every((item, i) => item === this.gridItems[i]);
      if (!same || !this.grid.querySelector('button:not(.text)')) {
        this.panel.scrollTop = 0;
        this.grid.replaceChildren(...items.map((item) => el('button', { type: 'button', title: item.title },
          el('img', { src: item.thumb, alt: item.title, width: item.width, height: item.height }))));
        this.gridItems = items;
      }
      [...this.grid.children].forEach((b, i) => {
        b.onclick = () => choose(items[i]);
        b.setAttribute('aria-current', String(items[i] === current));
      });
      this.grid.children[items.indexOf(current)]?.scrollIntoView({ block: 'nearest' });
    }

    // ---- sizing, zoom and pan ----

    // Fits the image to the stage. The thumbnail gets the same box as the full image, so nothing jumps.
    layout() {
      const item = this.current;
      const w = item.width || this.img.naturalWidth || 400;
      const h = item.height || this.img.naturalHeight || 300;
      const fit = Math.min(this.stage.clientWidth / w, this.stage.clientHeight / h, MAX_UPSCALE);
      this.box = { w: w * fit, h: h * fit };
      this.img.style.width = `${this.box.w}px`;
      this.img.style.height = `${this.box.h}px`;
      this.applyZoom();
    }

    resetZoom() { this.zoom = 1; this.pan = { x: 0, y: 0 }; }

    applyZoom() {
      const { w, h } = this.box;
      // Let the image move only as far as its edges.
      const limit = (size, stage) => Math.max(0, (size * this.zoom - stage) / 2);
      const mx = limit(w, this.stage.clientWidth);
      const my = limit(h, this.stage.clientHeight);
      this.pan.x = Math.min(mx, Math.max(-mx, this.pan.x));
      this.pan.y = Math.min(my, Math.max(-my, this.pan.y));
      const x = this.pan.x - (w * this.zoom) / 2;
      const y = this.pan.y - (h * this.zoom) / 2;
      this.img.style.transform = `translate(${x}px, ${y}px) scale(${this.zoom})`;
      this.stage.classList.toggle('zoomed', this.zoom > 1);
    }

    // Zooms while keeping the point under the cursor (relative to the stage centre) in place.
    zoomTo(zoom, point = { x: 0, y: 0 }) {
      const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
      const k = next / this.zoom;
      this.pan.x = point.x - (point.x - this.pan.x) * k;
      this.pan.y = point.y - (point.y - this.pan.y) * k;
      this.zoom = next;
      this.applyZoom();
      if (next > 1 && this.playing) this.setPlaying(false);
    }

    bindZoom() {
      const pointOf = (e) => {
        const r = this.stage.getBoundingClientRect();
        return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      };
      this.stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
        this.zoomTo(this.zoom * Math.exp(-pixels * 0.002), pointOf(e));
      }, { passive: false });
      this.img.addEventListener('dblclick', (e) => this.zoomTo(this.zoom > 1 ? 1 : 2.5, pointOf(e)));
      this.img.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.zoom === 1) return;
        this.img.setPointerCapture(e.pointerId);
        this.stage.classList.add('dragging');
      });
      this.img.addEventListener('pointermove', (e) => {
        if (!this.img.hasPointerCapture(e.pointerId)) return;
        this.pan.x += e.movementX;
        this.pan.y += e.movementY;
        this.applyZoom();
      });
      this.img.addEventListener('lostpointercapture', () => this.stage.classList.remove('dragging'));
    }

    // ---- keyboard ----

    onKey(e) {
      if (!this.isOpen) return;
      e.stopImmediatePropagation(); // keep Google's own shortcuts quiet
      if (e.type !== 'keydown' || e.ctrlKey || e.metaKey || e.altKey) return;
      const focused = this.shadow.activeElement;
      if ((e.key === ' ' || e.key === 'Enter') && focused?.matches('button, a, select')) return;
      if (focused === this.speed && e.key.startsWith('Arrow')) return;

      const actions = {
        ArrowLeft: () => this.step(-1),
        ArrowRight: () => this.step(1),
        ' ': () => this.setPlaying(!this.playing),
        l: () => this.setLargeOnly(!this.largeOnly),
        r: () => this.togglePanel(),
        m: () => this.digDeeper(),
        v: () => !this.visit.hidden && this.visit.click(),
        Backspace: () => this.back(),
        '+': () => this.zoomTo(this.zoom * 1.4),
        '=': () => this.zoomTo(this.zoom * 1.4),
        '-': () => this.zoomTo(this.zoom / 1.4),
        0: () => this.zoomTo(1),
        // Esc undoes one thing at a time.
        Escape: () => {
          if (this.zoom > 1) this.zoomTo(1);
          else if (!this.inResults) this.back();
          else if (this.panelOpen) this.togglePanel(false);
          else this.close();
        },
      };
      const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault();
      if (e.repeat && !e.key.startsWith('Arrow')) return;
      action();
    }
  }

  globalThis.ISG.Gallery = Gallery;
})();
