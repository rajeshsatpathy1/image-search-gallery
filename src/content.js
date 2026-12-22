// Opens the gallery when a Google Images result is clicked.
// If anything goes wrong, the click goes to Google as if the extension were not there.
(() => {
  const { config, Gallery, Results, cards, cardAt, health } = globalThis.ISG;
  let enabled = true;
  let largeOnly = false;
  let gallery = null;
  let results = null;
  let resultsKey = '';
  let letGoogleHandle = false;

  chrome.storage.local.get({ enabled: true, largeOnly: false }).then((s) => { ({ enabled, largeOnly } = s); });
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) enabled = changes.enabled.newValue;
    if (changes.largeOnly) largeOnly = changes.largeOnly.newValue;
  });

  function isImageSearch() {
    const params = new URLSearchParams(location.search);
    return config.imageSearchParams.some(([name, value]) => params.get(name) === value);
  }

  function open(card) {
    const key = `${location.search}|${cards().length}`;
    if (key !== resultsKey) {
      results = new Results();
      resultsKey = key;
    }
    const item = results.byId.get(card.id);
    if (!item) return false;
    gallery ??= new Gallery({
      onClose: reveal,
      openInGoogle,
      onLargeOnly: (on) => chrome.storage.local.set({ largeOnly: on }),
    });
    gallery.open(results, item, largeOnly);
    return true;
  }

  const buttonOf = ({ node, img }) => node.querySelector('[role="button"]') || img.closest('[role="button"], a, button') || img;

  // After closing, bring the last viewed result into view.
  function reveal(id) {
    const card = cards().find((c) => c.id === id);
    if (!card) return;
    card.img.scrollIntoView({ block: 'center' });
    buttonOf(card).focus({ preventScroll: true });
  }

  // Closes the gallery and shows the image in Google's own panel. False if it is not on the page.
  function openInGoogle(id) {
    const card = cards().find((c) => c.id === id);
    if (!card) return false;
    gallery.close();
    letGoogleHandle = true;
    try { buttonOf(card).click(); } finally { letGoogleHandle = false; }
    return true;
  }

  function intercept(event) {
    if (!enabled || letGoogleHandle || !isImageSearch()) return;
    try {
      const card = cardAt(event);
      if (!card || !open(card)) return;
    } catch (err) {
      console.warn('[Image Search Gallery] Could not open; leaving the click to Google.', err);
      try { gallery?.close(); } catch { /* nothing more to undo */ }
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  window.addEventListener('click', (e) => {
    if (e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) intercept(e);
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !gallery?.isOpen) intercept(e);
  }, true);

  // Once the page has settled, check that its format is still understood.
  window.addEventListener('load', () => setTimeout(() => {
    if (!isImageSearch()) return;
    const report = health();
    if (report.ok && report.foundBy !== 'fallback') return;
    console.warn('[Image Search Gallery] Google may have changed its page format.', JSON.stringify(report));
    if (!report.ok) chrome.runtime.sendMessage({ type: 'unrecognised-page' });
  }, 1500));
})();
