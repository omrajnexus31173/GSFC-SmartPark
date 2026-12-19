'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner } from '@/components/ui';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  allocationLabel,
  categoryLabel,
  cn,
  computeSmartWindow,
  formatCountdown,
  formatDateTime,
  safeBuildISO,
  secondsUntil,
  todayISODate,
} from '@/lib/utils';
import type { ParkingLocation, ParkingSlot, RegisteredVehicle, SlotAvailability } from '@/lib/types';

/** Server-side grace: a booking may start up to 10 minutes in the past ("book now"). */
const PAST_GRACE_MS = 10 * 60 * 1000;

const LEGEND = [
  { color: '#16a34a', label: 'Available' },
  { color: '#dc2626', label: 'Booked / Occupied' },
  { color: '#2563eb', label: 'Selected by you' },
  { color: '#f97316', label: 'Incorrectly parked' },
  { color: '#9ca3af', label: 'Unavailable / Disabled' },
];

export default function BookPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const params = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [vehicles, setVehicles] = useState<RegisteredVehicle[]>([]);
  const [personType, setPersonType] = useState<'student' | 'staff'>('student');
  const [locationId, setLocationId] = useState(params.get('location') ?? '');
  const [vehicleId, setVehicleId] = useState('');
  const [date, setDate] = useState(todayISODate());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [slots, setSlots] = useState<SlotAvailability[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Hold state
  const [holdId, setHoldId] = useState<string | null>(null);
  const [holdExpires, setHoldExpires] = useState<string | null>(null);
  const [holdSeconds, setHoldSeconds] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [holdingSlotId, setHoldingSlotId] = useState<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const currentUserId = useRef<string | null>(null);

  function showError(message: string) {
    setError(message);
    // surface errors even when the user is scrolled down at the slot map
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      currentUserId.current = user?.id ?? null;
      const [{ data: locs }, { data: vehs }, { data: prof }] = await Promise.all([
        supabase.from('parking_locations').select('*').eq('is_active', true).order('sort_order'),
        supabase
          .from('registered_vehicles')
          .select('*')
          .eq('is_active', true)
          .order('created_at'),
        user
          ? supabase.from('profiles').select('person_type').eq('id', user.id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setLocations((locs ?? []) as ParkingLocation[]);
      setVehicles((vehs ?? []) as RegisteredVehicle[]);
      if (prof?.person_type) setPersonType(prof.person_type);
      if (!locationId && locs && locs.length) setLocationId(locs[0].id);
      if (vehs && vehs.length) setVehicleId(vehs[0].id);

      // If the default/selected window has already passed (e.g. the page
      // defaults to 09:00 but it is already afternoon), move to the next
      // bookable window instead of showing green slots that cannot be held.
      const startMs = safeBuildISO(date, startTime)
        ? new Date(safeBuildISO(date, startTime)!).getTime()
        : NaN;
      if (Number.isNaN(startMs) || startMs < Date.now() - PAST_GRACE_MS) {
        const w = computeSmartWindow();
        setDate(w.date);
        setStartTime(w.start);
        setEndTime(w.end);
        setInfo(
          `The previous start time had already passed — the window was moved to the next available slot (${w.date} · ${w.start}–${w.end}).`
        );
      }
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  const vehicle = vehicles.find((v) => v.id === vehicleId);

  const loadSlots = useCallback(async () => {
    if (!locationId || !vehicleId) return;
    setError(null);
    setLoadingSlots(true);
    setSelectedSlot(null);

    const startIso = safeBuildISO(date, startTime);
    const endIso = safeBuildISO(date, endTime);
    if (!startIso || !endIso) {
      setError('Please pick a valid date and start / end time.');
      setLoadingSlots(false);
      return;
    }
    if (new Date(endIso) <= new Date(startIso)) {
      setError('End time must be after start time.');
      setLoadingSlots(false);
      return;
    }
    if (new Date(startIso).getTime() < Date.now() - PAST_GRACE_MS) {
      // Never show green slots for a window that cannot be held.
      setSlots([]);
      setError(
        'This start time has already passed. Choose a current or future start time (up to 10 minutes in the past is allowed) — or click “Refresh availability” to jump to the next bookable window.'
      );
      setLoadingSlots(false);
      return;
    }

    try {
      const { data: slotRows, error: slotErr } = await supabase
        .from('parking_slots')
        .select('*')
        .eq('location_id', locationId)
        .order('seq');

      if (slotErr) {
        setError(slotErr.message);
        return;
      }

      const all = (slotRows ?? []) as ParkingSlot[];
      // Compatibility: vehicle category + account allocation (student ↔ student, staff ↔ staff)
      const compatible = all.filter(
        (s) => vehicle && s.category === vehicle.category && s.allocation === personType
      );

      // Confirmed bookings overlapping the window
      const { data: busyBookings } = await supabase
        .from('bookings')
        .select('slot_id')
        .eq('location_id', locationId)
        .eq('status', 'confirmed')
        .lt('start_at', endIso)
        .gt('end_at', startIso);

      // Active (unexpired) holds overlapping the window — other users' holds
      // only; your own hold must not grey out your own selection.
      const nowIso = new Date().toISOString();
      const { data: activeHolds } = await supabase
        .from('booking_holds')
        .select('slot_id, user_id')
        .eq('location_id', locationId)
        .eq('status', 'active')
        .gt('expires_at', nowIso)
        .lt('start_at', endIso)
        .gt('end_at', startIso);

      const busy = new Set([
        ...(busyBookings ?? []).map((b) => b.slot_id),
        ...(activeHolds ?? [])
          .filter((h) => h.user_id !== currentUserId.current)
          .map((h) => h.slot_id),
      ]);

      const result: SlotAvailability[] = compatible.map((slot) => ({
        slot,
        state: slot.status === 'disabled' ? 'disabled' : busy.has(slot.id) ? 'booked' : 'available',
      }));

      setSlots(result);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Could not load slot availability. Please try again.');
    } finally {
      setLoadingSlots(false);
    }
  }, [supabase, locationId, vehicleId, date, startTime, endTime, vehicle, personType]);

  useEffect(() => {
    if (locationId && vehicleId) loadSlots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId, vehicleId, date, startTime, endTime]);

  // Hold countdown
  useEffect(() => {
    if (!holdExpires) return;
    const tick = () => {
      const s = secondsUntil(holdExpires);
      setHoldSeconds(s);
      if (s <= 0) {
        setHoldId(null);
        setHoldExpires(null);
        setSelectedSlot(null);
        setInfo('Your 1-minute slot hold expired. Please select a slot again.');
        loadSlots();
      }
    };
    tick();
    holdTimer.current = setInterval(tick, 1000);
    return () => {
      if (holdTimer.current) clearInterval(holdTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdExpires]);

  async function selectSlot(slotId: string) {
    if (holdingSlotId) return;
    if (holdId) {
      // release previous hold first
      try {
        await supabase.from('booking_holds').delete().eq('id', holdId);
      } catch {
        /* ignore — server expires stale holds automatically */
      }
      setHoldId(null);
      setHoldExpires(null);
    }
    setError(null);
    setInfo(null);
    setSelectedSlot(slotId);
    setHoldingSlotId(slotId);

    try {
      const startIso = safeBuildISO(date, startTime);
      const endIso = safeBuildISO(date, endTime);
      if (!startIso || !endIso) {
        showError('Please pick a valid date and start / end time.');
        setSelectedSlot(null);
        return;
      }
      if (new Date(startIso).getTime() < Date.now() - PAST_GRACE_MS) {
        showError(
          'This start time has already passed. Please choose a current or future start time (up to 10 minutes in the past is allowed).'
        );
        setSelectedSlot(null);
        return;
      }

      const { data, error: err } = await supabase.rpc('create_slot_hold', {
        p_slot_id: slotId,
        p_vehicle_id: vehicleId,
        p_start_at: startIso,
        p_end_at: endIso,
      });

      if (err) {
        const map: Record<string, string> = {
          SLOT_HELD: 'This slot was just held by another user. Please pick another slot.',
          SLOT_BOOKED: 'This slot is already booked for the selected time.',
          HOLD_EXPIRED: 'Your previous hold expired.',
          VEHICLE_RESTRICTED: 'Your vehicle is currently restricted and cannot book.',
          SLOT_INCOMPATIBLE: 'This slot is not compatible with your vehicle or allocation.',
          'not authenticated': 'Your session has expired. Please sign in again.',
          'vehicle not found': 'That vehicle is no longer registered to your account.',
          'cannot book in the past':
            'This start time has already passed. Please choose a current or future start time (up to 10 minutes in the past is allowed).',
          BOOKING_TOO_LONG: 'The selected duration is longer than the maximum booking window.',
        };
        const key = Object.keys(map).find((k) => err.message.includes(k));
        showError(key ? map[key] : `Could not hold this slot: ${err.message}`);
        setSelectedSlot(null);
        loadSlots();
        return;
      }

      if (!data) {
        showError('The server did not confirm the hold. Please try again.');
        setSelectedSlot(null);
        loadSlots();
        return;
      }

      setHoldId(data as string);
      setHoldExpires(new Date(Date.now() + 60 * 1000).toISOString());
    } catch (e) {
      showError(
        e instanceof Error
          ? `Something went wrong while holding the slot: ${e.message}`
          : 'Something went wrong while holding the slot. Please check your connection and try again.'
      );
      setSelectedSlot(null);
    } finally {
      setHoldingSlotId(null);
    }
  }

  async function confirmBooking() {
    if (!holdId) return;
    setConfirming(true);
    setError(null);
    try {
      const { data, error: err } = await supabase.rpc('convert_hold_to_booking', {
        p_hold_id: holdId,
      });

      if (err) {
        const key = err.message.includes('HOLD_EXPIRED')
          ? 'Your 1-minute hold expired before confirmation. Please select a slot again.'
          : err.message.includes('SLOT_BOOKED')
            ? 'This slot was booked by someone else moments ago.'
            : err.message;
        showError(key);
        setHoldId(null);
        setHoldExpires(null);
        setSelectedSlot(null);
        loadSlots();
        return;
      }

      router.push(`/dashboard/bookings?confirmed=${data}`);
    } catch (e) {
      showError(e instanceof Error ? `Could not confirm the booking: ${e.message}` : 'Could not confirm the booking. Please try again.');
      setConfirming(false);
    }
  }

  async function releaseHold() {
    if (holdId) {
      try {
        await supabase.from('booking_holds').delete().eq('id', holdId);
      } catch {
        /* ignore — server expires stale holds automatically */
      }
    }
    setHoldId(null);
    setHoldExpires(null);
    setSelectedSlot(null);
    setInfo('Hold released. The slot is available again.');
    loadSlots();
  }

  function refreshAvailability() {
    const startIso = safeBuildISO(date, startTime);
    if (!startIso || new Date(startIso).getTime() < Date.now() - PAST_GRACE_MS) {
      // The window is stale — jump to the next bookable one (the changed
      // inputs trigger a reload automatically).
      const w = computeSmartWindow();
      setDate(w.date);
      setStartTime(w.start);
      setEndTime(w.end);
      setInfo(`Window moved to the next available slot (${w.date} · ${w.start}–${w.end}).`);
      return;
    }
    loadSlots();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (vehicles.length === 0) {
    return (
      <div>
        <PageHeader title="Book Parking" subtitle="Reserve a compatible parking slot in three steps." />
        <Alert tone="warning" title="No registered vehicle">
          You need to register a vehicle before booking.{' '}
          <Link href="/dashboard/vehicles" className="font-semibold underline">
            Register a vehicle →
          </Link>
        </Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Book Parking"
        subtitle="Select your vehicle, date and time — then pick a slot from the live map."
        actions={
          <button type="button" onClick={refreshAvailability} className="btn-secondary">
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh availability
          </button>
        }
      />

      {/* Step 1-3 controls */}
      <div className="card mb-6 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Parking location">
          <select
            className="input"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Registered vehicle">
          <select
            className="input"
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_raw} · {categoryLabel(v.category)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input
            type="date"
            className="input"
            min={todayISODate()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Start time">
          <input
            type="time"
            className="input"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </Field>
        <Field label="End time">
          <input
            type="time"
            className="input"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </Field>
      </div>

      {error && (
        <div className="mb-4" ref={errorRef}>
          <Alert tone="error" title="Unable to continue">{error}</Alert>
        </div>
      )}
      {info && (
        <div className="mb-4">
          <Alert tone="info">{info}</Alert>
        </div>
      )}

      {/* Hold banner */}
      {holdId && holdExpires && (
        <div className="mb-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-blue-300 bg-blue-50 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Clock className="h-6 w-6 text-blue-700" aria-hidden />
            <div>
              <p className="font-semibold text-blue-900">
                Slot held for you — confirm within{' '}
                <span className="font-mono text-lg">{formatCountdown(holdSeconds)}</span>
              </p>
              <p className="text-sm text-blue-700">
                The slot is temporarily reserved. If you do not confirm within 1 minute it is
                released automatically.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={releaseHold} className="btn-secondary">
              Release hold
            </button>
            <button type="button" onClick={confirmBooking} disabled={confirming} className="btn-primary">
              {confirming ? 'Confirming…' : 'Confirm booking'}
            </button>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mb-3 flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Legend
        </span>
        {LEGEND.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="h-3.5 w-3.5 rounded-sm" style={{ backgroundColor: l.color }} />
            {l.label}
          </span>
        ))}
      </div>

      {/* Slot map */}
      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold text-navy-900">
            Interactive slot map —{' '}
            {vehicle ? `${categoryLabel(vehicle.category)} · ${allocationLabel(personType)}` : ''}
          </h2>
          <p className="text-xs text-slate-500">
            Only slots compatible with your vehicle category ({vehicle ? categoryLabel(vehicle.category) : '—'}) and
            your {personType} allocation are shown · Availability for{' '}
            {safeBuildISO(date, startTime) ? formatDateTime(safeBuildISO(date, startTime)!) : 'the selected window'}
          </p>
        </div>

        {loadingSlots ? (
          <div className="flex items-center justify-center py-16">
            <Spinner className="h-8 w-8" />
          </div>
        ) : slots.length === 0 ? (
          <Alert tone="info" title="No compatible slots">
            This location has no slots matching your vehicle category / allocation yet. Please
            try another location.
          </Alert>
        ) : (
          <div className="flex flex-wrap gap-3">
            {slots.map(({ slot, state }) => {
              const isSelected = selectedSlot === slot.id;
              const isHolding = holdingSlotId === slot.id;
              const effective = isSelected ? 'selected' : state;
              const colors: Record<string, string> = {
                available: 'border-green-500 bg-green-50 hover:border-green-600',
                booked: 'border-red-300 bg-red-50',
                selected: 'border-blue-600 bg-blue-100 ring-2 ring-blue-400',
                incorrect: 'border-orange-300 bg-orange-50',
                disabled: 'border-slate-300 bg-slate-100',
              };
              return (
                <button
                  key={slot.id}
                  type="button"
                  title={`${slot.slot_code} · ${effective}`}
                  disabled={effective !== 'available' || !!holdId || !!holdingSlotId}
                  onClick={() => selectSlot(slot.id)}
                  className={cn(
                    'flex h-24 w-20 flex-col items-center justify-center rounded-lg border-2 text-xs font-semibold transition',
                    colors[effective],
                    effective === 'available' && 'cursor-pointer',
                    (effective !== 'available' || holdId || holdingSlotId) && 'cursor-not-allowed opacity-80'
                  )}
                >
                  <span className="text-sm font-bold text-navy-900">{slot.slot_code}</span>
                  <span className="mt-1 capitalize text-[10px] text-slate-500">
                    {isHolding ? 'Holding…' : effective}
                  </span>
                  {(isSelected || isHolding) && (
                    <CheckCircle2 className="mt-1 h-4 w-4 text-blue-700" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <p>
            Slots in <strong>green</strong> are available for the selected window. Selecting a
            slot holds it for <strong>60 seconds</strong> while you confirm. The start time must
            be now or in the future (up to <strong>10 minutes in the past</strong> is allowed for
            &ldquo;book now&rdquo;). Availability is enforced server-side in the database — two
            users can never hold or book the same slot for overlapping times.
          </p>
        </div>
      </div>

      {vehicle && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <p>
            You are booking as a <strong>{allocationLabel(personType)}</strong> — only{' '}
            <strong>{personType}</strong> allocations are selectable. Vehicle category{' '}
            <strong>{categoryLabel(vehicle.category)}</strong> is fixed from your vehicle
            registration.
          </p>
        </div>
      )}
    </div>
  );
}
