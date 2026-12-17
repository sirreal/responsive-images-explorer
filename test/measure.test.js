const test = require('node:test');
const assert = require('node:assert/strict');
const {splitSizes} = require('../site/measure.js');

test('media condition and final component value stay separate', () => {
  assert.deepEqual(splitSizes(' (width < 40em) calc(100vw - 2em), min(50vw, 600px) '), [
    {condition:'(width < 40em)',value:'calc(100vw - 2em)'},
    {condition:'',value:'min(50vw, 600px)'},
  ]);
  assert.deepEqual(splitSizes(' (max-width:600px)50vw, 100vw /**/ '), [
    {condition:'(max-width:600px)',value:'50vw'},
    {condition:'',value:'100vw'},
  ]);
});

test('ignore commas in CSS comments, strings and simple blocks', () => {
  const list = splitSizes('/*,*/ "a,b", example[one,two], , (prefers-color-scheme: dark) 20vw, 40px');
  assert.equal(list.length,5);
  assert.equal(list[2].value, '');
  assert.equal(list[3].value, '20vw');
});
