import { createClient } from '@/lib/supabase/server';
import type { Profile, UserRole } from '@/lib/types';

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile;
  role: UserRole;
}

/** Resolve the authenticated user's profile and role (server-side). */
export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
  ]);

  if (!profile) return null;

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile: profile as Profile,
    role: (roleRow?.role ?? profile.person_type ?? 'student') as UserRole,
  };
}

export function isStaffRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isSecurityRole(role: UserRole): boolean {
  return role === 'security';
}
