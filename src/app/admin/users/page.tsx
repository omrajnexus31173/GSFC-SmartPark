'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, PageHeader, Spinner, TableShell } from '@/components/ui';
import { Search, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { formatDate, roleLabel } from '@/lib/utils';
import type { Profile } from '@/lib/types';

type UserRow = Omit<Profile, 'role'> & { role: string };

export default function AdminUsersPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('user_roles').select('user_id, role'),
      ]);
      const roleMap = new Map<string, string>((roles ?? []).map((r) => [r.user_id, r.role]));
      setUsers(
        (profiles ?? []).map((p) => ({ ...(p as Profile), role: roleMap.get(p.id) ?? p.person_type }))
      );
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function toggleActive(u: UserRow) {
    setError(null);
    const { error: err } = await supabase
      .from('profiles')
      .update({ is_active: !u.is_active })
      .eq('id', u.id);
    if (err) {
      setError(err.message);
      return;
    }
    await supabase.rpc('log_audit', {
      p_action: u.is_active ? 'user_deactivated' : 'user_activated',
      p_entity: 'profiles',
      p_entity_id: u.id,
      p_details: { email: u.email },
    });
    setUsers((prev) =>
      prev.map((x) => (x.id === u.id ? { ...x, is_active: !u.is_active } : x))
    );
  }

  const filtered = users.filter(
    (u) =>
      !search ||
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.enrollment_no ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (u.staff_id ?? '').toLowerCase().includes(search.toLowerCase())
  );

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
        title="Student & Staff Accounts"
        subtitle="Manage university accounts, roles and account status."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-4 p-5">
          <Users className="h-8 w-8 text-navy-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Total accounts</p>
            <p className="text-xl font-bold text-navy-900">{users.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <Users className="h-8 w-8 text-green-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Students</p>
            <p className="text-xl font-bold text-navy-900">
              {users.filter((u) => u.person_type === 'student').length}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <Users className="h-8 w-8 text-purple-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Staff</p>
            <p className="text-xl font-bold text-navy-900">
              {users.filter((u) => u.person_type === 'staff').length}
            </p>
          </div>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            placeholder="Search by name, email, enrollment no or staff ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState title="No accounts found" description="Try a different search term." />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Name</th>
              <th className="table-th">Email</th>
              <th className="table-th">Type</th>
              <th className="table-th">Identifier</th>
              <th className="table-th">Role</th>
              <th className="table-th">Joined</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">{u.full_name}</td>
                <td className="table-td">{u.email}</td>
                <td className="table-td capitalize">{u.person_type}</td>
                <td className="table-td">
                  {u.person_type === 'student' ? u.enrollment_no : u.staff_id}
                </td>
                <td className="table-td">{roleLabel(u.role)}</td>
                <td className="table-td">{formatDate(u.created_at)}</td>
                <td className="table-td">
                  <span
                    className={`chip ${u.is_active ? 'border border-green-200 bg-green-50 text-green-700' : 'border border-red-200 bg-red-50 text-red-700'}`}
                  >
                    {u.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="table-td text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(u)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      u.is_active
                        ? 'border-red-200 text-red-700 hover:bg-red-50'
                        : 'border-green-200 text-green-700 hover:bg-green-50'
                    }`}
                  >
                    {u.is_active ? (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Deactivate
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Activate
                      </>
                    )}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
