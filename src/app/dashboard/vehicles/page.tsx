'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, TableShell } from '@/components/ui';
import { Car, Plus, Trash2 } from 'lucide-react';
import { categoryLabel, formatDate, normalizePlate } from '@/lib/utils';
import { VEHICLE_CATEGORIES } from '@/lib/constants';
import type { RegisteredVehicle } from '@/lib/types';

export default function VehiclesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState<RegisteredVehicle[]>([]);
  const [open, setOpen] = useState(false);
  const [plate, setPlate] = useState('');
  const [category, setCategory] = useState('two_wheeler');
  const [makeModel, setMakeModel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState({ max_two_wheelers: 2, max_cars: 2 });

  async function load() {
    const [{ data: vehs }, { data: policy }] = await Promise.all([
      supabase.from('registered_vehicles').select('*').order('created_at', { ascending: false }),
      supabase.from('parking_policies').select('value').eq('key', 'vehicle_limits').maybeSingle(),
    ]);
    setVehicles((vehs ?? []) as RegisteredVehicle[]);
    if (policy?.value) {
      setLimits({
        max_two_wheelers: Number(policy.value.max_two_wheelers ?? 2),
        max_cars: Number(policy.value.max_cars ?? 2),
      });
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  const twCount = vehicles.filter((v) => v.category === 'two_wheeler').length;
  const carCount = vehicles.filter((v) => v.category !== 'two_wheeler').length;

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error: err } = await supabase.rpc('register_vehicle', {
      p_plate: plate,
      p_category: category,
      p_make_model: makeModel || null,
    });
    setBusy(false);
    if (err) {
      const map: Record<string, string> = {
        VEHICLE_PLATE_EXISTS:
          'This number plate is already registered to an account in the system.',
        VEHICLE_LIMIT: 'You have reached the maximum number of vehicles allowed in this category.',
      };
      const key = Object.keys(map).find((k) => err.message.includes(k));
      setError(key ? map[key] : err.message);
      return;
    }
    setOpen(false);
    setPlate('');
    setMakeModel('');
    load();
  }

  async function remove(id: string) {
    await supabase.from('registered_vehicles').update({ is_active: false }).eq('id', id);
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
        title="My Vehicles"
        subtitle={`Register up to ${limits.max_two_wheelers} two-wheelers and ${limits.max_cars} cars. Number plates are unique across the entire system.`}
        actions={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> Register vehicle
          </button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="card flex items-center justify-between p-5">
          <div>
            <p className="text-sm text-slate-500">Two-wheelers</p>
            <p className="text-xl font-bold text-navy-900">
              {twCount} / {limits.max_two_wheelers}
            </p>
          </div>
          <Car className="h-8 w-8 text-navy-400" aria-hidden />
        </div>
        <div className="card flex items-center justify-between p-5">
          <div>
            <p className="text-sm text-slate-500">Cars (small + large)</p>
            <p className="text-xl font-bold text-navy-900">
              {carCount} / {limits.max_cars}
            </p>
          </div>
          <Car className="h-8 w-8 text-navy-400" aria-hidden />
        </div>
      </div>

      {vehicles.length === 0 ? (
        <EmptyState
          title="No vehicles registered"
          description="Register a bike, scooter or car to start booking parking slots."
          action={
            <button type="button" onClick={() => setOpen(true)} className="btn-primary">
              Register vehicle
            </button>
          }
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Number plate</th>
              <th className="table-th">Category</th>
              <th className="table-th">Make / Model</th>
              <th className="table-th">Registered on</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vehicles.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50">
                <td className="table-td font-semibold text-navy-900">{v.plate_raw}</td>
                <td className="table-td">{categoryLabel(v.category)}</td>
                <td className="table-td">{v.make_model ?? '—'}</td>
                <td className="table-td">{formatDate(v.created_at)}</td>
                <td className="table-td text-right">
                  <button
                    type="button"
                    onClick={() => remove(v.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Register a vehicle">
        <form onSubmit={register} className="space-y-4">
          {error && <Alert tone="error" title="Registration failed">{error}</Alert>}
          <Field label="Registration number plate" htmlFor="plate" hint={`Normalized form: ${plate ? normalizePlate(plate) : 'ABC1234'}`}>
            <input
              id="plate"
              required
              className="input uppercase"
              placeholder="e.g. GJ-06-AB-1234"
              value={plate}
              onChange={(e) => setPlate(e.target.value)}
            />
          </Field>
          <Field label="Vehicle category" htmlFor="category">
            <select
              id="category"
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {VEHICLE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label} — {c.example}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Make / Model (optional)" htmlFor="make">
            <input
              id="make"
              className="input"
              placeholder="e.g. Honda Activa / Maruti Swift"
              value={makeModel}
              onChange={(e) => setMakeModel(e.target.value)}
            />
          </Field>
          <Alert tone="info">
            The category saved here is reused for every future booking. Duplicate number plates
            are rejected by the database.
          </Alert>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Registering…' : 'Register vehicle'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
