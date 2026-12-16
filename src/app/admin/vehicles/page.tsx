'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, PageHeader, Spinner, TableShell } from '@/components/ui';
import { Car, Search, ShieldAlert } from 'lucide-react';
import { categoryLabel, formatDate } from '@/lib/utils';
import type { RegisteredVehicle } from '@/lib/types';

export default function AdminVehiclesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState<RegisteredVehicle[]>([]);
  const [search, setSearch] = useState('');
  const [restricted, setRestricted] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function load() {
      const [{ data: vehs }, { data: profs }, { data: restrictions }] = await Promise.all([
        supabase.from('registered_vehicles').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, full_name, email'),
        supabase
          .from('vehicle_restrictions')
          .select('plate_normalized')
          .eq('status', 'active')
          .gt('expires_at', new Date().toISOString()),
      ]);
      const profMap = new Map((profs ?? []).map((p) => [p.id, p]));
      setVehicles(
        (vehs ?? []).map((v) => {
          const owner = profMap.get(v.owner_id) as { full_name: string; email: string } | undefined;
          return {
            ...(v as RegisteredVehicle),
            owner_name: owner?.full_name,
            owner_email: owner?.email,
          };
        })
      );
      setRestricted(new Set((restrictions ?? []).map((r) => r.plate_normalized)));
      setLoading(false);
    }
    load();
  }, [supabase]);

  const filtered = vehicles.filter(
    (v) =>
      !search ||
      v.plate_raw.toLowerCase().includes(search.toLowerCase()) ||
      (v.owner_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (v.owner_email ?? '').toLowerCase().includes(search.toLowerCase())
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
        title="Registered Vehicles"
        subtitle="Number plates are unique across the entire system and enforced at the database level."
      />

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            placeholder="Search by number plate, owner name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No vehicles found" description="Registered vehicles will appear here." />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Number plate</th>
              <th className="table-th">Category</th>
              <th className="table-th">Make / Model</th>
              <th className="table-th">Owner</th>
              <th className="table-th">Registered</th>
              <th className="table-th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50">
                <td className="table-td font-semibold text-navy-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Car className="h-4 w-4 text-navy-400" aria-hidden />
                    {v.plate_raw}
                  </span>
                </td>
                <td className="table-td">{categoryLabel(v.category)}</td>
                <td className="table-td">{v.make_model ?? '—'}</td>
                <td className="table-td">
                  {v.owner_name}
                  <div className="text-xs text-slate-400">{v.owner_email}</div>
                </td>
                <td className="table-td">{formatDate(v.created_at)}</td>
                <td className="table-td">
                  {restricted.has(v.plate_normalized) ? (
                    <span className="chip border border-red-200 bg-red-50 text-red-700">
                      <ShieldAlert className="h-3 w-3" aria-hidden /> Restricted
                    </span>
                  ) : (
                    <span className="chip border border-green-200 bg-green-50 text-green-700">
                      Eligible
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
