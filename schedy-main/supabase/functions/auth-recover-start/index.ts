/* POST /functions/v1/auth-recover-start
   { username, recoveryCode } → { ticket, expiresAt }. Never resets the password itself. */

import { clientIp, crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { audit, profileByUsername } from '../_shared/profiles.ts';
import { normalizeUsername, validateCode } from '../_shared/validate.ts';
import { constantTimeEqual, dummyCompare, hashRecoveryCode, randomSalt, randomToken, sha256Hex } from '../_shared/crypto.ts';
import { LIMITS, clearBucket, overLimit } from '../_shared/rate.ts';

const GENERIC = 'That username and recovery code do not match.';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  const body = await readJson(req);
  const username = normalizeUsername(str(body.username, 64));
  const code = str(body.recoveryCode, 64);

  if (!username) return fail(req, 400, 'Enter your username.', 'username');
  const codeCheck = validateCode(code);
  if (!codeCheck.ok) return fail(req, 400, codeCheck.message, 'recoveryCode');

  try {
    const supabase = serviceClient();
    const byUser = `recover:user:${username}`;
    const byIp = `recover:ip:${clientIp(req)}`;

    if (await overLimit(supabase, byUser, LIMITS.recoverPerUsername)) {
      return fail(req, 429, 'Too many recovery attempts for this username. Wait 15 minutes and try again.');
    }
    if (await overLimit(supabase, byIp, LIMITS.recoverPerIp)) {
      return fail(req, 429, 'Too many recovery attempts from this connection. Try again later.');
    }

    const profile = await profileByUsername(supabase, username);
    if (!profile || !profile.recovery_hash || !profile.recovery_salt) {
      await dummyCompare(code, randomSalt());
      return fail(req, 401, GENERIC);
    }

    const candidate = await hashRecoveryCode(code, profile.recovery_salt);
    if (!constantTimeEqual(candidate, profile.recovery_hash)) {
      await audit(supabase, null, 'account.recovery_failed', profile.user_id, { username });
      return fail(req, 401, GENERIC);
    }

    if (profile.disabled) {
      return fail(req, 403, 'This account has been disabled. Ask an administrator to reactivate it.');
    }

    const token = randomToken();
    const tokenHash = await sha256Hex(token);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await supabase.from('recovery_tickets').delete().eq('user_id', profile.user_id).is('used_at', null);
    const ticket = await supabase
      .from('recovery_tickets')
      .insert({ user_id: profile.user_id, token_hash: tokenHash, expires_at: expiresAt });

    if (ticket.error) return fail(req, 500, 'Could not start the reset. Try again.');

    await clearBucket(supabase, byUser);
    await audit(supabase, profile.user_id, 'account.recovery_verified', profile.user_id, { username });

    return json(req, 200, {
      ticket: token,
      expiresAt,
      username: profile.username,
      fullName: profile.full_name
    });
  } catch (err) {
    console.error('auth-recover-start failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong. Try again.');
  }
});
