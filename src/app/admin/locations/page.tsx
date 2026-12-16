'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, Modal, PageHeader, Spinner, TableShell } from '@/components/ui';
import { MapPin, Pencil, Plus } from 'lucide-react';
import type { ParkingLocation } from '@/lib/types';

export default function AdminLocationsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<(ParkingLocation & { total: number })[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ParkingLocation | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data: locs } = await supabase
      .from('parking_locations')
      .select('*')
      .order('sort_order');
    const withCounts = await Promise.all(
      (locs ?? []).map(async (l) => {
        const { count } = await supabase
          .from('parking_slots')
          .select('id', { count: 'exact', head: true })
          .eq('location_id', l.id);
        return { ...(l as ParkingLocation), total: count ?? 0 };
      })
    );
    setLocations(withCounts);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  function openCreate() {
    setEditing(null);
    setName('');
    setCode('');
    setDescription('');
    setError(null);
    setOpen(true);
  }

  function openEdit(loc: ParkingLocation) {
    setEditing(loc);
    setName(loc.name);
    setCode(loc.code);
    setDescription(loc.description ?? '');
    setError(null);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (editing) {
      const { error: err } = await supabase
        .from('parking_locations')
        .update({ name, code: code.toUpperCase(), description })
        .eq('id', editing.id);
      if (err) setError(err.message);
    } else {
      const { error: err } = await supabase.from('parking_locations').insert({
        name,
        code: code.toUpperCase(),
        description,
        sort_order: locations.length + 1,
      });
      if (err) setError(err.message);
    }
    setBusy(false);
    if (!error) {
      setOpen(false);
      load();
    }
  }

  async function toggleActive(loc: ParkingLocation) {
    await supabase.from('parking_locations').update({ is_active: !loc.is_active }).eq('id', loc.id);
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
        title="Parking Locations"
        subtitle="Each location maintains an independent slot inventory, allocations and analytics. New locations can be added without core system changes."
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> Add location
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {locations.map((loc) => (
          <div key={loc.id} className="card p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-navy-50 p-2.5 text-navy-700">
                  <MapPin className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <h3 className="font-semibold text-navy-900">{loc.name}</h3>
                  <p className="text-xs text-slate-400">Code {loc.code}</p>
                </div>
              </div>
              <span
                className={`chip ${loc.is_active ? 'border border-green-200 bg-green-50 text-green-700' : 'border border-slate-200 bg-slate-100 text-slate-500'}`}
              >
                {loc.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="mt-3 line-clamp-2 text-sm text-slate-500">
              {loc.description ?? 'No description.'}
            </p>
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-slate-600">
                <strong>{loc.total}</strong> slots defined
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(loc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(loc)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {loc.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit parking location' : 'Add parking location'}
      >
        <form onSubmit={save} className="space-y-4">
          {error && <Alert tone="error" title="Save failed">{error}</Alert>}
          <Field label="Location name" htmlFor="name">
            <input
              id="name"
              required
              className="input"
              placeholder="e.g. Under Anviksha Building"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Short code" htmlFor="code" hint="Used internally, e.g. AVK-UND">
            <input
              id="code"
              required
              className="input uppercase"
              placeholder="AVK-UND"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Field label="Description" htmlFor="description">
            <textarea
              id="description"
              rows={3}
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create location'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
