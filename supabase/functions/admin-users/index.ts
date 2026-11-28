/* POST /functions/v1/admin-users   (JWT required; role re-checked server-side)
   { action: 'list' | 'set-status' | 'reset-password' | 'new-recovery-code', ... }
   Never returns passwords or stored hashes. */

import { crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient } from '../_shared/supabase.ts';
import { audit, profileById, requireAdmin } from '../_shared/profiles.ts';
import { validatePassword } from '../_shared/validate.ts';
import { generateRecoveryCode, hashRecoveryCode, randomSalt } from '../_shared/crypto.ts';
import { LIMITS, overLimit } from '../_shared/rate.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  try {
    const supabase = serviceClient();
    const admin = await requireAdmin(req, supabase);
    if (!admin.ok) return fail(req, admin.status, admin.message);

    if (await overLimit(supabase, `admin:user:${admin.profile.user_id}`, LIMITS.adminPerAdmin)) {
      return fail(req, 429, 'Too many administrative actions. Wait a moment.');
    }

    const body = await readJson(req);
    const action = str(body.action, 40);
    const userId = str(body.userId, 64);

    if (action === 'list') {
      const profiles = await supabase
        .from('profiles')
        .select('user_id, username, full_name, role, disabled, created_at')
        .order('created_at', { ascending: false })
        .limit(500);

      if (profiles.error) return fail(req, 500, 'Could not load accounts.');

      const users = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
      const lastSeen = new Map<string, string | null>();
      if (!users.error) {
        for (const user of users.data.users) lastSeen.set(user.id, user.last_sign_in_at ?? null);
      }

      return json(req, 200, {
        accounts: (profiles.data || []).map((row) => ({
          userId: row.user_id,
          username: row.username,
          fullName: row.full_name,
          role: row.role,
          disabled: row.disabled,
          createdAt: row.created_at,
          lastSignInAt: lastSeen.get(row.user_id) ?? null
        }))
      });
    }

    if (!userId) return fail(req, 400, 'Choose an account first.');

    const target = await profileById(supabase, userId);
    if (!target) return fail(req, 404, 'That account no longer exists.');

    if (action === 'set-status') {
      const disabled = body.disabled === true;
      if (disabled && target.user_id === admin.profile.user_id) {
        return fail(req, 400, 'You cannot disable your own account.');
      }
      if (disabled && target.role === 'admin') {
        return fail(req, 403, 'Administrator accounts can only be disabled with SQL access.');
      }

      const updated = await supabase.from('profiles').update({ disabled }).eq('user_id', target.user_id);
      if (updated.error) return fail(req, 500, 'Could not update the account.');

      await supabase.auth.admin.updateUserById(target.user_id, {
        ban_duration: disabled ? '876000h' : 'none'
      });

      await audit(supabase, admin.profile.user_id, disabled ? 'admin.account_disabled' : 'admin.account_enabled', target.user_id, {});
      return json(req, 200, { ok: true, userId: target.user_id, disabled });
    }

    if (action === 'reset-password') {
      const password = str(body.password, 400);
      const policy = validatePassword(password, target.username);
      if (!policy.ok) return fail(req, 400, policy.message, 'password');

      const updated = await supabase.auth.admin.updateUserById(target.user_id, { password });
      if (updated.error) return fail(req, 500, 'Could not reset the password.');

      await supabase.from('profiles').update({ must_change_password: true }).eq('user_id', target.user_id);
      await audit(supabase, admin.profile.user_id, 'admin.password_reset', target.user_id, {});
      return json(req, 200, {
        ok: true,
        notice: 'Give this temporary password to the user in person. Ask them to change it after signing in.'
      });
    }

    if (action === 'new-recovery-code') {
      const code = generateRecoveryCode();
      const salt = randomSalt();
      const hash = await hashRecoveryCode(code, salt);

      const updated = await supabase
        .from('profiles')
        .update({
          recovery_hash: hash,
          recovery_salt: salt,
          recovery_rotated_at: new Date().toISOString()
        })
        .eq('user_id', target.user_id);

      if (updated.error) return fail(req, 500, 'Could not generate a recovery code.');

      await audit(supabase, admin.profile.user_id, 'admin.recovery_code_reissued', target.user_id, {});
      return json(req, 200, {
        ok: true,
        recoveryCode: code,
        notice: 'Hand this code to the user in person. It replaces their previous code and is shown only once.'
      });
    }

    return fail(req, 400, 'Unknown action.');
  } catch (err) {
    console.error('admin-users failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong.');
  }
});
