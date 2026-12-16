'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, TableShell } from '@/components/ui';
import { Plus, Siren } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { ParkingIncident, ParkingLocation } from '@/lib/types';

export default function SecurityIncidentsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [incidents, setIncidents] = useState<ParkingIncident[]>([]);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [open, setOpen] = useState(false);
  const [locationId, setLocationId] = useState('');
  const [type, setType] = useState<'incorrect_parking' | 'parking_incident' | 'other'>('incorrect_parking');
  const [plate, setPlate] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [{ data: incs }, { data: locs }] = await Promise.all([
      supabase
        .from('parking_incidents')
        .select('*, parking_locations(name)')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('parking_locations').select('*').order('sort_order'),
    ]);
    setIncidents(
      (incs ?? []).map((i: Record<string, unknown>) => ({
        ...(i as object),
        location_name: (i.parking_locations as { name: string })?.name,
      })) as ParkingIncident[]
    );
    setLocations((locs ?? []) as ParkingLocation[]);
    if ((locs ?? []).length) setLocationId((locs as ParkingLocation[])[0].id);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error: err } = await supabase.from('parking_incidents').insert({
      location_id: locationId || null,
      incident_type: type,
      plate_normalized: plate ? plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : null,
      description,
      reported_by: user!.id,
    });
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    setBusy(false);
    setOpen(false);
    setDescription('');
    setPlate('');
    load();
  }

  async function advance(id: string, status: 'reviewing' | 'resolved') {
    await supabase.from('parking_incidents').update({ status }).eq('id', id);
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
        title="Incidents & Reports"
        subtitle="Report incorrect parking and campus parking incidents. Incidents are reviewed by the administration."
        actions={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> Report incident
          </button>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {incidents.length === 0 ? (
        <EmptyState
          title="No incidents reported"
          description="Incorrect parking and incident reports submitted by security personnel appear here."
          action={
            <button type="button" onClick={() => setOpen(true)} className="btn-primary">
              Report incident
            </button>
          }
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Type</th>
              <th className="table-th">Location</th>
              <th className="table-th">Plate</th>
              <th className="table-th">Description</th>
              <th className="table-th">Reported</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {incidents.map((i) => (
              <tr key={i.id} className="hover:bg-slate-50">
                <td className="table-td">
                  <span className="chip border border-orange-200 bg-orange-50 text-orange-800">
                    <Siren className="h-3 w-3" aria-hidden />
                    {i.incident_type.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="table-td">{i.location_name ?? '—'}</td>
                <td className="table-td font-medium">{i.plate_normalized ?? '—'}</td>
                <td className="table-td max-w-xs text-xs">{i.description}</td>
                <td className="table-td text-xs">{formatDateTime(i.created_at)}</td>
                <td className="table-td capitalize">{i.status}</td>
                <td className="table-td text-right">
                  <div className="flex justify-end gap-1.5">
                    {i.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => advance(i.id, 'reviewing')}
                        className="rounded-lg border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                      >
                        Review
                      </button>
                    )}
                    {i.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => advance(i.id, 'resolved')}
                        className="rounded-lg border border-green-200 px-2.5 py-1 text-xs font-semibold text-green-700 hover:bg-green-50"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Report a parking incident">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Incident type">
            <select className="input" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              <option value="incorrect_parking">Incorrect parking (vehicle parked wrongly)</option>
              <option value="parking_incident">Parking incident</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Location">
            <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vehicle number plate (if applicable)" htmlFor="plate">
            <input
              id="plate"
              className="input uppercase"
              placeholder="e.g. GJ06AB1234"
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
            />
          </Field>
          <Field label="Description" htmlFor="description">
            <textarea
              id="description"
              required
              rows={4}
              className="input"
              placeholder="Describe what happened…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Submitting…' : 'Submit report'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
