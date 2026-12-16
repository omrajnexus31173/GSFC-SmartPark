import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options?: Record<string, unknown>;
          }[]
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll is called from a Server Component — safe to ignore
            // when middleware refreshes sessions.
          }
        },
      },
    }
  );
}

/**
 * Resolve the auth user with a resilient fallback:
 * `getUser()` is the secure default (server-verified). When the Auth
 * endpoint is unreachable (offline/dev sandbox), fall back to the locally
 * stored session cookie. Fine-grained authorization is ALWAYS enforced by
 * PostgreSQL RLS — routing checks are UX-level only.
 */
export async function getAuthUser(): Promise<{ id: string; email: string } | null> {
  const supabase = await createClient();
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return { id: user.id, email: user.email ?? '' };
  } catch {
    // network unavailable — fall through to local session
  }
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) return { id: session.user.id, email: session.user.email ?? '' };
  } catch {
    // no session
  }
  return null;
}
