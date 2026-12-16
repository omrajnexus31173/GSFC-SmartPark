'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PageHeader, Spinner, StatCard } from '@/components/ui';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Car,
  CheckCircle2,
  LayoutGrid,
  PieChart as PieIcon,
  Users,
  XCircle,
} from 'lucide-react';
import { categoryLabel } from '@/lib/utils';
import type { ParkingLocation } from '@/lib/types';

const PIE_COLORS = ['#1f4a86', '#2f80ed', '#7fa2d1', '#16a34a', '#f59e0b'];

export default function AdminOverviewPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalSlots: 0,
    activeSlots: 0,
    disabledSlots: 0,
    bookedNow: 0,
    availableNow: 0,
    studentSlots: 0,
    staffSlots: 0,
    twoWheeler: 0,
    smallCar: 0,
    largeCar: 0,
    totalBookings: 0,
    activeBookings: 0,
    totalUsers: 0,
    students: 0,
    staff: 0,
  });
  const [locations, setLocations] = useState<
    (ParkingLocation & { total: number; occupied: number })[]
  >([]);
  const [categoryData, setCategoryData] = useState<{ name: string; value: number }[]>([]);
  const [hourly, setHourly] = useState<{ name: string; bookings: number }[]>([]);

  useEffect(() => {
    async function load() {
      const nowIso = new Date().toISOString();

      const [{ data: slots }, { data: locs }, { data: users }, { count: bookingCount }] =
        await Promise.all([
          supabase.from('parking_slots').select('location_id, category, allocation, status'),
          supabase.from('parking_locations').select('*').order('sort_order'),
          supabase.from('user_roles').select('role'),
          supabase.from('bookings').select('id', { count: 'exact', head: true }),
        ]);

      const slotRows = slots ?? [];
      const activeSlots = slotRows.filter((s) => s.status === 'active');

      const { count: bookedNow } = await supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'confirmed')
        .lt('start_at', nowIso)
        .gt('end_at', nowIso);

      const { count: activeBookings } = await supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'confirmed')
        .gt('end_at', nowIso);

      setStats({
        totalSlots: slotRows.length,
        activeSlots: activeSlots.length,
        disabledSlots: slotRows.length - activeSlots.length,
        bookedNow: bookedNow ?? 0,
        availableNow: Math.max(0, activeSlots.length - (bookedNow ?? 0)),
        studentSlots: activeSlots.filter((s) => s.allocation === 'student').length,
        staffSlots: activeSlots.filter((s) => s.allocation === 'staff').length,
        twoWheeler: activeSlots.filter((s) => s.category === 'two_wheeler').length,
        smallCar: activeSlots.filter((s) => s.category === 'small_car').length,
        largeCar: activeSlots.filter((s) => s.category === 'large_car').length,
        totalBookings: bookingCount ?? 0,
        activeBookings: activeBookings ?? 0,
        totalUsers: users?.length ?? 0,
        students: (users ?? []).filter((u) => u.role === 'student').length,
        staff: (users ?? []).filter((u) => u.role === 'staff').length,
      });

      // Per-location occupancy right now
      const locData = await Promise.all(
        (locs ?? []).map(async (loc) => {
          const total = activeSlots.filter((s) => s.location_id === loc.id).length;
          const { count: occupied } = await supabase
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('location_id', loc.id)
            .eq('status', 'confirmed')
            .lt('start_at', nowIso)
            .gt('end_at', nowIso);
          return { ...(loc as ParkingLocation), total, occupied: occupied ?? 0 };
        })
      );
      setLocations(locData);

      setCategoryData([
        { name: 'Two-Wheeler', value: activeSlots.filter((s) => s.category === 'two_wheeler').length },
        { name: 'Small Car', value: activeSlots.filter((s) => s.category === 'small_car').length },
        { name: 'Large Car', value: activeSlots.filter((s) => s.category === 'large_car').length },
      ]);

      // Bookings by hour (last 30 days)
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const { data: recent } = await supabase
        .from('bookings')
        .select('start_at')
        .gte('start_at', since);
      const hours = Array.from({ length: 12 }, (_, i) => ({ name: `${8 + i}:00`, bookings: 0 }));
      for (const b of recent ?? []) {
        const h = Number(
          new Date(b.start_at).toLocaleString('en-US', {
            timeZone: 'Asia/Kolkata',
            hour: 'numeric',
            hour12: false,
          })
        );
        const idx = h - 8;
        if (idx >= 0 && idx < 12) hours[idx].bookings++;
      }
      setHourly(hours);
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

  return (
    <div>
      <PageHeader
        title="Admin Overview"
        subtitle="GSFC SmartPark · Intelligent Parking. Smarter Campus. — live capacity and utilization across all five locations."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total parking capacity" value={stats.totalSlots} hint="All slot records (authoritative)" icon={<LayoutGrid className="h-5 w-5" />} tone="navy" />
        <StatCard label="Available now" value={stats.availableNow} hint="Active slots not currently booked" icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
        <StatCard label="Occupied now" value={stats.bookedNow} hint="Confirmed bookings active right now" icon={<Car className="h-5 w-5" />} tone="red" />
        <StatCard label="Disabled slots" value={stats.disabledSlots} hint="Temporarily unavailable" icon={<XCircle className="h-5 w-5" />} tone="slate" />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Student slots" value={stats.studentSlots} icon={<Users className="h-5 w-5" />} tone="navy" />
        <StatCard label="Staff slots" value={stats.staffSlots} icon={<Users className="h-5 w-5" />} tone="navy" />
        <StatCard label="Registered users" value={stats.totalUsers} hint={`${stats.students} students · ${stats.staff} staff`} icon={<Users className="h-5 w-5" />} tone="slate" />
        <StatCard label="Total bookings" value={stats.totalBookings} hint={`${stats.activeBookings} upcoming/active`} icon={<PieIcon className="h-5 w-5" />} tone="slate" />
      </div>

      {/* Charts */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-navy-900">Slots by vehicle category</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                  {categoryData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 font-semibold text-navy-900">Booking demand by hour (last 30 days)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="bookings" fill="#1f4a86" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Location analytics */}
      <div className="card p-5">
        <h2 className="mb-4 font-semibold text-navy-900">Location analytics</h2>
        <div className="space-y-4">
          {locations.map((loc) => {
            const pct = loc.total ? Math.round((loc.occupied / loc.total) * 100) : 0;
            return (
              <div key={loc.id}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">{loc.name}</span>
                  <span className="text-slate-500">
                    {loc.occupied}/{loc.total} occupied · {pct}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${pct > 85 ? 'bg-red-500' : pct > 50 ? 'bg-amber-500' : 'bg-green-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Category quick stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Two-Wheeler slots', value: stats.twoWheeler, cat: 'two_wheeler' },
          { label: 'Small Car slots', value: stats.smallCar, cat: 'small_car' },
          { label: 'Large Car slots', value: stats.largeCar, cat: 'large_car' },
        ].map((c) => (
          <div key={c.cat} className="card flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-slate-500">{c.label}</p>
              <p className="text-xl font-bold text-navy-900">{c.value}</p>
            </div>
            <span className="chip border border-navy-200 bg-navy-50 text-navy-700">
              {categoryLabel(c.cat)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
