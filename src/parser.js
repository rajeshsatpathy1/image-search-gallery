// Reads image records out of the data Google embeds in its pages.
//
// A record looks like this (heights come before widths):
//   [0,"<id>",["<thumb url>",h,w],["<full url>",h,w],...,
//     {"2003":[<age or null>,"<docid>","<page url>","<title>",...,"<site>"...]}]
// In async responses the same text is escaped once more, inside a JS string.
//
// If Google changes its format, this file is the first place to look.
(() => {
  const STR = '"((?:[^"\\\\]|\\\\.)*)"';
  const RECORD = new RegExp(
    `\\[0,"([\\w-]{10,20})",\\[${STR},(\\d+),(\\d+)\\],\\[${STR},(\\d+),(\\d+)\\]`, 'g');
  const PAGE = new RegExp(`"2003":\\[(?:null|"(?:[^"\\\\]|\\\\.)*"),${STR},${STR},${STR}`);

  const decode = (s) => {
    try { return JSON.parse(`"${s}"`); } catch { return s; }
  };
  const isHttp = (url) => /^https?:\/\//i.test(url);

  function siteOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
  }

  function scan(text, found) {
    const matches = [...text.matchAll(RECORD)];
    matches.forEach((m, i) => {
      if (found.has(m[1])) return;
      const full = decode(m[5]);
      if (!isHttp(full)) return;
      // The page details follow the record, before the next record begins.
      const end = Math.min(matches[i + 1]?.index ?? Infinity, m.index + 6000);
      const page = text.slice(m.index, end).match(PAGE);
      const pageUrl = page ? decode(page[2]) : '';
      found.set(m[1], {
        id: m[1],
        thumb: decode(m[2]),
        full,
        height: Number(m[6]),
        width: Number(m[7]),
        docid: page ? decode(page[1]) : '',
        pageUrl: isHttp(pageUrl) ? pageUrl : '',
        title: page ? decode(page[3]) : '',
        site: siteOf(pageUrl),
      });
    });
  }

  function parseRecords(text) {
    const found = new Map();
    scan(text, found);
    if (text.includes('[0,\\"')) scan(text.replace(/\\(["\\])/g, '$1'), found);
    return [...found.values()];
  }

  globalThis.ISG = { ...globalThis.ISG, parseRecords, siteOf };
})();
