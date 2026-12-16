'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Spinner, StatusChip } from '@/components/ui';
import {
  Car,
  Clock,
  MessageSquareWarning,
  Phone,
  Plus,
  ShieldAlert,
  TicketCheck,
} from 'lucide-react';
import { formatDateTime, formatCountdown, secondsUntil } from '@/lib/utils';
import type { Booking, ParkingLocation, Profile, RegisteredVehicle } from '@/lib/types';

export default function DashboardPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [availability, setAvailability] = useState<Record<string, number>>({});
  const [vehicles, setVehicles] = useState<RegisteredVehicle[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [restrictions, setRestrictions] = useState<{ plate_normalized: string; expires_at: string; reason: string }[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [{ data: prof }, { data: locs }, { data: vehs }, { data: bks }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('parking_locations').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('registered_vehicles').select('*').eq('owner_id', user.id).eq('is_active', true),
        supabase
          .from('bookings')
          .select(
            '*, parking_slots!inner(slot_code), parking_locations!inner(name), registered_vehicles!inner(plate_raw, plate_normalized)'
          )
          .eq('user_id', user.id)
          .in('status', ['confirmed'])
          .order('start_at', { ascending: true }),
      ]);

      // Live availability per location for the next 30 minutes
      const nowIso = new Date().toISOString();
      const soonIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const avail: Record<string, number> = {};
      for (const loc of locs ?? []) {
        const [{ count: total }, { count: busy }] = await Promise.all([
          supabase
            .from('parking_slots')
            .select('id', { count: 'exact', head: true })
            .eq('location_id', loc.id)
            .eq('status', 'active'),
          supabase
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('location_id', loc.id)
            .eq('status', 'confirmed')
            .lt('start_at', soonIso)
            .gt('end_at', nowIso),
        ]);
        avail[loc.id] = Math.max(0, (total ?? 0) - (busy ?? 0));
      }

      // Active restrictions on my vehicles
      const plates = (vehs ?? []).map((v) => v.plate_normalized);
      let restricted: typeof restrictions = [];
      if (plates.length) {
        const { data: rs } = await supabase
          .from('vehicle_restrictions')
          .select('plate_normalized, expires_at, reason')
          .in('plate_normalized', plates)
          .eq('status', 'active')
          .gt('expires_at', nowIso);
        restricted = rs ?? [];
      }

      if (!mounted) return;
      setProfile(prof as Profile | null);
      setLocations((locs ?? []) as ParkingLocation[]);
      setAvailability(avail);
      setVehicles((vehs ?? []) as RegisteredVehicle[]);
      setBookings(
        (bks ?? []).map((b: Record<string, unknown>) => ({
          ...b,
          slot_code: (b.parking_slots as { slot_code: string })?.slot_code,
          location_name: (b.parking_locations as { name: string })?.name,
          plate_raw: (b.registered_vehicles as { plate_raw: string })?.plate_raw,
        })) as Booking[]
      );
      setRestrictions(restricted);
      setLoading(false);
    }

    load();
    return () => {
      mounted = false;
    };
  }, [supabase]);

  // Countdown to the next booking end (expiry)
  const activeBooking = bookings.find(
    (b) => new Date(b.start_at) <= new Date() && new Date(b.end_at) > new Date()
  );
  const upcoming = bookings.find((b) => new Date(b.start_at) > new Date());

  useEffect(() => {
    if (!activeBooking) {
      setCountdown(null);
      return;
    }
    const tick = () => setCountdown(secondsUntil(activeBooking.end_at));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [activeBooking]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div>
      {/* Welcome */}
      <div className="mb-6 rounded-xl bg-gradient-to-r from-navy-800 to-navy-600 px-6 py-6 shadow-card">
        <h1 className="text-2xl font-bold text-white">
          Welcome back, {profile?.full_name?.split(' ')[0] ?? 'there'}
        </h1>
        <p className="mt-1 text-navy-100">
          {profile?.person_type === 'staff' ? 'Staff' : 'Student'} portal · GSFC SmartPark ·
          Intelligent Parking. Smarter Campus.
        </p>
      </div>

      {restrictions.length > 0 && (
        <div className="mb-6">
          <Alert tone="error" title="Vehicle restriction active">
            {restrictions.map((r) => (
              <p key={r.plate_normalized}>
                <strong>{r.plate_normalized}</strong> is restricted until{' '}
                {formatDateTime(r.expires_at)} — {r.reason}
              </p>
            ))}
          </Alert>
        </div>
      )}

      {/* Quick stats */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex items-center gap-4 p-5">
          <div className="rounded-lg bg-navy-50 p-3 text-navy-700">
            <Car className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="text-sm text-slate-500">Registered vehicles</p>
            <p className="text-xl font-bold text-navy-900">{vehicles.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <div className="rounded-lg bg-green-50 p-3 text-green-700">
            <TicketCheck className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="text-sm text-slate-500">Active bookings</p>
            <p className="text-xl font-bold text-navy-900">{bookings.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <div className="rounded-lg bg-amber-50 p-3 text-amber-700">
            <Clock className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="text-sm text-slate-500">Expiry countdown</p>
            <p className="text-xl font-bold text-navy-900">
              {activeBooking && countdown !== null ? formatCountdown(countdown) : '—'}
            </p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-5">
          <div
            className={`rounded-lg p-3 ${restrictions.length ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}
          >
            <ShieldAlert className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="text-sm text-slate-500">Restriction status</p>
            <p className="text-xl font-bold text-navy-900">
              {restrictions.length ? 'Restricted' : 'Clear'}
            </p>
          </div>
        </div>
      </div>

      {/* Current / upcoming booking */}
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-semibold text-navy-900">Current booking</h2>
          {activeBooking ? (
            <div className="mt-3 space-y-1.5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm">
              <p className="font-semibold text-green-900">
                {activeBooking.booking_code} · {activeBooking.slot_code}
              </p>
              <p className="text-green-800">
                {activeBooking.location_name} · {activeBooking.plate_raw}
              </p>
              <p className="text-green-800">
                {formatDateTime(activeBooking.start_at)} → {formatDateTime(activeBooking.end_at)}
              </p>
              <p className="text-green-900">
                Time remaining:{' '}
                <strong>{countdown !== null ? formatCountdown(countdown) : '—'}</strong>
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              No active booking right now.{' '}
              <Link href="/dashboard/book" className="font-semibold text-navy-700 hover:underline">
                Book a parking slot →
              </Link>
            </p>
          )}
        </div>
        <div className="card p-5">
          <h2 className="font-semibold text-navy-900">Upcoming booking</h2>
          {upcoming ? (
            <div className="mt-3 space-y-1.5 rounded-lg border border-navy-200 bg-navy-50 p-4 text-sm">
              <p className="font-semibold text-navy-900">
                {upcoming.booking_code} · {upcoming.slot_code}
              </p>
              <p className="text-navy-800">
                {upcoming.location_name} · {upcoming.plate_raw}
              </p>
              <p className="text-navy-800">
                {formatDateTime(upcoming.start_at)} → {formatDateTime(upcoming.end_at)}
              </p>
              <StatusChip status="confirmed" label="Confirmed" />
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No upcoming bookings scheduled.</p>
          )}
        </div>
      </div>

      {/* Locations */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-navy-900">Parking locations</h2>
        <Link href="/dashboard/book" className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden /> New booking
        </Link>
      </div>
      {locations.length === 0 ? (
        <EmptyState title="No parking locations yet" description="An administrator must set up parking locations first." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => (
            <div key={loc.id} className="card p-5 transition hover:shadow-pop">
              <div className="flex items-start justify-between">
                <h3 className="font-semibold text-navy-900">{loc.name}</h3>
                <span className="chip border border-green-200 bg-green-50 text-green-700">
                  {availability[loc.id] ?? 0} free
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm text-slate-500">
                {loc.description ?? 'Campus parking location'}
              </p>
              <Link
                href={`/dashboard/book?location=${loc.id}`}
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline"
              >
                <TicketCheck className="h-4 w-4" aria-hidden /> Book here
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* Support */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="card flex items-start gap-4 p-5">
          <div className="rounded-lg bg-purple-50 p-3 text-purple-700">
            <MessageSquareWarning className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <h3 className="font-semibold text-navy-900">Need help with something?</h3>
            <p className="mt-1 text-sm text-slate-500">
              Report blocked slots, incorrect parking or account issues to the administration.
            </p>
            <Link href="/dashboard/complaints" className="mt-2 inline-block text-sm font-semibold text-navy-700 hover:underline">
              Submit a complaint →
            </Link>
          </div>
        </div>
        <div className="card flex items-start gap-4 p-5" id="helpline">
          <div className="rounded-lg bg-slate-100 p-3 text-slate-700">
            <Phone className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <h3 className="font-semibold text-navy-900">University helpline</h3>
            <p className="mt-1 text-sm text-slate-500">
              University Helpline — contact number to be provided by GSFC University
              administration. Please approach the campus help desk for assistance.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
