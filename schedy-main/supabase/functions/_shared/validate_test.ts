import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  normalizeUsername,
  validateCode,
  validateFullName,
  validatePassword,
  validateUsername
} from './validate.ts';

Deno.test('usernames accept normal shapes', () => {
  for (const name of ['alice', 'bob.smith', 'carla_92', 'd-an', 'a1b2c3']) {
    assert(validateUsername(name).ok, name);
  }
});

Deno.test('usernames reject bad shapes', () => {
  const bad = ['ab', 'a'.repeat(33), 'has space', '-leading', 'trailing-', 'emoji😀', '', '.dotfirst'];
  for (const name of bad) {
    assert(!validateUsername(name).ok, name);
  }
});

Deno.test('reserved usernames are refused', () => {
  for (const name of ['admin', 'Administrator', 'ROOT', 'support', 'podio']) {
    assert(!validateUsername(name).ok, name);
  }
});

Deno.test('usernames compare case-insensitively', () => {
  assertEquals(normalizeUsername('  Alice '), 'alice');
});

Deno.test('full names require letters', () => {
  assert(validateFullName('Maria Santos').ok);
  assert(validateFullName('A').ok === false);
  assert(validateFullName('12345').ok === false);
  assert(validateFullName('   ').ok === false);
});

Deno.test('password policy is length based and rejects the username', () => {
  assert(validatePassword('correct horse battery', 'alice').ok);
  assert(!validatePassword('short123', 'alice').ok);
  assert(!validatePassword('alice-is-my-password', 'alice').ok);
  assert(!validatePassword(' padded password ', 'alice').ok);
  assert(!validatePassword('a'.repeat(201), 'alice').ok);
});

Deno.test('recovery code input needs real characters', () => {
  assert(validateCode('7F3K-9QXB-M2YD-4RTZ').ok);
  assert(!validateCode('').ok);
  assert(!validateCode('----').ok);
});
