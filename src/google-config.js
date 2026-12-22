// Everything this extension assumes about Google lives here.
// If Google changes something the fallbacks cannot absorb, this is the file to fix.
// See "When Google changes something" in the README.
globalThis.ISG = {
  config: {
    // A page is an image search if any of these URL parameters match.
    // (tbm=isch was the only form until Google introduced udm=2.)
    imageSearchParams: [['udm', '2'], ['tbm', 'isch']],

    // Elements that hold one search result. The first selector that finds anything is used.
    // If none do, results are recognised by matching images to the page's data instead.
    cardSelectors: ['[data-docid][data-lpage]', '[data-tbnid]', '[data-docid]'],
    cardIdAttributes: ['data-docid', 'data-tbnid'],
    cardPageAttribute: 'data-lpage',
    cardDocAttribute: 'data-ref-docid',

    // Google's own preview panel. Images inside it are not search results.
    ignoreInside: 'c-wiz',

    // Where Google hosts thumbnails. Used to recognise image data if its layout changes.
    thumbnailUrl: /^https:\/\/[\w.-]+\.gstatic\.com\//,

    // "Large only" shows images with at least this many pixels (1920 x 1080 is just over).
    largePixels: 2_000_000,

    // Address of a page of results. Page 0 is the one the search opens with.
    // `large` asks Google for large images only, unless the search already has a size filter.
    resultsUrl(page, large = false) {
      const url = new URL(location.href);
      url.hash = '';
      for (const p of ['ei', 'sei', 'ved', 'vet', 'sa']) url.searchParams.delete(p);
      url.searchParams.set('start', String(page * 10));
      const filters = url.searchParams.get('tbs') || '';
      if (large && !filters.includes('isz:')) {
        url.searchParams.set('tbs', [filters, 'isz:l'].filter(Boolean).join(','));
      }
      return url.href;
    },

    // Address of the images related to one image.
    relatedUrl(item) {
      return `/async/imgv?${new URLSearchParams({
        udm: '2',
        tbnid: item.id,
        imgdii: item.id,
        docid: item.docid,
        q: new URLSearchParams(location.search).get('q') || '',
        cs: '0',
        async: '_fmt:prog',
      })}`;
    },
  },
};
