/* POST /functions/v1/auth-recover-finish
   { ticket, password, passwordConfirm } → new session + a brand-new recovery code (once). */

import { clientIp, crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient, sessionPayload } from '../_shared/supabase.ts';
import { audit, profileById, publicUser } from '../_shared/profiles.ts';
import { validatePassword } from '../_shared/validate.ts';
import { generateRecoveryCode, hashRecoveryCode, randomSalt, sha256Hex } from '../_shared/crypto.ts';
import { LIMITS, overLimit } from '../_shared/rate.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  const body = await readJson(req);
  const ticket = str(body.ticket, 200);
  const password = str(body.password, 400);
  const passwordConfirm = str(body.passwordConfirm, 400);

  if (!ticket) return fail(req, 401, 'Start the reset again — that code has expired.');
  if (password !== passwordConfirm) return fail(req, 400, 'The passwords do not match.', 'passwordConfirm');

  try {
    const supabase = serviceClient();

    if (await overLimit(supabase, `reset:ip:${clientIp(req)}`, LIMITS.resetFinishPerIp)) {
      return fail(req, 429, 'Too many reset attempts from this connection. Try again later.');
    }

    const tokenHash = await sha256Hex(ticket);
    const found = await supabase
      .from('recovery_tickets')
      .select('id, user_id, expires_at, used_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    const row = found.data;
    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      return fail(req, 401, 'That reset has expired. Enter your recovery code again.');
    }

    const profile = await profileById(supabase, row.user_id);
    if (!profile) return fail(req, 401, 'Start the reset again.');
    if (profile.disabled) return fail(req, 403, 'This account has been disabled. Ask an administrator to reactivate it.');

    const passwordCheck = validatePassword(password, profile.username);
    if (!passwordCheck.ok) return fail(req, 400, passwordCheck.message, 'password');

    const updated = await supabase.auth.admin.updateUserById(profile.user_id, { password });
    if (updated.error) return fail(req, 500, 'Could not update the password. Try again.');

    const newCode = generateRecoveryCode();
    const salt = randomSalt();
    const newHash = await hashRecoveryCode(newCode, salt);

    await supabase
      .from('profiles')
      .update({
        recovery_hash: newHash,
        recovery_salt: salt,
        recovery_rotated_at: new Date().toISOString(),
        must_change_password: false
      })
      .eq('user_id', profile.user_id);

    await supabase.from('recovery_tickets').update({ used_at: new Date().toISOString() }).eq('id', row.id);
    await supabase.from('recovery_tickets').delete().eq('user_id', profile.user_id).is('used_at', null);
    await supabase.from('auth_attempts').delete().eq('bucket', `recover:user:${profile.username.toLowerCase()}`);

    await audit(supabase, profile.user_id, 'account.password_reset', profile.user_id, { via: 'recovery_code' });

    const signIn = await supabase.auth.signInWithPassword({ email: profile.auth_email, password });

    return json(req, 200, {
      user: publicUser(profile),
      session: sessionPayload(signIn.data?.session ?? null),
      recoveryCode: newCode,
      notice: 'Your old recovery code no longer works. Save this new one now — it is shown only once.'
    });
  } catch (err) {
    console.error('auth-recover-finish failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong. Try again.');
  }
});
