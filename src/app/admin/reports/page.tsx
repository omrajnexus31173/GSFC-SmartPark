'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner, TableShell } from '@/components/ui';
import {
  bookingsPerDay,
  forecastDemand,
  movingAverage,
  peakHours,
  utilizationRate,
} from '@/lib/insights';
import { exportTablePdf, exportXlsx, type ReportRow } from '@/lib/reports';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrainCircuit, FileDown, FileSpreadsheet, Sparkles, TrendingUp } from 'lucide-react';
import { categoryLabel, todayISODate } from '@/lib/utils';

export default function AdminReportsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  const [locationId, setLocationId] = useState('');
  const [category, setCategory] = useState('');
  const [allocation, setAllocation] = useState('');
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date(Date.now() - 30 * 86400000);
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  });
  const [dateTo, setDateTo] = useState(todayISODate());
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [activeSlots, setActiveSlots] = useState(0);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: locs } = await supabase.from('parking_locations').select('id, name').order('sort_order');
    setLocations(locs ?? []);

    let q = supabase
      .from('bookings')
      .select(
        'booking_code, start_at, end_at, status, parking_slots!inner(slot_code, category, allocation), parking_locations!inner(name), registered_vehicles!inner(plate_raw, category), profiles!inner(full_name, person_type)'
      )
      .gte('start_at', new Date(`${dateFrom}T00:00:00+05:30`).toISOString())
      .lte('start_at', new Date(`${dateTo}T23:59:59+05:30`).toISOString())
      .order('start_at', { ascending: true })
      .limit(2000);

    if (locationId) q = q.eq('location_id', locationId);
    const { data } = await q;

    let list: ReportRow[] = (data ?? []).map((b: Record<string, unknown>) => {
      const slot = b.parking_slots as { slot_code: string; category: string; allocation: string };
      const loc = b.parking_locations as { name: string };
      const veh = b.registered_vehicles as { plate_raw: string; category: string };
      const prof = b.profiles as { full_name: string; person_type: string };
      return {
        booking_code: b.booking_code as string,
        location: loc?.name ?? '',
        slot: slot?.slot_code ?? '',
        vehicle_plate: veh?.plate_raw ?? '',
        vehicle_category: categoryLabel(veh?.category ?? slot?.category ?? ''),
        allocation: slot?.allocation ?? '',
        user: prof?.full_name ?? '',
        user_type: prof?.person_type ?? '',
        start: new Date(b.start_at as string).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        end: new Date(b.end_at as string).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        status: b.status as string,
      };
    });

    if (category) list = list.filter((r) => categoryLabel(category) === r.vehicle_category);
    if (allocation) list = list.filter((r) => r.allocation === allocation);
    setRows(list);

    let slotQ = supabase.from('parking_slots').select('id', { count: 'exact', head: true }).eq('status', 'active');
    if (locationId) slotQ = slotQ.eq('location_id', locationId);
    const { count } = await slotQ;
    setActiveSlots(count ?? 0);
    setLoading(false);
  }, [supabase, locationId, category, allocation, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  // ---- Analytics computed from the filtered dataset ----
  const bookingDates = rows.map((r) => ({
    start_at: new Date(r.start as string).toISOString(),
    end_at: new Date(r.end as string).toISOString(),
  }));
  const daily = bookingsPerDay(bookingDates, 30);
  const ma = movingAverage(daily, 7);
  const forecast = forecastDemand(daily, 7);
  const peaks = peakHours(bookingDates);
  const util = utilizationRate(bookingDates, activeSlots, 7);

  const chartData = daily.map((d, i) => ({
    date: d.date.slice(5),
    bookings: d.count,
    trend: ma[i]?.count ?? 0,
  }));
  const forecastData = forecast.map((f) => ({ date: f.date.slice(5), forecast: f.count }));

  async function generateAiInsight() {
    setAiLoading(true);
    setAiNote(null);
    try {
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          daily,
          peaks,
          utilization: util,
          trend: forecast.trend,
        }),
      });
      const data = await res.json();
      setAiNote(data.insight ?? 'No insight generated.');
    } catch {
      setAiNote(
        'AI narration is unavailable right now — the statistical analytics above remain fully functional.'
      );
    }
    setAiLoading(false);
  }

  const subtitle = `${dateFrom} to ${dateTo}${locationId ? ` · ${locations.find((l) => l.id === locationId)?.name}` : ' · all locations'}`;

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
        title="Reports & Analytics"
        subtitle="Utilization, trends and demand forecasting from real booking records — with branded PDF and Excel export."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                exportTablePdf(
                  'Parking Bookings Report',
                  subtitle,
                  rows,
                  `gsfc-smartpark-bookings-${dateFrom}-${dateTo}.pdf`
                )
              }
            >
              <FileDown className="h-4 w-4" aria-hidden /> Export PDF
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                exportXlsx(
                  'Parking Bookings Report',
                  subtitle,
                  rows,
                  `gsfc-smartpark-bookings-${dateFrom}-${dateTo}.xlsx`
                )
              }
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Export Excel
            </button>
          </>
        }
      />

      {/* Filters */}
      <div className="card mb-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="From">
          <input type="date" className="input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </Field>
        <Field label="To">
          <input type="date" className="input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </Field>
        <Field label="Location">
          <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vehicle category">
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            <option value="two_wheeler">Two-Wheeler</option>
            <option value="small_car">Small Car</option>
            <option value="large_car">Large Car</option>
          </select>
        </Field>
        <Field label="Allocation">
          <select className="input" value={allocation} onChange={(e) => setAllocation(e.target.value)}>
            <option value="">Student + Staff</option>
            <option value="student">Student</option>
            <option value="staff">Staff</option>
          </select>
        </Field>
      </div>

      {/* KPI cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm text-slate-500">Bookings in range</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{rows.length}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-slate-500">Utilization (7-day window)</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">{util}%</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-slate-500">Demand trend</p>
          <p className="mt-1 text-2xl font-bold capitalize text-navy-900">{forecast.trend}</p>
          <p className="text-xs text-slate-400">OLS regression on daily counts</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-slate-500">Peak hours</p>
          <p className="mt-1 text-2xl font-bold text-navy-900">
            {peaks.length
              ? peaks.map((p) => `${p.hour}:00`).join(', ')
              : '—'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-navy-900">
            <TrendingUp className="h-5 w-5 text-navy-600" aria-hidden /> Bookings & 7-day moving
            average
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="bookings" stroke="#1f4a86" fill="#d7e2f2" name="Bookings" />
                <Line type="monotone" dataKey="trend" stroke="#f97316" dot={false} name="7-day avg" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-navy-900">
            <Sparkles className="h-5 w-5 text-navy-600" aria-hidden /> 7-day demand forecast
            (statistical)
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={forecastData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="forecast" fill="#2f80ed" radius={[4, 4, 0, 0]} name="Forecast bookings" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* AI-assisted insight */}
      <div className="card mb-6 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          <BrainCircuit className="h-5 w-5 text-navy-600" aria-hidden /> AI-assisted insight
          narration
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          The metrics above use transparent statistical modelling computed from real booking
          records. When a server-side AI provider is configured (AI_API_KEY), this button
          generates a natural-language summary. The core system works fully without AI.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={generateAiInsight} disabled={aiLoading} className="btn-primary">
            <Sparkles className="h-4 w-4" aria-hidden />
            {aiLoading ? 'Generating…' : 'Generate insight summary'}
          </button>
        </div>
        {aiNote && (
          <div className="mt-3">
            <Alert tone="info" title="Insight summary">{aiNote}</Alert>
          </div>
        )}
      </div>

      {/* Data table */}
      <h2 className="mb-3 font-semibold text-navy-900">
        Booking records ({rows.length}) — {subtitle}
      </h2>
      {rows.length === 0 ? (
        <Alert tone="info" title="No records in range">
          Adjust the filters above to see booking records.
        </Alert>
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Booking</th>
              <th className="table-th">Location</th>
              <th className="table-th">Slot</th>
              <th className="table-th">Vehicle</th>
              <th className="table-th">User</th>
              <th className="table-th">Start</th>
              <th className="table-th">End</th>
              <th className="table-th">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, 200).map((r, i) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">{r.booking_code}</td>
                <td className="table-td">{r.location}</td>
                <td className="table-td">{r.slot}</td>
                <td className="table-td">
                  {r.vehicle_plate}
                  <div className="text-xs text-slate-400">{r.vehicle_category}</div>
                </td>
                <td className="table-td">
                  {r.user}
                  <div className="text-xs capitalize text-slate-400">{r.user_type}</div>
                </td>
                <td className="table-td text-xs">{r.start}</td>
                <td className="table-td text-xs">{r.end}</td>
                <td className="table-td capitalize">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
