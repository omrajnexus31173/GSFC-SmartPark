'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { ShieldAlert, ShieldCheck, Undo2 } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { VehicleRestriction } from '@/lib/types';

export default function AdminRestrictionsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<VehicleRestriction[]>([]);
  const [filter, setFilter] = useState('active');
  const [overrideTarget, setOverrideTarget] = useState<VehicleRestriction | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [{ data: restrictions }, { data: vehs }, { data: profs }] = await Promise.all([
        supabase.from('vehicle_restrictions').select('*').order('created_at', { ascending: false }),
        supabase.from('registered_vehicles').select('id, plate_raw, owner_id'),
        supabase.from('profiles').select('id, full_name'),
      ]);
      const vehMap = new Map((vehs ?? []).map((v) => [v.id, v]));
      const profMap = new Map((profs ?? []).map((p) => [p.id, p]));

      setRows(
        (restrictions ?? []).map((r: VehicleRestriction) => {
          const veh = r.vehicle_id ? (vehMap.get(r.vehicle_id) as { plate_raw: string; owner_id: string } | undefined) : undefined;
          const owner = veh ? (profMap.get(veh.owner_id) as { full_name: string } | undefined) : undefined;
          return {
            ...r,
            plate_raw: veh?.plate_raw ?? r.plate_normalized,
            owner_name: owner?.full_name ?? '—',
          };
        })
      );
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function doOverride() {
    if (!overrideTarget) return;
    setBusy(true);
    setError(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error: err } = await supabase
      .from('vehicle_restrictions')
      .update({
        status: 'overridden',
        overridden_by: user!.id,
        overridden_at: new Date().toISOString(),
        override_reason: overrideReason || 'Admin review override',
      })
      .eq('id', overrideTarget.id);
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    await supabase.rpc('log_audit', {
      p_action: 'restriction_overridden',
      p_entity: 'vehicle_restrictions',
      p_entity_id: overrideTarget.id,
      p_details: {
        plate: overrideTarget.plate_normalized,
        reason: overrideReason,
      },
    });
    setBusy(false);
    setOverrideTarget(null);
    setOverrideReason('');
    setRows((prev) =>
      prev.map((r) =>
        r.id === overrideTarget.id ? { ...r, status: 'overridden' as const } : r
      )
    );
  }

  const filtered = rows.filter((r) => !filter || r.status === filter);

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
        title="Vehicle Restrictions"
        subtitle="Seven-day restrictions applied by SMS expiry enforcement. Overrides require a reason and are fully audit-logged."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-4 p-5">
          <ShieldAlert className="h-8 w-8 text-red-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Active restrictions</p>
            <p className="text-xl font-bold text-navy-900">
              {rows.filter((r) => r.status === 'active').length}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <Undo2 className="h-8 w-8 text-amber-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Overridden</p>
            <p className="text-xl font-bold text-navy-900">
              {rows.filter((r) => r.status === 'overridden').length}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <ShieldCheck className="h-8 w-8 text-green-500" aria-hidden />
          <div>
            <p className="text-sm text-slate-500">Expired automatically</p>
            <p className="text-xl font-bold text-navy-900">
              {rows.filter((r) => r.status === 'expired').length}
            </p>
          </div>
        </div>
      </div>

      <div className="mb-4 max-w-xs">
        <Field label="Filter by status">
          <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="overridden">Overridden</option>
            <option value="">All</option>
          </select>
        </Field>
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No restrictions in this view"
          description="Restrictions appear here when expiry-vacate SMS confirmations are missed or answered NO."
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Plate</th>
              <th className="table-th">Owner</th>
              <th className="table-th">Reason</th>
              <th className="table-th">Start</th>
              <th className="table-th">Expiry</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="table-td font-semibold text-navy-900">{r.plate_raw}</td>
                <td className="table-td">{r.owner_name}</td>
                <td className="table-td max-w-xs text-xs">{r.reason}</td>
                <td className="table-td">{formatDateTime(r.starts_at)}</td>
                <td className="table-td">{formatDateTime(r.expires_at)}</td>
                <td className="table-td">
                  <StatusChip status={r.status} />
                  {r.override_reason && (
                    <div className="mt-1 max-w-[180px] truncate text-[10px] text-slate-400" title={r.override_reason}>
                      {r.override_reason}
                    </div>
                  )}
                </td>
                <td className="table-td text-right">
                  {r.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => setOverrideTarget(r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden /> Override
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={!!overrideTarget} onClose={() => setOverrideTarget(null)} title="Override restriction">
        <div className="space-y-4">
          <Alert tone="warning" title="Authorized action">
            Overriding lifts the restriction for <strong>{overrideTarget?.plate_raw}</strong>. The
            action, your account and the reason are written to the audit trail.
          </Alert>
          <Field label="Override reason" htmlFor="overrideReason">
            <textarea
              id="overrideReason"
              rows={3}
              className="input"
              placeholder="Explain why this restriction is being lifted…"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOverrideTarget(null)} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="button" onClick={doOverride} disabled={busy} className="btn-primary flex-1">
              {busy ? 'Applying…' : 'Override restriction'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
