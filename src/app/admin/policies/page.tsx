'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner } from '@/components/ui';
import { Save, Settings } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { ParkingPolicy } from '@/lib/types';

export default function AdminPoliciesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<ParkingPolicy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // Editable values
  const [maxHours, setMaxHours] = useState(8);
  const [maxTwo, setMaxTwo] = useState(2);
  const [maxCars, setMaxCars] = useState(2);
  const [rem1, setRem1] = useState(30);
  const [rem2, setRem2] = useState(15);
  const [enf, setEnf] = useState(2);
  const [days, setDays] = useState(7);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('parking_policies').select('*').order('key');
      const list = (data ?? []) as ParkingPolicy[];
      setPolicies(list);
      const booking = list.find((p) => p.key === 'booking_policy')?.value as Record<string, number>;
      const limits = list.find((p) => p.key === 'vehicle_limits')?.value as Record<string, number>;
      const sms = list.find((p) => p.key === 'sms_enforcement')?.value as Record<string, number>;
      if (booking) setMaxHours(Number(booking.max_booking_hours ?? 8));
      if (limits) {
        setMaxTwo(Number(limits.max_two_wheelers ?? 2));
        setMaxCars(Number(limits.max_cars ?? 2));
      }
      if (sms) {
        setRem1(Number(sms.reminder_1_minutes_before ?? 30));
        setRem2(Number(sms.reminder_2_minutes_before ?? 15));
        setEnf(Number(sms.enforce_minutes_after ?? 2));
        setDays(Number(sms.restriction_days ?? 7));
      }
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function savePolicy(key: string, value: Record<string, unknown>, description: string) {
    setBusy(true);
    setError(null);
    setSaved(false);
    const existing = policies.find((p) => p.key === key);
    if (existing) {
      const { error: err } = await supabase
        .from('parking_policies')
        .update({ value })
        .eq('key', key);
      if (err) setError(err.message);
    } else {
      const { error: err } = await supabase
        .from('parking_policies')
        .insert({ key, value, description });
      if (err) setError(err.message);
    }
    await supabase.rpc('log_audit', {
      p_action: 'policy_updated',
      p_entity: 'parking_policies',
      p_entity_id: key,
      p_details: value,
    });
    setBusy(false);
    setSaved(true);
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
        title="Parking Policies"
        subtitle="Configure booking limits, vehicle limits and SMS enforcement rules. Changes apply system-wide immediately."
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {saved && (
        <div className="mb-4">
          <Alert tone="success">Policy saved.</Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Booking policy */}
        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Settings className="h-5 w-5 text-navy-600" aria-hidden /> Booking policy
          </h2>
          <div className="mt-4 space-y-4">
            <Field label="Maximum booking duration (hours)" htmlFor="maxHours">
              <input
                id="maxHours"
                type="number"
                min={1}
                max={24}
                className="input"
                value={maxHours}
                onChange={(e) => setMaxHours(Number(e.target.value))}
              />
            </Field>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                savePolicy(
                  'booking_policy',
                  { max_booking_hours: maxHours, min_booking_minutes: 30, allow_same_day: true },
                  'Booking window rules for students and staff.'
                )
              }
              className="btn-primary w-full"
            >
              <Save className="h-4 w-4" aria-hidden /> Save booking policy
            </button>
          </div>
        </div>

        {/* Vehicle limits */}
        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Settings className="h-5 w-5 text-navy-600" aria-hidden /> Vehicle limits
          </h2>
          <div className="mt-4 space-y-4">
            <Field label="Max two-wheelers per account" htmlFor="maxTwo">
              <input
                id="maxTwo"
                type="number"
                min={0}
                max={10}
                className="input"
                value={maxTwo}
                onChange={(e) => setMaxTwo(Number(e.target.value))}
              />
            </Field>
            <Field label="Max cars per account (small + large)" htmlFor="maxCars">
              <input
                id="maxCars"
                type="number"
                min={0}
                max={10}
                className="input"
                value={maxCars}
                onChange={(e) => setMaxCars(Number(e.target.value))}
              />
            </Field>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                savePolicy(
                  'vehicle_limits',
                  { max_two_wheelers: maxTwo, max_cars: maxCars },
                  'Maximum registered vehicles per account.'
                )
              }
              className="btn-primary w-full"
            >
              <Save className="h-4 w-4" aria-hidden /> Save vehicle limits
            </button>
          </div>
        </div>

        {/* SMS enforcement */}
        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Settings className="h-5 w-5 text-navy-600" aria-hidden /> SMS enforcement
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <Field label="Reminder 1 (min before end)" htmlFor="rem1">
              <input
                id="rem1"
                type="number"
                min={1}
                className="input"
                value={rem1}
                onChange={(e) => setRem1(Number(e.target.value))}
              />
            </Field>
            <Field label="Reminder 2 (min before end)" htmlFor="rem2">
              <input
                id="rem2"
                type="number"
                min={1}
                className="input"
                value={rem2}
                onChange={(e) => setRem2(Number(e.target.value))}
              />
            </Field>
            <Field label="Enforce (min after end)" htmlFor="enf">
              <input
                id="enf"
                type="number"
                min={0}
                className="input"
                value={enf}
                onChange={(e) => setEnf(Number(e.target.value))}
              />
            </Field>
            <Field label="Restriction days" htmlFor="days">
              <input
                id="days"
                type="number"
                min={1}
                max={30}
                className="input"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              />
            </Field>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              savePolicy(
                'sms_enforcement',
                {
                  reminder_1_minutes_before: rem1,
                  reminder_2_minutes_before: rem2,
                  enforce_minutes_after: enf,
                  restriction_days: days,
                },
                'Simulated SMS expiry-confirmation schedule and restriction duration.'
              )
            }
            className="btn-primary mt-4 w-full"
          >
            <Save className="h-4 w-4" aria-hidden /> Save SMS policy
          </button>
        </div>
      </div>

      {/* Raw policy list */}
      <div className="card mt-8 p-5">
        <h2 className="font-semibold text-navy-900">All policy records</h2>
        <div className="mt-3 space-y-2">
          {policies.map((p) => (
            <div key={p.id} className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-navy-800">{p.key}</span>
                <span className="text-xs text-slate-400">Updated {formatDateTime(p.updated_at)}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{p.description}</p>
              <pre className="mt-1 overflow-x-auto text-xs text-slate-600">
                {JSON.stringify(p.value, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
