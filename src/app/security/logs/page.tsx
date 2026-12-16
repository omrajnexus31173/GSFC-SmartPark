'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { EmptyState, Field, PageHeader, Spinner, TableShell } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';
import type { EntryExitLog } from '@/lib/types';

export default function SecurityLogsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<EntryExitLog[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('entry_exit_logs')
        .select('*, bookings(booking_code), parking_locations(name)')
        .order('created_at', { ascending: false })
        .limit(300);
      setLogs(
        (data ?? []).map((l: Record<string, unknown>) => ({
          ...(l as object),
          booking_code: (l.bookings as { booking_code: string })?.booking_code,
          location_name: (l.parking_locations as { name: string })?.name,
        })) as EntryExitLog[]
      );
      setLoading(false);
    }
    load();
  }, [supabase]);

  const filtered = logs.filter(
    (l) =>
      !filter ||
      l.event === filter ||
      (l.plate_normalized ?? '').includes(filter.toUpperCase()) ||
      (l.booking_code ?? '').toUpperCase().includes(filter.toUpperCase())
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
        title="Entry / Exit Logs"
        subtitle="Recorded verifications (simulated) across all campus parking locations."
      />

      <div className="mb-4 max-w-sm">
        <Field label="Filter">
          <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All events</option>
            <option value="entry">Entry</option>
            <option value="exit">Exit</option>
            <option value="manual_verification">Manual verification</option>
          </select>
        </Field>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No verification logs" description="Entry and exit verifications appear here." />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Time</th>
              <th className="table-th">Event</th>
              <th className="table-th">Booking</th>
              <th className="table-th">Plate</th>
              <th className="table-th">Location</th>
              <th className="table-th">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className="table-td text-xs">{formatDateTime(l.created_at)}</td>
                <td className="table-td">
                  <span
                    className={`chip ${
                      l.event === 'entry'
                        ? 'border border-green-200 bg-green-50 text-green-700'
                        : l.event === 'exit'
                          ? 'border border-blue-200 bg-blue-50 text-blue-700'
                          : 'border border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {l.event.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="table-td text-xs">{l.booking_code ?? '—'}</td>
                <td className="table-td font-medium">{l.plate_normalized ?? '—'}</td>
                <td className="table-td text-xs">{l.location_name ?? '—'}</td>
                <td className="table-td text-xs text-slate-500">{l.notes ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
