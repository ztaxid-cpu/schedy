/* Fixed-window rate limiting backed by public.bump_attempt (service role only). */

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export type Limit = { max: number; windowSeconds: number };

export const LIMITS = {
  loginPerUsername: { max: 10, windowSeconds: 300 },
  loginPerIp: { max: 40, windowSeconds: 300 },
  registerPerIp: { max: 10, windowSeconds: 3600 },
  recoverPerUsername: { max: 5, windowSeconds: 900 },
  recoverPerIp: { max: 30, windowSeconds: 3600 },
  resetFinishPerIp: { max: 15, windowSeconds: 3600 },
  changePasswordPerUser: { max: 10, windowSeconds: 900 },
  adminPerAdmin: { max: 120, windowSeconds: 300 }
} satisfies Record<string, Limit>;

/** Counts one hit and returns how many hits the window now holds. */
export async function hit(supabase: SupabaseClient, bucket: string, limit: Limit): Promise<number> {
  const { data, error } = await supabase.rpc('bump_attempt', {
    p_bucket: bucket,
    p_window_seconds: limit.windowSeconds
  });
  if (error) {
    console.error('bump_attempt RPC failed:', {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });

    throw new Error('rate limit unavailable');
  }
  return Number(data) || 0;
}

/** Counts the hit and reports whether this request must be refused. */
export async function overLimit(
  supabase: SupabaseClient,
  bucket: string,
  limit: Limit
): Promise<boolean> {
  const count = await hit(supabase, bucket, limit);
  return count > limit.max;
}

/** Clears a bucket after a success, so honest users are not punished. */
export async function clearBucket(supabase: SupabaseClient, bucket: string): Promise<void> {
  await supabase.from('auth_attempts').delete().eq('bucket', bucket);
}
