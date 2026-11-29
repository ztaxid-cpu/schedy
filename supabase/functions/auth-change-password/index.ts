/* POST /functions/v1/auth-change-password
   Requires the caller's JWT. { currentPassword, password, passwordConfirm }. */

import { crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { audit, profileById } from '../_shared/profiles.ts';
import { validatePassword } from '../_shared/validate.ts';
import { LIMITS, overLimit } from '../_shared/rate.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  const header = req.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return fail(req, 401, 'Sign in required.');

  const body = await readJson(req);
  const currentPassword = str(body.currentPassword, 400);
  const password = str(body.password, 400);
  const passwordConfirm = str(body.passwordConfirm, 400);

  if (password !== passwordConfirm) return fail(req, 400, 'The passwords do not match.', 'passwordConfirm');

  try {
    const supabase = serviceClient();
    const { data: userData, error } = await supabase.auth.getUser(token);
    if (error || !userData.user) return fail(req, 401, 'Your session has expired. Sign in again.');

    const profile = await profileById(supabase, userData.user.id);
    if (!profile || profile.disabled) return fail(req, 403, 'This account is not active.');

    if (await overLimit(supabase, `password:user:${profile.user_id}`, LIMITS.changePasswordPerUser)) {
      return fail(req, 429, 'Too many attempts. Wait a few minutes and try again.');
    }

    const check = await supabase.auth.signInWithPassword({ email: profile.auth_email, password: currentPassword });
    if (check.error || !check.data?.session) {
      return fail(req, 401, 'Your current password is incorrect.', 'currentPassword');
    }

    const policy = validatePassword(password, profile.username);
    if (!policy.ok) return fail(req, 400, policy.message, 'password');
    if (password === currentPassword) return fail(req, 400, 'Choose a password you have not used before.', 'password');

    const updated = await supabase.auth.admin.updateUserById(profile.user_id, { password });
    if (updated.error) return fail(req, 500, 'Could not update the password. Try again.');

    await supabase.from('profiles').update({ must_change_password: false }).eq('user_id', profile.user_id);
    await audit(supabase, profile.user_id, 'account.password_changed', profile.user_id, {});

    return json(req, 200, { ok: true });
  } catch (err) {
    console.error('auth-change-password failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong. Try again.');
  }
});
