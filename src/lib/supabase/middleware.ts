import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Session refresh + coarse route protection.
 * Fine-grained authorization is enforced in the database via RLS
 * and SECURITY DEFINER functions — never rely on this alone.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options?: Record<string, unknown>;
          }[]
        ) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Resolve the user: secure server verification first, local session fallback
  // when the Auth endpoint is unreachable (RLS remains the enforcement layer).
  let user: { id: string } | null = null;
  try {
    const {
      data: { user: verified },
    } = await supabase.auth.getUser();
    user = verified;
  } catch {
    user = null;
  }
  if (!user) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      user = session?.user ?? null;
    } catch {
      user = null;
    }
  }

  const path = request.nextUrl.pathname;
  const protectedPrefixes = ['/dashboard', '/admin', '/security'];
  const isProtected = protectedPrefixes.some((p) => path.startsWith(p));

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }

  if (user && (path.startsWith('/login') || path.startsWith('/register'))) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  // Role gating (UX-level): admin/security areas require a matching role row.
  // If the role lookup fails (offline), let RLS handle authorization.
  if (user && (path.startsWith('/admin') || path.startsWith('/security'))) {
    try {
      const { data: roleRow } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      const role = roleRow?.role as string | undefined;
      const allowed =
        role === 'super_admin' ||
        role === 'admin' ||
        (path.startsWith('/security') && role === 'security');

      if (!allowed) {
        const url = request.nextUrl.clone();
        url.pathname = '/dashboard';
        url.search = '';
        return NextResponse.redirect(url);
      }
    } catch {
      // role lookup unavailable — RLS still protects every data operation
    }
  }

  return supabaseResponse;
}
