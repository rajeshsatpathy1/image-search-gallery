// Supplies images to the gallery: search results, and images related to one of them.
(() => {
  const { parseRecords, siteOf } = globalThis.ISG;
  // Google's own preview panel lives in a c-wiz; its images are not results.
  const CARD = '[data-docid][data-lpage]';
  const cards = () => [...document.querySelectorAll(CARD)].filter((c) => !c.closest('c-wiz'));

  function fromCard(card) {
    const img = card.querySelector('[data-img-wrapper] img') || card.querySelector('img');
    const pageUrl = card.dataset.lpage;
    return {
      id: card.dataset.docid,
      docid: card.dataset.refDocid || '',
      thumb: img?.src || '',
      full: '',
      width: img?.naturalWidth || 0,
      height: img?.naturalHeight || 0,
      pageUrl: /^https?:/i.test(pageUrl) ? pageUrl : '',
      title: img?.alt || '',
      site: siteOf(pageUrl),
    };
  }

  async function getText(url) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok || new URL(res.url).pathname.startsWith('/sorry')) {
      throw new Error(`Google answered ${res.status}`);
    }
    return res.text();
  }

  // The current search. `items` grows as further result pages are loaded.
  class Results {
    constructor() {
      this.items = [];
      this.done = false;
      this.page = 0;
      this.emptyPages = 0;
      this.byId = new Map();
      this.pending = null;
      const records = parseRecords([...document.scripts].map((s) => s.textContent).join('\n'));
      const known = new Map(records.map((r) => [r.id, r]));
      for (const card of cards()) this.add(known.get(card.dataset.docid) || fromCard(card));
    }

    // Returns true if the item was not in the list yet.
    add(item) {
      const old = this.byId.get(item.id);
      if (old) {
        if (!old.full && item.full) Object.assign(old, item);
        return false;
      }
      this.byId.set(item.id, item);
      this.items.push(item);
      return true;
    }

    indexOf(id) {
      return this.items.findIndex((i) => i.id === id);
    }

    loadMore() {
      if (this.done) return Promise.resolve();
      this.pending ??= this.fetchPage().finally(() => { this.pending = null; });
      return this.pending;
    }

    async fetchPage() {
      const url = new URL(location.href);
      url.hash = '';
      for (const p of ['ei', 'sei', 'ved', 'vet', 'sa']) url.searchParams.delete(p);
      url.searchParams.set('start', String((this.page + 1) * 10));
      try {
        const records = parseRecords(await getText(url));
        this.page += 1;
        const added = records.filter((r) => this.add(r)).length;
        // Pages overlap with what is on screen, so one page without news is not the end.
        this.emptyPages = added ? 0 : this.emptyPages + 1;
        if (!records.length || this.emptyPages >= 3) this.done = true;
      } catch (err) {
        this.done = true;
        throw err;
      }
    }
  }

  const relatedCache = new Map();

  function related(item) {
    if (!relatedCache.has(item.id)) {
      const params = new URLSearchParams({
        udm: '2',
        tbnid: item.id,
        imgdii: item.id,
        docid: item.docid,
        q: new URLSearchParams(location.search).get('q') || '',
        cs: '0',
        async: '_fmt:prog',
      });
      const request = getText(`/async/imgv?${params}`)
        .then((text) => parseRecords(text).filter((r) => r.id !== item.id));
      request.catch(() => relatedCache.delete(item.id)); // allow a retry
      relatedCache.set(item.id, request);
    }
    return relatedCache.get(item.id);
  }

  Object.assign(globalThis.ISG, { Results, related, cards, CARD });
})();
