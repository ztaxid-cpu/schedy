/* Service-role Supabase client. Only Edge Functions ever hold this key. */

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export function projectUrl(): string {
  return Deno.env.get('SUPABASE_URL') || '';
}

function backendKey(): string {
  // Supabase exposes named secret API keys as a JSON map in this runtime value.
  // Prefer Schedy's dedicated key, while retaining the legacy fallback until
  // the deployed functions and every caller have migrated.
  const rawKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (rawKeys) {
    try {
      const keys = JSON.parse(rawKeys) as Record<string, unknown>;
      const key = keys.schedy_backend;
      if (typeof key === 'string' && key) return key;
    } catch {
      // Continue to the legacy runtime key during the migration window.
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

export function serviceClient(): SupabaseClient {
  const url = projectUrl();
  const key = backendKey();
  if (!url || !key) throw new Error('Supabase service credentials are not configured');
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { 'X-Client-Info': 'podio-lite-functions' } }
  });
}

export type SessionPayload = { access_token: string; refresh_token: string } | null;

export function sessionPayload(session: { access_token?: string; refresh_token?: string } | null): SessionPayload {
  if (!session || !session.access_token || !session.refresh_token) return null;
  return { access_token: session.access_token, refresh_token: session.refresh_token };
}
