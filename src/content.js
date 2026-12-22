// Opens the gallery when a Google Images result is clicked.
(() => {
  const { Gallery, Results, CARD, cards } = globalThis.ISG;
  let enabled = true;
  let gallery = null;
  let results = null;
  let resultsKey = '';

  chrome.storage.local.get({ enabled: true }).then((s) => { enabled = s.enabled; });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) enabled = changes.enabled.newValue;
  });

  function isImageSearch() {
    const p = new URLSearchParams(location.search);
    return p.get('udm') === '2' || p.get('tbm') === 'isch';
  }

  // The card, if the event is on its picture. Titles, links and the save button are left alone.
  function cardFrom(event) {
    if (!enabled || !isImageSearch() || !(event.target instanceof Element)) return null;
    if (!event.target.closest('[data-img-wrapper]')) return null;
    const card = event.target.closest(CARD);
    return card && !card.closest('c-wiz') ? card : null;
  }

  function open(card) {
    const key = `${location.search}|${cards().length}`;
    if (key !== resultsKey) {
      results = new Results();
      resultsKey = key;
    }
    const index = results.indexOf(card.dataset.docid);
    if (index < 0) return false;
    gallery ??= new Gallery({ onClose: reveal });
    gallery.open(results, index);
    return true;
  }

  // After closing, bring the last viewed result into view.
  function reveal(id) {
    const card = cards().find((c) => c.dataset.docid === id);
    card?.scrollIntoView({ block: 'center' });
    card?.querySelector('[role="button"]')?.focus({ preventScroll: true });
  }

  function intercept(event) {
    const card = cardFrom(event);
    if (card && open(card)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  window.addEventListener('click', (e) => {
    if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) intercept(e);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !gallery?.isOpen) intercept(e);
  }, true);
})();
