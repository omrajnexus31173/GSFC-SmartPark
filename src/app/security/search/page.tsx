'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { Search, ShieldAlert } from 'lucide-react';
import { categoryLabel, formatDateTime } from '@/lib/utils';
import type { Booking, VehicleRestriction } from '@/lib/types';

export default function SecuritySearchPage() {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [restrictions, setRestrictions] = useState<VehicleRestriction[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function runSearch() {
    if (!query.trim()) return;
    setLoading(true);
    const plate = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    const [{ data: bks }, { data: rsts }] = await Promise.all([
      supabase
        .from('bookings')
        .select(
          '*, parking_slots!inner(slot_code, category), parking_locations!inner(name), registered_vehicles!inner(plate_raw, plate_normalized, category), profiles!inner(full_name, email)'
        )
        .or(`booking_code.ilike.%${query.trim()}%,registered_vehicles.plate_normalized.ilike.%${plate}%`)
        .order('start_at', { ascending: false })
        .limit(50),
      supabase
        .from('vehicle_restrictions')
        .select('*')
        .ilike('plate_normalized', `%${plate}%`)
        .limit(20),
    ]);

    setBookings(
      (bks ?? []).map((b: Record<string, unknown>) => {
        const slot = b.parking_slots as { slot_code: string; category: string };
        const loc = b.parking_locations as { name: string };
        const veh = b.registered_vehicles as { plate_raw: string; category: string };
        const prof = b.profiles as { full_name: string; email: string };
        return {
          ...(b as object),
          slot_code: slot?.slot_code,
          location_name: loc?.name,
          plate_raw: veh?.plate_raw,
          vehicle_category: veh?.category,
          user_name: prof?.full_name,
          user_email: prof?.email,
        };
      }) as Booking[]
    );
    setRestrictions((rsts ?? []) as VehicleRestriction[]);
    setSearched(true);
    setLoading(false);
  }

  return (
    <div>
      <PageHeader
        title="Plate & Booking Search"
        subtitle="Search bookings and number plates across all five campus parking locations."
      />

      <div className="card mb-6 flex flex-col gap-3 p-5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            placeholder="Booking ID or number plate…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch()}
          />
        </div>
        <button type="button" onClick={runSearch} disabled={loading} className="btn-primary">
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {!loading && searched && (
        <>
          {restrictions.length > 0 && (
            <div className="mb-6">
              <Alert tone="error" title="Restriction records found">
                {restrictions.map((r) => (
                  <p key={r.id}>
                    <strong>{r.plate_normalized}</strong> — {r.reason} ({r.status}, expires{' '}
                    {formatDateTime(r.expires_at)})
                  </p>
                ))}
              </Alert>
            </div>
          )}

          {bookings.length === 0 ? (
            <EmptyState
              title="No bookings found"
              description="Try a different booking ID or number plate."
            />
          ) : (
            <TableShell>
              <thead>
                <tr>
                  <th className="table-th">Booking</th>
                  <th className="table-th">Vehicle</th>
                  <th className="table-th">User</th>
                  <th className="table-th">Location / Slot</th>
                  <th className="table-th">Schedule</th>
                  <th className="table-th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="table-td font-medium text-navy-900">{b.booking_code}</td>
                    <td className="table-td">
                      {b.plate_raw}
                      <div className="text-xs text-slate-400">
                        {b.vehicle_category ? categoryLabel(b.vehicle_category) : ''}
                      </div>
                    </td>
                    <td className="table-td">
                      {b.user_name}
                      <div className="text-xs text-slate-400">{b.user_email}</div>
                    </td>
                    <td className="table-td">
                      {b.location_name}
                      <div className="text-xs text-slate-400">Slot {b.slot_code}</div>
                    </td>
                    <td className="table-td text-xs">
                      {formatDateTime(b.start_at)} → {formatDateTime(b.end_at)}
                    </td>
                    <td className="table-td">
                      <StatusChip status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          )}
        </>
      )}
    </div>
  );
}
