/* Recovery codes: 80 random bits, PBKDF2-SHA256 at rest, constant-time compare.
   Nothing here is exported to the browser; only hashes are ever stored. */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32 (no I, L, O, U)
const ITERATIONS = 210_000;
const KEY_BITS = 256;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** 4 groups of 4 characters, e.g. "7F3K-9QXB-M2YD-4RTZ". */
export function generateRecoveryCode(groups = 4, size = 4): string {
  const total = groups * size;
  const bytes = crypto.getRandomValues(new Uint8Array(total));
  let raw = '';
  for (let i = 0; i < total; i++) raw += ALPHABET[bytes[i] % ALPHABET.length];
  const parts: string[] = [];
  for (let i = 0; i < total; i += size) parts.push(raw.slice(i, i + size));
  return parts.join('-');
}

/** Uppercase, drop separators, and fold the visually ambiguous letters. */
export function normalizeCode(input: string): string {
  return String(input)
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export function randomSalt(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}

export async function hashRecoveryCode(code: string, salt: string): Promise<string> {
  const material = normalizeCode(code);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(material),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: fromBase64(salt) },
    key,
    KEY_BITS
  );
  return toBase64(new Uint8Array(bits));
}

/** Length-independent comparison so a wrong code cannot be found byte by byte. */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = fromBase64(a);
  const right = fromBase64(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

/** Salted comparison for a code that has no stored row (keeps timing flat). */
export async function dummyCompare(code: string, salt: string): Promise<void> {
  await hashRecoveryCode(code || 'X', salt);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 32 random bytes, URL-safe, used as the single-use reset ticket. */
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function uuid(): string {
  return crypto.randomUUID();
}
