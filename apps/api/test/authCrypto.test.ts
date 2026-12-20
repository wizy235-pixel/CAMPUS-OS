import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashPassword,
  hashSessionToken,
  newSessionMaterial,
  verifyPassword,
} from '../src/security/authCrypto.js';

test('password hashes use unique salts and verify without storing plaintext', async () => {
  const password = 'correct horse battery staple 2048';
  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.match(firstHash, /^scrypt\$16384\$/);
  assert.notEqual(firstHash, secondHash);
  assert.equal(firstHash.includes(password), false);
  assert.equal(await verifyPassword(password, firstHash), true);
  assert.equal(await verifyPassword('a different password', firstHash), false);
});

test('malformed password hashes are rejected safely', async () => {
  assert.equal(await verifyPassword('password', 'plain-text-password'), false);
  assert.equal(await verifyPassword('password', 'scrypt$16384$invalid$invalid'), false);
});

test('session tokens are random, expiring, and stored as one-way hashes', () => {
  const first = newSessionMaterial();
  const second = newSessionMaterial();

  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.tokenHash, hashSessionToken(first.token));
  assert.notEqual(first.tokenHash, first.token);
  assert.notEqual(first.tokenHash, second.tokenHash);
  assert.ok(first.expiresAt.getTime() > Date.now());
});
