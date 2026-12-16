'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { Search } from 'lucide-react';
import { categoryLabel, formatDateTime, todayISODate } from '@/lib/utils';
import type { Booking } from '@/lib/types';

export default function AdminBookingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  const [locationId, setLocationId] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
      const { data: locs } = await supabase.from('parking_locations').select('id, name').order('sort_order');
      setLocations(locs ?? []);

      let q = supabase
        .from('bookings')
        .select(
          '*, parking_slots!inner(slot_code, category), parking_locations!inner(name), registered_vehicles!inner(plate_raw, category), profiles!inner(full_name, email)'
        )
        .order('start_at', { ascending: false })
        .limit(500);

      if (locationId) q = q.eq('location_id', locationId);
      if (status) q = q.eq('status', status);
      if (dateFrom) q = q.gte('start_at', new Date(`${dateFrom}T00:00:00+05:30`).toISOString());
      if (dateTo) q = q.lte('start_at', new Date(`${dateTo}T23:59:59+05:30`).toISOString());

      const { data } = await q;
      let rows = (data ?? []).map((b: Record<string, unknown>) => {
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
      }) as Booking[];

      if (category) rows = rows.filter((b) => b.vehicle_category === category);
      if (search) {
        const s = search.toLowerCase();
        rows = rows.filter(
          (b) =>
            b.booking_code.toLowerCase().includes(s) ||
            (b.plate_raw ?? '').toLowerCase().includes(s) ||
            (b.user_name ?? '').toLowerCase().includes(s) ||
            (b.slot_code ?? '').toLowerCase().includes(s)
        );
      }
      setBookings(rows);
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, locationId, status, category, dateFrom, dateTo]);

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
        title="Bookings"
        subtitle="Monitor all bookings across the five parking locations with filters and search."
      />

      <div className="card mb-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Location">
          <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
            <option value="completed">Completed</option>
            <option value="no_show">No Show</option>
          </select>
        </Field>
        <Field label="Vehicle category">
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            <option value="two_wheeler">Two-Wheeler</option>
            <option value="small_car">Small Car</option>
            <option value="large_car">Large Car</option>
          </select>
        </Field>
        <Field label="From">
          <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </Field>
        <Field label="To">
          <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </Field>
        <Field label="Search">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              className="input pl-9"
              placeholder="Code, plate, user, slot…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </Field>
      </div>

      {bookings.length === 0 ? (
        <EmptyState title="No bookings match the filters" description="Adjust the filters and try again." />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Booking</th>
              <th className="table-th">User</th>
              <th className="table-th">Location / Slot</th>
              <th className="table-th">Vehicle</th>
              <th className="table-th">Schedule</th>
              <th className="table-th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">{b.booking_code}</td>
                <td className="table-td">
                  {b.user_name}
                  <div className="text-xs text-slate-400">{b.user_email}</div>
                </td>
                <td className="table-td">
                  {b.location_name}
                  <div className="text-xs text-slate-400">Slot {b.slot_code}</div>
                </td>
                <td className="table-td">
                  {b.plate_raw}
                  <div className="text-xs text-slate-400">
                    {b.vehicle_category ? categoryLabel(b.vehicle_category) : ''}
                  </div>
                </td>
                <td className="table-td">
                  <div>{formatDateTime(b.start_at)}</div>
                  <div className="text-xs text-slate-400">to {formatDateTime(b.end_at)}</div>
                </td>
                <td className="table-td">
                  <StatusChip status={b.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
