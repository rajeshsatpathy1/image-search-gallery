const test = require('node:test');
const assert = require('node:assert');
require('../src/google-config.js');
const { config } = globalThis.ISG;

const params = (href, ...args) => {
  globalThis.location = { href };
  return Object.fromEntries(new URL(config.resultsUrl(...args)).searchParams);
};

test('further pages keep the search and its filters', () => {
  assert.deepStrictEqual(
    params('https://www.google.com/search?q=cabin&udm=2&tbs=ic:gray&ei=abc#x', 2),
    { q: 'cabin', udm: '2', tbs: 'ic:gray', start: '20' });
});

test('large only adds a size filter next to other filters', () => {
  assert.strictEqual(params('https://www.google.com/search?q=cabin&udm=2', 0, true).tbs, 'isz:l');
  assert.strictEqual(params('https://www.google.com/search?q=cabin&udm=2&tbs=ic:gray', 0, true).tbs, 'ic:gray,isz:l');
});

test('large only leaves a size filter chosen in Google alone', () => {
  assert.strictEqual(
    params('https://www.google.com/search?q=cabin&udm=2&tbs=isz:lt,islt:8mp', 0, true).tbs, 'isz:lt,islt:8mp');
});
