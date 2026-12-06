import test from 'node:test';
import assert from 'node:assert';
import { tokensEqual } from '../functions/_shared/constantTime.js';

test('equal tokens match', async () => {
  assert.equal(await tokensEqual('s3cret-token', 's3cret-token'), true);
});
test('wrong, shorter, longer and empty tokens are rejected', async () => {
  assert.equal(await tokensEqual('s3cret-tokeN', 's3cret-token'), false);
  assert.equal(await tokensEqual('s3cret', 's3cret-token'), false);
  assert.equal(await tokensEqual('s3cret-token-plus', 's3cret-token'), false);
  assert.equal(await tokensEqual('', 's3cret-token'), false);
});
test('missing values are rejected', async () => {
  assert.equal(await tokensEqual(null, 's3cret-token'), false);
  assert.equal(await tokensEqual(undefined, 's3cret-token'), false);
  assert.equal(await tokensEqual('x', ''), false);
  assert.equal(await tokensEqual('x', null), false);
});
