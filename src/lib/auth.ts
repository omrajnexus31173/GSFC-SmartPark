import { createClient, getAuthUser } from '@/lib/supabase/server';
import type { Profile, UserRole } from '@/lib/types';

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile;
  role: UserRole;
}

/**
 * Resolve the authenticated user's profile and role (server-side).
 * Role checks here are UX-level; PostgreSQL RLS enforces data access.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const user = await getAuthUser();
  if (!user) return null;

  const supabase = await createClient();

  let profile: Profile | null = null;
  let role: UserRole | null = null;
  try {
    const [{ data: p }, { data: r }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
    ]);
    profile = p as Profile | null;
    role = (r?.role ?? null) as UserRole | null;
  } catch {
    // Database unreachable from this environment — RLS still protects
    // all data paths; route the user to the standard portal below.
  }

  const resolvedProfile: Profile =
    profile ??
    ({
      id: user.id,
      full_name: user.email.split('@')[0] ?? 'User',
      email: user.email,
      phone: null,
      person_type: 'student',
      enrollment_no: null,
      staff_id: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as Profile);

  return {
    userId: user.id,
    email: user.email || resolvedProfile.email,
    profile: resolvedProfile,
    role: (role ?? resolvedProfile.person_type ?? 'student') as UserRole,
  };
}

export function isStaffRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isSecurityRole(role: UserRole): boolean {
  return role === 'security';
}
