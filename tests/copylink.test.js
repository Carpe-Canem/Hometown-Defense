import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../src/ui/copylink.js';

// Review Focus 4
test('copying succeeds only when the clipboard takes the text', async () => {
  const got = [];
  assert.equal(await copyText('x', { writeText: async (text) => { got.push(text); } }), true);
  assert.deepEqual(got, ['x']);
  assert.equal(await copyText('x', { writeText: async () => { throw new Error('denied'); } }), false);
  assert.equal(await copyText('x', { writeText() { throw new Error('sync'); } }), false);
  assert.equal(await copyText('x', undefined), false);
  assert.equal(await copyText('x', {}), false);
});
