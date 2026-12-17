const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, analyze } = require('../site/srcset.js');

test('commas in URLs and parens are distinct from separators', () => {
  const input = 'data:,a 1x, b (x,y), c 2x';
  const rows = parse(input);
  assert.deepEqual(rows.map(r => r.url), ['data:,a', 'b', 'c']);
  assert.deepEqual(rows.map(r => input.slice(r.start, r.end)), ['data:,a 1x', 'b (x,y)', 'c 2x']);
  assert.ok(rows[1].error);
  assert.equal(parse('a,b')[0].url, 'a,b');
  assert.equal(parse('a, b').length, 2);
});

test('descriptor grammar, including valid zero density and future height', () => {
  for (const descriptor of ['1h 1w', '1w 2h', '.75x', '1e+2x', '0x', '-0x', '1w', '']) {
    assert.equal(parse('a ' + descriptor)[0].error, null, descriptor);
  }
  for (const descriptor of ['1h', '0w', '2W', '1w 2x', '1x 1x', '1.x', '+2x', '-1x', '1w 2w', '1w 0h']) {
    assert.ok(parse('a ' + descriptor)[0].error, descriptor);
  }
  assert.equal(parse('a\u00a01x')[0].url, 'a\u00a01x');
});

test('widths divide by slot size, duplicates keep their original order', () => {
  const { rows, choices, pick } = analyze('a 320w, b 640w, c 640w', 'fallback', 400, 1.5);
  assert.deepEqual(choices.map(c => c.effective), [0.8, 1.6]);
  assert.ok(rows[2].ignored);
  assert.ok(rows[3].ignored);
  assert.equal(pick.url, 'b');
  assert.equal(analyze('a 320w', '', 0, 2).pick.effective, Infinity);
});

test('src supplies 1x only when eligible', () => {
  assert.equal(analyze('bad 0w, b 2x', 'fallback', 400, 1).pick.url, 'fallback');
  assert.equal(analyze('a 1x, b 2x', 'fallback', 400, 1).pick.url, 'a');
  assert.equal(analyze('a, b 2x', 'fallback', 400, 1).pick.url, 'a');
  assert.equal(analyze('bad 1h', '', 400, 1).pick, null);
});
