'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, TableShell } from '@/components/ui';
import { KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { formatDate, roleLabel } from '@/lib/utils';
import type { Profile } from '@/lib/types';

type StaffRow = Omit<Profile, 'role'> & { role: string };

export default function AdminAccountsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [myRole, setMyRole] = useState<string>('admin');
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'security'>('security');
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const [{ data: roles }, { data: myRoleRow }] = await Promise.all([
        supabase.from('user_roles').select('user_id, role').in('role', ['admin', 'security', 'super_admin']),
        supabase.from('user_roles').select('role').eq('user_id', user!.id).maybeSingle(),
      ]);
      setMyRole(myRoleRow?.role ?? 'admin');

      const ids = (roles ?? []).map((r) => r.user_id);
      const { data: profs } = await supabase.from('profiles').select('*').in('id', ids);
      const roleMap = new Map((roles ?? []).map((r) => [r.user_id, r.role]));
      setStaff(
        (profs ?? []).map((p) => ({
          ...(p as Profile),
          role: roleMap.get(p.id) ?? 'admin',
        }))
      );
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);

    // Create the auth user through the admin provisioning flow:
    // sign up then immediately assign the privileged role.
    // (Super admin registration is never public — this panel is admin-only.)
    const metadata: Record<string, string> = {
      full_name: fullName,
      phone,
      person_type: role === 'security' ? 'staff' : 'staff',
      staff_id: identifier.trim().toUpperCase() || `GSFC-${Date.now().toString().slice(-5)}`,
    };
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: { data: metadata },
    });
    if (signUpErr || !data.user) {
      setError(signUpErr?.message ?? 'Account creation failed');
      setBusy(false);
      return;
    }

    const { error: roleErr } = await supabase
      .from('user_roles')
      .update({ role, granted_by: (await supabase.auth.getUser()).data.user?.id })
      .eq('user_id', data.user.id);

    if (roleErr) {
      // Role update may fail if the profile trigger has not fired yet — retry once
      await new Promise((r) => setTimeout(r, 1200));
      await supabase
        .from('user_roles')
        .update({ role, granted_by: (await supabase.auth.getUser()).data.user?.id })
        .eq('user_id', data.user.id);
    }

    await supabase.rpc('log_audit', {
      p_action: 'privileged_account_created',
      p_entity: 'user_roles',
      p_entity_id: data.user.id,
      p_details: { email, role },
    });

    setBusy(false);
    setOpen(false);
    setSuccess(`Account ${email} created with role ${roleLabel(role)}.`);
    setFullName('');
    setEmail('');
    setPassword('');
    setIdentifier('');
  }

  async function changeRole(u: StaffRow, newRole: string) {
    if (u.role === 'super_admin') return; // super admin role is immutable here
    await supabase.from('user_roles').update({ role: newRole }).eq('user_id', u.id);
    await supabase.rpc('log_audit', {
      p_action: 'role_changed',
      p_entity: 'user_roles',
      p_entity_id: u.id,
      p_details: { from: u.role, to: newRole },
    });
    setStaff((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: newRole } : x)));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Staff & Admin Accounts"
        subtitle="Super Admin, Admin and Security accounts. Privileged accounts are never created through public registration."
        actions={
          myRole === 'super_admin' || myRole === 'admin' ? (
            <button type="button" onClick={() => setOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden /> Create admin / security account
            </button>
          ) : undefined
        }
      />

      {success && (
        <div className="mb-4">
          <Alert tone="success">{success}</Alert>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      <div className="mb-6">
        <Alert tone="info" title="Super Admin provisioning">
          The initial Super Admin is provisioned securely through environment-based setup
          (SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD or the protected SQL setup script) — there is
          no public Super Admin registration.
        </Alert>
      </div>

      {staff.length === 0 ? (
        <EmptyState title="No privileged accounts yet" />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Name</th>
              <th className="table-th">Email</th>
              <th className="table-th">Role</th>
              <th className="table-th">Joined</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-navy-400" aria-hidden />
                    {u.full_name}
                  </span>
                </td>
                <td className="table-td">{u.email}</td>
                <td className="table-td">
                  {u.role === 'super_admin' ? (
                    <span className="chip border border-amber-200 bg-amber-50 text-amber-800">
                      {roleLabel(u.role)}
                    </span>
                  ) : (
                    <select
                      className="input py-1 text-xs"
                      value={u.role}
                      onChange={(e) => changeRole(u, e.target.value)}
                    >
                      <option value="admin">Admin</option>
                      <option value="security">Security</option>
                    </select>
                  )}
                </td>
                <td className="table-td">{formatDate(u.created_at)}</td>
                <td className="table-td text-right">
                  {u.role === 'super_admin' && (
                    <span className="chip border border-slate-200 bg-slate-50 text-slate-500">
                      <KeyRound className="h-3 w-3" aria-hidden /> Protected
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create privileged account">
        <form onSubmit={createAccount} className="space-y-4">
          <Field label="Full name" htmlFor="fullName">
            <input id="fullName" required className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="email">
            <input id="email" required type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone" htmlFor="phone">
              <input id="phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Staff ID" htmlFor="identifier">
              <input id="identifier" className="input uppercase" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            </Field>
          </div>
          <Field label="Role" htmlFor="role">
            <select id="role" className="input" value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'security')}>
              <option value="security">Security</option>
              <option value="admin">Admin</option>
            </select>
          </Field>
          <Field label="Temporary password" htmlFor="password" hint="Minimum 8 characters — share securely; user should change it.">
            <input
              id="password"
              required
              type="password"
              minLength={8}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
