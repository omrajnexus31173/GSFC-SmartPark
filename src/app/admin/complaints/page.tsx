'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { MessageSquareWarning } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { COMPLAINT_STATUSES } from '@/lib/constants';
import type { Complaint } from '@/lib/types';

export default function AdminComplaintsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Complaint[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [active, setActive] = useState<Complaint | null>(null);
  const [newStatus, setNewStatus] = useState<string>('under_review');
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    let q = supabase
      .from('complaints')
      .select('*, profiles!inner(full_name, email), bookings(booking_code)')
      .order('created_at', { ascending: false });
    if (statusFilter) q = q.eq('status', statusFilter);
    const { data } = await q;
    setRows(
      (data ?? []).map((c: Record<string, unknown>) => {
        const prof = c.profiles as { full_name: string; email: string };
        const bk = c.bookings as { booking_code: string } | null;
        return {
          ...(c as object),
          user_name: prof?.full_name,
          user_email: prof?.email,
          booking_code: bk?.booking_code ?? null,
        };
      }) as Complaint[]
    );
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, statusFilter]);

  async function saveResponse() {
    if (!active) return;
    setBusy(true);
    setError(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error: err } = await supabase
      .from('complaints')
      .update({
        status: newStatus,
        admin_response: response || active.admin_response,
        responded_by: user!.id,
      })
      .eq('id', active.id);
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    // Notify the complainant
    await supabase.from('notifications').insert({
      user_id: active.user_id,
      title: `Complaint ${newStatus.replace('_', ' ')}`,
      body: response || 'Your complaint status was updated by the administration.',
      type: 'complaint',
      link: '/dashboard/complaints',
    });
    setBusy(false);
    setActive(null);
    setResponse('');
    load();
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
        title="Complaints"
        subtitle="Review, respond and update the status of user complaints."
      />

      <div className="mb-4 max-w-xs">
        <Field label="Filter by status">
          <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            {COMPLAINT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="No complaints"
          description="User-submitted complaints will appear here for review."
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Category</th>
              <th className="table-th">From</th>
              <th className="table-th">Description</th>
              <th className="table-th">Booking</th>
              <th className="table-th">Submitted</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">{c.category}</td>
                <td className="table-td">
                  {c.user_name}
                  <div className="text-xs text-slate-400">{c.user_email}</div>
                </td>
                <td className="table-td max-w-xs">
                  <p className="line-clamp-2 text-xs">{c.description}</p>
                </td>
                <td className="table-td text-xs">{c.booking_code ?? '—'}</td>
                <td className="table-td text-xs">{formatDateTime(c.created_at)}</td>
                <td className="table-td">
                  <StatusChip status={c.status} />
                </td>
                <td className="table-td text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setActive(c);
                      setNewStatus(c.status);
                      setResponse(c.admin_response ?? '');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-navy-200 px-3 py-1.5 text-xs font-semibold text-navy-700 hover:bg-navy-50"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden /> Review
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={!!active} onClose={() => setActive(null)} title="Review complaint" wide>
        {active && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-4 text-sm">
              <p className="font-semibold text-navy-900">{active.category}</p>
              <p className="mt-1 text-slate-600">{active.description}</p>
              <p className="mt-2 text-xs text-slate-400">
                From {active.user_name} ({active.user_email}) ·{' '}
                {formatDateTime(active.created_at)}
                {active.booking_code ? ` · Booking ${active.booking_code}` : ''}
              </p>
            </div>
            <Field label="Status">
              <select className="input" value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                {COMPLAINT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Response to user" htmlFor="response">
              <textarea
                id="response"
                rows={4}
                className="input"
                placeholder="Write an official response…"
                value={response}
                onChange={(e) => setResponse(e.target.value)}
              />
            </Field>
            <div className="flex gap-2">
              <button type="button" onClick={() => setActive(null)} className="btn-secondary flex-1">
                Close
              </button>
              <button type="button" onClick={saveResponse} disabled={busy} className="btn-primary flex-1">
                {busy ? 'Saving…' : 'Save & notify user'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
