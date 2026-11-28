/* POST /functions/v1/auth-register
   { fullName, username, password, passwordConfirm } → session + recovery code (once). */

import { clientIp, crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient, sessionPayload } from '../_shared/supabase.ts';
import { audit, emptyWorkspace, syntheticEmail, publicUser, profileByUsername, type Profile } from '../_shared/profiles.ts';
import { validateFullName, validatePassword, validateUsername, normalizeUsername } from '../_shared/validate.ts';
import { generateRecoveryCode, hashRecoveryCode, randomSalt } from '../_shared/crypto.ts';
import { LIMITS, overLimit } from '../_shared/rate.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  const body = await readJson(req);
  const fullName = str(body.fullName, 120).trim().replace(/\s+/g, ' ');
  const username = str(body.username, 64).trim();
  const password = str(body.password, 400);
  const passwordConfirm = str(body.passwordConfirm, 400);

  const nameCheck = validateFullName(fullName);
  if (!nameCheck.ok) return fail(req, 400, nameCheck.message, 'fullName');

  const usernameCheck = validateUsername(username);
  if (!usernameCheck.ok) return fail(req, 400, usernameCheck.message, 'username');

  const passwordCheck = validatePassword(password, username);
  if (!passwordCheck.ok) return fail(req, 400, passwordCheck.message, 'password');
  if (password !== passwordConfirm) return fail(req, 400, 'The passwords do not match.', 'passwordConfirm');

  try {
    const supabase = serviceClient();

    if (await overLimit(supabase, `register:ip:${clientIp(req)}`, LIMITS.registerPerIp)) {
      return fail(req, 429, 'Too many accounts created from this connection. Try again later.');
    }

    const existing = await profileByUsername(supabase, username);
    if (existing) return fail(req, 409, 'That username is already taken.', 'username');

    const email = syntheticEmail();
    const created = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username: normalizeUsername(username), full_name: fullName }
    });

    const createdUser = created.data?.user ?? null;
    if (created.error || !createdUser) {
      const message = created.error?.message || '';
      if (/already|registered|exists/i.test(message)) {
        return fail(req, 409, 'That username is already taken.', 'username');
      }
      return fail(req, 500, 'Could not create the account. Try again.');
    }

    const userId = createdUser.id;
    const salt = randomSalt();
    const recoveryCode = generateRecoveryCode();
    const recoveryHash = await hashRecoveryCode(recoveryCode, salt);

    const profileInsert = await supabase.from('profiles').insert({
      user_id: userId,
      username,
      full_name: fullName,
      auth_email: email,
      recovery_hash: recoveryHash,
      recovery_salt: salt,
      recovery_rotated_at: new Date().toISOString()
    });

    if (profileInsert.error) {
      await supabase.auth.admin.deleteUser(userId);
      if (profileInsert.error.code === '23505') {
        return fail(req, 409, 'That username is already taken.', 'username');
      }
      return fail(req, 500, 'Could not create the account. Try again.');
    }

    const workspace = await supabase.from('workspaces').insert({ user_id: userId, data: emptyWorkspace() });
    if (workspace.error) {
      await supabase.from('profiles').delete().eq('user_id', userId);
      await supabase.auth.admin.deleteUser(userId);
      return fail(req, 500, 'Could not create the workspace. Try again.');
    }

    const signIn = await supabase.auth.signInWithPassword({ email, password });
    const session = sessionPayload(signIn.data?.session ?? null);

    await audit(supabase, userId, 'account.created', userId, { username: normalizeUsername(username) });

    const profile: Profile = {
      user_id: userId,
      username,
      full_name: fullName,
      role: 'user',
      disabled: false,
      created_at: new Date().toISOString(),
      auth_email: email,
      recovery_hash: recoveryHash,
      recovery_salt: salt
    };

    return json(req, 200, {
      user: publicUser(profile),
      session,
      recoveryCode,
      notice: 'Save this recovery code now. It is shown only once and is the only way to reset your password without an administrator.'
    });
  } catch (err) {
    console.error('auth-register failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong. Try again.');
  }
});
