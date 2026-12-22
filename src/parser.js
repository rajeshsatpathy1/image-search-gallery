// Reads image records out of the data Google embeds in its pages.
//
// A record looks like this (heights come before widths):
//   [0,"<id>",["<thumb url>",h,w],["<full url>",h,w],...,
//     {"2003":[<age or null>,"<docid>","<page url>","<title>",...]}]
// In async responses the same text is escaped once more, inside a JS string.
//
// The text is searched for that shape, wherever it sits in the page, so changes to the
// surrounding scripts do not matter. If the exact shape is gone, a looser search looks for
// any thumbnail/full-size pair.
(() => {
  const { config } = globalThis.ISG;
  const STR = '"((?:[^"\\\\]|\\\\.)*)"';
  const SIZED = `\\[${STR},(\\d+),(\\d+)\\]`;
  const EXACT = new RegExp(`\\[0,"([\\w-]{10,20})",${SIZED},${SIZED}`, 'g');
  const LOOSE = new RegExp(`${SIZED}[^\\[\\]]{0,80}${SIZED}`, 'g');
  const DETAILS = new RegExp(`"2003":\\[(?:null|"(?:[^"\\\\]|\\\\.)*"),${STR},${STR},${STR}`);
  // Any web address directly followed by a piece of text: most likely the page and its title.
  const LOOSE_DETAILS = new RegExp(`"(https?:(?:[^"\\\\]|\\\\.)*)",${STR}`);

  const decode = (s) => {
    try { return JSON.parse(`"${s}"`); } catch { return s; }
  };
  const isHttp = (url) => /^https?:\/\//i.test(url);

  function siteOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
  }

  // The part of a thumbnail address that identifies the picture.
  function thumbKey(url) {
    return /tbn:[\w-]+/.exec(url)?.[0] || '';
  }

  function exactMatches(text) {
    return [...text.matchAll(EXACT)].map((m) => ({ index: m.index, end: m.index + m[0].length, id: m[1], image: m.slice(2) }));
  }

  function looseMatches(text) {
    return [...text.matchAll(LOOSE)].flatMap((m) => {
      const thumb = decode(m[1]);
      if (!config.thumbnailUrl.test(thumb)) return [];
      const before = text.slice(Math.max(0, m.index - 120), m.index);
      const id = [...before.matchAll(/"([\w-]{10,20})"/g)].at(-1)?.[1] || thumbKey(thumb);
      return id ? [{ index: m.index, end: m.index + m[0].length, id, image: m.slice(1) }] : [];
    });
  }

  function scan(text, found, matcher) {
    const matches = matcher(text);
    matches.forEach((m, i) => {
      if (found.has(m.id)) return;
      const [thumb, , , rawFull, height, width] = m.image;
      const full = decode(rawFull);
      if (!isHttp(full)) return;
      // The page details follow the images, before the next record begins.
      const rest = text.slice(m.end, Math.min(matches[i + 1]?.index ?? Infinity, m.end + 6000));
      const exact = rest.match(DETAILS);
      const [docid, page, title] = exact ? exact.slice(1) : ['', ...(rest.match(LOOSE_DETAILS)?.slice(1) || ['', ''])];
      const pageUrl = decode(page);
      found.set(m.id, {
        id: m.id,
        thumb: decode(thumb),
        full,
        height: Number(height),
        width: Number(width),
        docid: decode(docid),
        pageUrl: isHttp(pageUrl) ? pageUrl : '',
        title: decode(title),
        site: siteOf(pageUrl),
      });
    });
  }

  function parseRecords(text) {
    const texts = [text];
    if (text.includes('[\\"http')) texts.push(text.replace(/\\(["\\])/g, '$1'));
    const found = new Map();
    for (const matcher of [exactMatches, looseMatches]) {
      for (const t of texts) scan(t, found, matcher);
      if (found.size) break;
    }
    return [...found.values()];
  }

  Object.assign(globalThis.ISG, { parseRecords, siteOf, thumbKey });
})();
