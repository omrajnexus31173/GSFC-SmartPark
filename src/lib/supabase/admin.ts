import { createClient as createSupabaseClient } from '@supabase/supabase-js';

/**
 * Service-role client — SERVER ONLY.
 * Bypasses RLS for trusted server-side jobs (SMS scheduler, admin tooling).
 * Never import this from client components.
 */
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
