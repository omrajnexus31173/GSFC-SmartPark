'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, PageHeader, Spinner, TableShell } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';

interface CancellationRow {
  id: string;
  created_at: string;
  reason: string | null;
  bookings: { booking_code: string; start_at: string } | null;
  profiles: { full_name: string; email: string } | null;
  count?: number;
}

export default function AdminCancellationsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CancellationRow[]>([]);
  const [repeatOffenders, setRepeatOffenders] = useState<
    { name: string; email: string; count: number }[]
  >([]);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('cancellation_records')
        .select(
          'id, created_at, reason, bookings(booking_code, start_at), profiles(full_name, email)'
        )
        .order('created_at', { ascending: false })
        .limit(300);

      const list = (data ?? []) as unknown as CancellationRow[];
      setRows(list);

      // Monitor repeated cancellations per user
      const counts = new Map<string, { name: string; email: string; count: number }>();
      for (const r of list) {
        const key = r.profiles?.email ?? 'unknown';
        const cur = counts.get(key) ?? {
          name: r.profiles?.full_name ?? 'Unknown',
          email: r.profiles?.email ?? '—',
          count: 0,
        };
        cur.count++;
        counts.set(key, cur);
      }
      setRepeatOffenders([...counts.values()].filter((c) => c.count >= 3).sort((a, b) => b.count - a.count));
      setLoading(false);
    }
    load();
  }, [supabase]);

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
        title="Cancellation History"
        subtitle="Track cancellations and monitor repeated cancellation patterns."
      />

      {repeatOffenders.length > 0 && (
        <div className="mb-6">
          <Alert tone="warning" title="Repeated cancellations detected">
            {repeatOffenders.map((r) => (
              <p key={r.email}>
                {r.name} ({r.email}) — {r.count} cancellations
              </p>
            ))}
          </Alert>
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="No cancellations recorded" description="Cancelled bookings will appear here with their reasons." />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Booking</th>
              <th className="table-th">User</th>
              <th className="table-th">Original start</th>
              <th className="table-th">Reason</th>
              <th className="table-th">Cancelled at</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">
                  {r.bookings?.booking_code ?? '—'}
                </td>
                <td className="table-td">
                  {r.profiles?.full_name}
                  <div className="text-xs text-slate-400">{r.profiles?.email}</div>
                </td>
                <td className="table-td">{formatDateTime(r.bookings?.start_at)}</td>
                <td className="table-td">{r.reason ?? '—'}</td>
                <td className="table-td">{formatDateTime(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
