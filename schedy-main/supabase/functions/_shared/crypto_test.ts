import { assertEquals, assertNotEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  constantTimeEqual,
  generateRecoveryCode,
  hashRecoveryCode,
  normalizeCode,
  randomSalt,
  randomToken,
  sha256Hex
} from './crypto.ts';

Deno.test('recovery codes look like four groups of four', () => {
  for (let i = 0; i < 25; i++) {
    const code = generateRecoveryCode();
    assert(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(code), code);
  }
});

Deno.test('recovery codes are unique', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) seen.add(generateRecoveryCode());
  assertEquals(seen.size, 200);
});

Deno.test('normalizeCode folds case, separators and ambiguous letters', () => {
  assertEquals(normalizeCode('abcd-efgh'), 'ABCDEFGH');
  assertEquals(normalizeCode('OI L'), '011');
  assertEquals(normalizeCode(' 7f3k 9qxb '), '7F3K9QXB');
});

Deno.test('hashing is deterministic per salt and differs across salts', async () => {
  const code = generateRecoveryCode();
  const saltA = randomSalt();
  const saltB = randomSalt();
  const a = await hashRecoveryCode(code, saltA);
  const b = await hashRecoveryCode(code, saltA);
  const c = await hashRecoveryCode(code, saltB);

  assertEquals(a, b);
  assertNotEquals(a, c);
  assertEquals(a.length, 44); // 32 bytes, base64
});

Deno.test('hashing is case and separator insensitive', async () => {
  const salt = randomSalt();
  const code = generateRecoveryCode();
  const plain = await hashRecoveryCode(code, salt);
  const typed = await hashRecoveryCode(code.toLowerCase().replace(/-/g, ' '), salt);
  assertEquals(plain, typed);
});

Deno.test('constantTimeEqual matches only identical hashes', async () => {
  const salt = randomSalt();
  const one = await hashRecoveryCode('AAAA-BBBB-CCCC-DDDD', salt);
  const two = await hashRecoveryCode('AAAA-BBBB-CCCC-DDDE', salt);
  assert(constantTimeEqual(one, one));
  assert(!constantTimeEqual(one, two));
  assert(!constantTimeEqual(one, ''));
});

Deno.test('sha256Hex matches a known digest', async () => {
  assertEquals(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

Deno.test('reset tickets are URL-safe and long enough', () => {
  const a = randomToken();
  const b = randomToken();
  assertNotEquals(a, b);
  assert(a.length >= 40, String(a.length));
  assert(/^[A-Za-z0-9_-]+$/.test(a));
});
