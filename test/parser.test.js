const test = require('node:test');
const assert = require('node:assert');
require('../src/google-config.js');
require('../src/parser.js');
const { parseRecords } = globalThis.ISG;

const record = (id, title) => JSON.stringify([0, id,
  ['https://encrypted-tbn0.gstatic.com/images?q=tbn:abc&s', 183, 275],
  ['https://img.example.com/a.jpg?x=1&y=2', 533, 800], null, 0, 'rgb(1,2,3)', null, 0,
  { 2000: [null, 'www.example.com', '167KB'],
    2003: [null, 'docid123456789', 'https://www.example.com/page', title] },
]).replace(/=/g, '\\u003d').replace(/&/g, '\\u0026');

test('reads a record embedded in a page', () => {
  const [r] = parseRecords(`x(${record('WD-edFEgpOcyjM', 'A cabin')})`);
  assert.deepStrictEqual(r, {
    id: 'WD-edFEgpOcyjM',
    thumb: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:abc&s',
    full: 'https://img.example.com/a.jpg?x=1&y=2',
    width: 800, height: 533,
    docid: 'docid123456789',
    pageUrl: 'https://www.example.com/page',
    title: 'A cabin', site: 'example.com',
  });
});

test('reads records escaped inside a JS string, with quotes in the title', () => {
  const inner = record('nBgk9qnFL4o_oM', 'The "best" cabin');
  const text = `f("${inner.replace(/[\\"]/g, '\\$&')}")`;
  const [r] = parseRecords(text);
  assert.strictEqual(r.title, 'The "best" cabin');
  assert.strictEqual(r.full, 'https://img.example.com/a.jpg?x=1&y=2');
});

test('keeps order, drops duplicates, and does not borrow the next record\'s title', () => {
  const a = record('AAAAAAAAAAAAAA', 'A').replace(/\{"2000".*\}/, 'null');
  const b = record('BBBBBBBBBBBBBB', 'B');
  const out = parseRecords([a, b, a].join(','));
  assert.deepStrictEqual(out.map((r) => [r.id, r.title]), [['AAAAAAAAAAAAAA', ''], ['BBBBBBBBBBBBBB', 'B']]);
});

test('ignores non-http images and unrelated text', () => {
  assert.deepStrictEqual(parseRecords(record('AAAAAAAAAAAAAA', 'A').replace('https://img', 'javascript://img')), []);
  assert.deepStrictEqual(parseRecords('<html>nothing here</html>'), []);
});

test('reads details of recent images, which carry an age', () => {
  const [r] = parseRecords(record('AAAAAAAAAAAAAA', 'New').replace('"2003":[null', '"2003":["a day ago"'));
  assert.deepStrictEqual([r.title, r.docid], ['New', 'docid123456789']);
});

test('still reads images when the record layout changes', () => {
  const changed = record('AAAAAAAAAAAAAA', 'A cabin')
    .replace('[0,"AAAAAAAAAAAAAA",', '{"k":7,"v":["AAAAAAAAAAAAAA",true,')
    .replace('"2003":[null', '"3107":[null');
  const [r] = parseRecords(changed);
  assert.deepStrictEqual(
    [r.id, r.full, r.pageUrl, r.title],
    ['AAAAAAAAAAAAAA', 'https://img.example.com/a.jpg?x=1&y=2', 'https://www.example.com/page', 'A cabin']);
});
