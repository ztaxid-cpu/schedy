/* POST /functions/v1/auth-login
   { username, password } → Supabase session. Rate limited per username and IP. */

import { clientIp, crossOriginRefused, fail, json, preflight, readJson, str } from '../_shared/http.ts';
import { serviceClient, sessionPayload } from '../_shared/supabase.ts';
import { publicUser, profileByUsername } from '../_shared/profiles.ts';
import { normalizeUsername } from '../_shared/validate.ts';
import { LIMITS, clearBucket, hit, overLimit } from '../_shared/rate.ts';

const GENERIC = 'Incorrect username or password.';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (crossOriginRefused(req)) return fail(req, 403, 'Origin not allowed.');
  if (req.method !== 'POST') return fail(req, 405, 'Method not allowed.');

  const body = await readJson(req);
  const username = normalizeUsername(str(body.username, 64));
  const password = str(body.password, 400);
  if (!username || !password) return fail(req, 400, GENERIC);

  try {
    const supabase = serviceClient();
    const byUser = `login:user:${username}`;
    const byIp = `login:ip:${clientIp(req)}`;

    if (await overLimit(supabase, byUser, LIMITS.loginPerUsername)) {
      return fail(req, 429, 'Too many attempts for this username. Wait a few minutes and try again.');
    }
    if (await overLimit(supabase, byIp, LIMITS.loginPerIp)) {
      return fail(req, 429, 'Too many attempts from this connection. Wait a few minutes and try again.');
    }

    const profile = await profileByUsername(supabase, username);
    if (!profile) {
      // Spend comparable time so a missing username is not distinguishable.
      await supabase.auth.signInWithPassword({ email: `missing_${crypto.randomUUID()}@users.podio-lite.app`, password });
      return fail(req, 401, GENERIC);
    }

    const signIn = await supabase.auth.signInWithPassword({ email: profile.auth_email, password });
    if (signIn.error || !signIn.data?.session) {
      if (profile.disabled) {
        return fail(req, 403, 'This account has been disabled. Ask an administrator to reactivate it.');
      }
      return fail(req, 401, GENERIC);
    }

    if (profile.disabled) {
      await supabase.auth.admin.signOut(signIn.data.session.access_token).catch(() => undefined);
      return fail(req, 403, 'This account has been disabled. Ask an administrator to reactivate it.');
    }

    await clearBucket(supabase, byUser);
    const count = await hit(supabase, byIp, LIMITS.loginPerIp);
    if (count > LIMITS.loginPerIp.max) return fail(req, 429, 'Too many attempts from this connection.');

    return json(req, 200, {
      user: publicUser(profile),
      session: sessionPayload(signIn.data.session)
    });
  } catch (err) {
    console.error('auth-login failed', err instanceof Error ? err.message : err);
    return fail(req, 500, 'Something went wrong. Try again.');
  }
});
