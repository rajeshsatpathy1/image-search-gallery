// Supplies images to the gallery: search results, and images related to one of them.
(() => {
  const { config, parseRecords, siteOf, thumbKey } = globalThis.ISG;
  const MIN_SIZE = 60; // smaller pictures are icons

  const pageRecords = () => parseRecords([...document.scripts].map((s) => s.textContent).join('\n'));
  const isResult = (node) => !node.closest(config.ignoreInside);
  const idOf = (node) => config.cardIdAttributes.map((a) => node.getAttribute(a)).find(Boolean);

  // The largest picture in a card; the others are site icons.
  function pictureIn(node) {
    return [...node.querySelectorAll('img')].sort((a, b) => b.clientWidth - a.clientWidth)[0];
  }

  function cardsBySelector() {
    for (const selector of config.cardSelectors) {
      const found = [...document.querySelectorAll(selector)].filter(isResult)
        .map((node) => ({ node, id: idOf(node), img: pictureIn(node) }))
        .filter((c) => c.id && c.img);
      if (found.length) return found;
    }
    return [];
  }

  // Fallback for renamed markup: a picture is a result if its thumbnail, or any attribute
  // on the elements around it, matches an image in the page's data.
  function cardsByData() {
    const records = pageRecords();
    const ids = new Set(records.map((r) => r.id));
    const byThumb = new Map(records.map((r) => [thumbKey(r.thumb), r.id]));
    byThumb.delete('');
    const cards = [];
    for (const img of document.images) {
      if (img.clientWidth < MIN_SIZE || !isResult(img)) continue;
      let id = byThumb.get(thumbKey(img.src));
      for (let node = img, depth = 0; !id && node && depth < 10; node = node.parentElement, depth++) {
        id = [...node.attributes].map((a) => a.value.replace(/^e-/, '')).find((v) => ids.has(v));
      }
      if (id) cards.push({ node: img.parentElement, id, img });
    }
    return cards;
  }

  // Every search result on the page, in order, as { node, id, img }.
  function cards() {
    const found = cardsBySelector();
    return found.length ? found : cardsByData();
  }

  // The result whose picture was clicked. Titles, links and save buttons do not count.
  function cardAt(event) {
    const { target, clientX: x, clientY: y } = event;
    if (!(target instanceof Element) || !isResult(target)) return null;
    return cards().find(({ node, img }) => {
      if (target === img || target.contains(img)) return target === img || node.contains(target);
      if (!node.contains(target) || x === undefined) return false;
      const r = img.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }) || null;
  }

  function fromCard({ node, id, img }) {
    const pageUrl = node.getAttribute(config.cardPageAttribute) || '';
    return {
      id,
      docid: node.getAttribute(config.cardDocAttribute) || '',
      thumb: img.src,
      full: '',
      width: img.naturalWidth,
      height: img.naturalHeight,
      pageUrl: /^https?:/i.test(pageUrl) ? pageUrl : '',
      title: img.alt,
      site: siteOf(pageUrl),
    };
  }

  // Takes details from `item`, keeping those of `base` where `item` has none.
  function merge(base, item) {
    return { ...base, ...Object.fromEntries(Object.entries(item).filter(([, v]) => v)) };
  }

  async function getText(url) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok || new URL(res.url).pathname.startsWith('/sorry')) {
      throw new Error(`Google answered ${res.status}`);
    }
    return res.text();
  }

  const isLarge = (item) => item.width * item.height >= config.largePixels;

  // The current search. `items` grows as further result pages are loaded.
  class Results {
    constructor() {
      this.items = [];
      this.byId = new Map();
      // Google's large-only results are a separate list of pages, read from its start.
      this.all = { large: false, nextPage: 1, emptyPages: 0, done: false, pending: null };
      this.large = { large: true, nextPage: 0, emptyPages: 0, done: false, pending: null };
      const known = new Map(pageRecords().map((r) => [r.id, r]));
      for (const card of cards()) this.add(merge(fromCard(card), known.get(card.id) || {}));
    }

    // Returns true if the item was not in the list yet.
    add(item) {
      const old = this.byId.get(item.id);
      if (old) {
        if (!old.full && item.full) Object.assign(old, merge(old, item));
        return false;
      }
      this.byId.set(item.id, item);
      this.items.push(item);
      return true;
    }

    // `list` is this.all or this.large.
    loadMore(list) {
      if (list.done) return Promise.resolve();
      list.pending ??= this.fetchPage(list).finally(() => { list.pending = null; });
      return list.pending;
    }

    async fetchPage(list) {
      try {
        const records = parseRecords(await getText(config.resultsUrl(list.nextPage, list.large)));
        list.nextPage += 1;
        const added = records.filter((r) => this.add(r)).length;
        // Pages overlap with what is on screen, so one page without news is not the end.
        list.emptyPages = added ? 0 : list.emptyPages + 1;
        if (!records.length || list.emptyPages >= 3) list.done = true;
      } catch (err) {
        list.done = true;
        throw err;
      }
    }
  }

  const relatedCache = new Map();

  function related(item) {
    if (!relatedCache.has(item.id)) {
      const request = getText(config.relatedUrl(item))
        .then((text) => parseRecords(text).filter((r) => r.id !== item.id));
      request.catch(() => relatedCache.delete(item.id)); // allow a retry
      relatedCache.set(item.id, request);
    }
    return relatedCache.get(item.id);
  }

  // What the extension can make sense of on this page. Shown in the console when asked for,
  // and used to warn when Google has changed too much.
  function health() {
    const pictures = [...document.images].filter((i) => i.clientWidth >= MIN_SIZE && isResult(i)).length;
    const bySelector = cardsBySelector().length;
    const found = bySelector || cardsByData().length;
    const records = pageRecords().length;
    return {
      ok: pictures < 10 || (found > 0 && records > 0),
      pictures,
      results: found,
      foundBy: bySelector ? 'selector' : found ? 'fallback' : 'nothing',
      fullSizeLinks: records,
    };
  }

  Object.assign(globalThis.ISG, { Results, related, isLarge, cards, cardAt, health });
})();
