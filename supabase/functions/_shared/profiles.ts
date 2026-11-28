/* Profile lookups, admin authorization and audit writes. */

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export type Profile = {
  user_id: string;
  username: string;
  full_name: string;
  role: 'user' | 'admin';
  disabled: boolean;
  created_at: string;
  auth_email: string;
  recovery_hash: string | null;
  recovery_salt: string | null;
  must_change_password?: boolean;
};

const PROFILE_COLUMNS =
  'user_id, username, full_name, role, disabled, created_at, auth_email, recovery_hash, recovery_salt, must_change_password';

/** Internal identifier for Supabase Auth; never emailed, never returned. */
export function syntheticEmail(): string {
  return `u_${crypto.randomUUID()}@users.podio-lite.app`;
}

export async function profileByUsername(supabase: SupabaseClient, username: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username_lower', String(username || '').trim().toLowerCase())
    .maybeSingle();
  return (data as Profile) || null;
}

export async function profileById(supabase: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('user_id', userId).maybeSingle();
  return (data as Profile) || null;
}

export function publicUser(profile: Profile) {
  return {
    id: profile.user_id,
    username: profile.username,
    fullName: profile.full_name,
    role: profile.role,
    mustChangePassword: !!profile.must_change_password
  };
}

export async function audit(
  supabase: SupabaseClient,
  actorId: string | null,
  action: string,
  targetId: string | null,
  detail?: Record<string, unknown>
): Promise<void> {
  await supabase.from('audit_log').insert({
    actor_id: actorId,
    action,
    target_id: targetId,
    detail: detail || null
  });
}

export type AdminCheck = { ok: true; profile: Profile } | { ok: false; status: number; message: string };

/** Verifies the caller's JWT and re-reads the admin role from the database. */
export async function requireAdmin(req: Request, supabase: SupabaseClient): Promise<AdminCheck> {
  const header = req.headers.get('authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, message: 'Sign in required.' };

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { ok: false, status: 401, message: 'Your session has expired. Sign in again.' };

  const profile = await profileById(supabase, data.user.id);
  if (!profile || profile.disabled) return { ok: false, status: 403, message: 'This account is not active.' };
  if (profile.role !== 'admin') return { ok: false, status: 403, message: 'Administrator access required.' };

  return { ok: true, profile };
}

export function emptyWorkspace() {
  return {
    spaces: [{ id: crypto.randomUUID(), name: 'General' }],
    items: [],
    tasks: [],
    settings: { clock24: false, weekStart: 0, defaultTaskTime: '09:00' }
  };
}
