'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner, StatusChip } from '@/components/ui';
import { categoryLabel, formatDateTime } from '@/lib/utils';
import { Car, LogIn, LogOut, Search, ShieldCheck, UserCheck } from 'lucide-react';

interface VerificationResult {
  id: string;
  booking_code: string;
  start_at: string;
  end_at: string;
  status: string;
  slot_code: string;
  location_name: string;
  plate_raw: string;
  user_name: string;
  restricted: boolean;
}

export default function SecurityVerifyPage() {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [notes, setNotes] = useState('');

  async function search() {
    if (!query.trim()) return;
    setLoading(true);
    setMessage(null);
    setResult(null);

    const plate = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const { data } = await supabase
      .from('bookings')
      .select(
        'id, booking_code, start_at, end_at, status, parking_slots!inner(slot_code), parking_locations!inner(name), registered_vehicles!inner(plate_raw, plate_normalized, owner_id), profiles!inner(full_name)'
      )
      .or(`booking_code.ilike.%${query.trim()}%,registered_vehicles.plate_normalized.ilike.%${plate}%`)
      .order('start_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!data) {
      // try explicit match
      const { data: byPlate } = await supabase
        .from('bookings')
        .select(
          'id, booking_code, start_at, end_at, status, parking_slots!inner(slot_code), parking_locations!inner(name), registered_vehicles!inner(plate_raw, plate_normalized, owner_id), profiles!inner(full_name)'
        )
        .eq('registered_vehicles.plate_normalized', plate)
        .order('start_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!byPlate) {
        setMessage({ tone: 'error', text: 'No booking found for this booking ID or number plate.' });
        setLoading(false);
        return;
      }
      setResult(mapResult(byPlate));
      setLoading(false);
      return;
    }
    setResult(mapResult(data));
    setLoading(false);
  }

  function mapResult(data: Record<string, unknown>): VerificationResult {
    const slot = data.parking_slots as { slot_code: string };
    const loc = data.parking_locations as { name: string };
    const veh = data.registered_vehicles as {
      plate_raw: string;
      plate_normalized: string;
      owner_id: string;
    };
    const prof = data.profiles as { full_name: string };
    return {
      id: data.id as string,
      booking_code: data.booking_code as string,
      start_at: data.start_at as string,
      end_at: data.end_at as string,
      status: data.status as string,
      slot_code: slot?.slot_code ?? '',
      location_name: loc?.name ?? '',
      plate_raw: veh?.plate_raw ?? '',
      user_name: prof?.full_name ?? '',
      restricted: false,
    };
  }

  async function logEvent(event: 'entry' | 'exit' | 'manual_verification') {
    if (!result) return;
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error: err } = await supabase.from('entry_exit_logs').insert({
      booking_id: result.id,
      event,
      plate_normalized: result.plate_raw.replace(/[^A-Z0-9]/g, '').toUpperCase(),
      verified_by: user!.id,
      notes: notes || null,
    });

    if (err) {
      setMessage({ tone: 'error', text: `Log failed: ${err.message}` });
    } else {
      setMessage({
        tone: 'success',
        text: `${event === 'entry' ? 'Entry' : event === 'exit' ? 'Exit' : 'Manual verification'} recorded for ${result.plate_raw} (simulated verification — no hardware devices used).`,
      });
      setNotes('');
    }
    setLoading(false);
  }

  return (
    <div>
      <PageHeader
        title="Security Portal — Vehicle Verification"
        subtitle="Search a booking or number plate, then verify entry and exit. All verification is software-simulated (no cameras, sensors or barriers)."
      />

      <div className="mb-6">
        <Alert tone="info" title="Simulated verification">
          This prototype performs manual/simulated entry-exit verification only. No physical
          hardware, ESP32, MQTT or camera integrations are used.
        </Alert>
      </div>

      {/* Search */}
      <div className="card mb-6 p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              className="input pl-9"
              placeholder="Enter booking ID (e.g. BK-261216-A1B2C3) or number plate (e.g. GJ06AB1234)…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search()}
            />
          </div>
          <button type="button" onClick={search} disabled={loading} className="btn-primary">
            <Search className="h-4 w-4" aria-hidden /> Verify
          </button>
        </div>
      </div>

      {message && (
        <div className="mb-6">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {result && !loading && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Booking card */}
          <div className="card p-6 lg:col-span-2">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-navy-900">{result.booking_code}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {result.location_name} · Slot {result.slot_code}
                </p>
              </div>
              <StatusChip status={result.status} />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Vehicle number</dt>
                <dd className="flex items-center gap-1.5 font-semibold text-navy-900">
                  <Car className="h-4 w-4 text-navy-400" aria-hidden />
                  {result.plate_raw}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Vehicle owner</dt>
                <dd className="font-medium text-slate-800">{result.user_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Valid from</dt>
                <dd className="font-medium text-slate-800">{formatDateTime(result.start_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Valid until</dt>
                <dd className="font-medium text-slate-800">{formatDateTime(result.end_at)}</dd>
              </div>
            </dl>

            <div className="mt-6">
              <Field label="Verification notes (optional)" htmlFor="notes">
                <input
                  id="notes"
                  className="input"
                  placeholder="e.g. driving licence checked"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button type="button" onClick={() => logEvent('entry')} className="btn-primary">
                <LogIn className="h-4 w-4" aria-hidden /> Verify entry
              </button>
              <button type="button" onClick={() => logEvent('exit')} className="btn-primary">
                <LogOut className="h-4 w-4" aria-hidden /> Verify exit
              </button>
              <button type="button" onClick={() => logEvent('manual_verification')} className="btn-secondary">
                <UserCheck className="h-4 w-4" aria-hidden /> Manual verification
              </button>
            </div>
          </div>

          {/* Validity summary */}
          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <ShieldCheck className="h-5 w-5 text-green-600" aria-hidden /> Validity check
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-center justify-between rounded-lg bg-green-50 px-4 py-2.5">
                <span className="text-green-800">Booking status</span>
                <StatusChip status={result.status} />
              </li>
              <li className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-2.5">
                <span className="text-slate-600">Time window</span>
                <span className="font-medium text-slate-800">
                  {new Date(result.start_at) <= new Date() && new Date(result.end_at) > new Date()
                    ? 'Currently active'
                    : new Date(result.start_at) > new Date()
                      ? 'Upcoming'
                      : 'Expired'}
                </span>
              </li>
              <li className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-2.5">
                <span className="text-slate-600">Verification mode</span>
                <span className="font-medium text-slate-800">Simulated / manual</span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
