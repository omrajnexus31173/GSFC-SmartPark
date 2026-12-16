'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { VehicleRestriction } from '@/lib/types';

export default function RestrictionsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [restrictions, setRestrictions] = useState<VehicleRestriction[]>([]);
  const [plateMap, setPlateMap] = useState<Record<string, string>>({});

  useEffect(() => {
    async function load() {
      const { data: vehs } = await supabase
        .from('registered_vehicles')
        .select('plate_normalized, plate_raw');
      const plates = (vehs ?? []).map((v) => v.plate_normalized);
      const map: Record<string, string> = {};
      for (const v of vehs ?? []) map[v.plate_normalized] = v.plate_raw;
      setPlateMap(map);

      let rows: VehicleRestriction[] = [];
      if (plates.length) {
        const { data } = await supabase
          .from('vehicle_restrictions')
          .select('*')
          .in('plate_normalized', plates)
          .order('created_at', { ascending: false });
        rows = (data ?? []) as VehicleRestriction[];
      }
      setRestrictions(rows);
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

  const active = restrictions.filter((r) => r.status === 'active' && new Date(r.expires_at) > new Date());

  return (
    <div>
      <PageHeader
        title="Vehicle Restrictions"
        subtitle="Restrictions apply across all five university parking locations and lift automatically after seven days."
      />

      {active.length === 0 ? (
        <div className="mb-6">
          <Alert tone="success" title="No active restrictions">
            All your registered vehicles are eligible for booking.
          </Alert>
        </div>
      ) : (
        <div className="mb-6">
          <Alert tone="error" title={`${active.length} active restriction(s)`}>
            A restricted vehicle cannot create new bookings until the restriction expires or is
            overridden by an administrator (with audit trail).
          </Alert>
        </div>
      )}

      {restrictions.length === 0 ? (
        <EmptyState
          title="No restriction history"
          description="Restrictions appear here if expiry-vacate confirmations are missed after parking sessions."
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Plate</th>
              <th className="table-th">Reason</th>
              <th className="table-th">Start</th>
              <th className="table-th">Expiry</th>
              <th className="table-th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {restrictions.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="table-td font-semibold text-navy-900">
                  {plateMap[r.plate_normalized] ?? r.plate_normalized}
                </td>
                <td className="table-td">{r.reason}</td>
                <td className="table-td">{formatDateTime(r.starts_at)}</td>
                <td className="table-td">{formatDateTime(r.expires_at)}</td>
                <td className="table-td">
                  <StatusChip status={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <div className="card mt-6 flex items-start gap-4 p-5">
        {active.length ? (
          <ShieldAlert className="h-8 w-8 shrink-0 text-red-500" aria-hidden />
        ) : (
          <ShieldCheck className="h-8 w-8 shrink-0 text-green-500" aria-hidden />
        )}
        <div>
          <h3 className="font-semibold text-navy-900">How restriction enforcement works</h3>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">
            <li>30 minutes before your booking ends, you receive the first simulated SMS asking you to confirm you will vacate.</li>
            <li>15 minutes before the end, a second reminder is sent.</li>
            <li>Responding NO — or missing either required response — restricts the vehicle for 7 days across all locations.</li>
            <li>Restrictions lift automatically after 7 days.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
