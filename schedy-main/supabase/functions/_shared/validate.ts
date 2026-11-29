/* Field validation shared by the auth functions. Messages are user-facing. */

export type Check = { ok: true } | { ok: false; message: string };

const USERNAME = /^[a-z0-9](?:[a-z0-9._-]{1,30})[a-z0-9]$/;
const RESERVED = new Set([
  'admin',
  'administrator',
  'root',
  'support',
  'system',
  'podio',
  'podiolite',
  'superuser',
  'moderator'
]);

export function validateUsername(input: string): Check {
  const username = String(input || '').trim();
  if (!username) return { ok: false, message: 'Enter a username.' };
  if (username.length < 3) return { ok: false, message: 'Use at least 3 characters.' };
  if (username.length > 32) return { ok: false, message: 'Use at most 32 characters.' };
  if (!USERNAME.test(username.toLowerCase())) {
    return {
      ok: false,
      message: 'Use letters, numbers, dots, dashes or underscores — starting and ending with a letter or number.'
    };
  }
  if (RESERVED.has(username.toLowerCase())) return { ok: false, message: 'That username is reserved.' };
  return { ok: true };
}

export function validateFullName(input: string): Check {
  const name = String(input || '').trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, message: 'Enter your full name.' };
  if (name.length < 2) return { ok: false, message: 'That name is too short.' };
  if (name.length > 80) return { ok: false, message: 'Use at most 80 characters.' };
  if (!/[a-zA-Z]/.test(name)) return { ok: false, message: 'Use letters for your name.' };
  return { ok: true };
}

/** Length-first policy (NIST): 10 characters, no forced symbol classes. */
export function validatePassword(password: string, username: string): Check {
  if (!password) return { ok: false, message: 'Choose a password.' };
  if (password.length < 10) return { ok: false, message: 'Use at least 10 characters.' };
  if (password.length > 200) return { ok: false, message: 'Use at most 200 characters.' };
  if (username && password.toLowerCase().indexOf(username.toLowerCase()) !== -1) {
    return { ok: false, message: 'Do not include your username in the password.' };
  }
  if (password !== password.trim()) return { ok: false, message: 'Remove spaces at the start or end.' };
  return { ok: true };
}

export function validateCode(input: string): Check {
  const cleaned = String(input || '').replace(/[^0-9a-zA-Z]/g, '');
  if (!cleaned) return { ok: false, message: 'Enter your recovery code.' };
  if (cleaned.length < 12) return { ok: false, message: 'That recovery code looks incomplete.' };
  return { ok: true };
}

export function normalizeUsername(input: string): string {
  return String(input || '').trim().toLowerCase();
}

export function looksLikeUsername(input: string): boolean {
  return validateUsername(input).ok;
}
