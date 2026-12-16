'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Alert,
  EmptyState,
  Field,
  PageHeader,
  SimulatedBadge,
  Spinner,
  TableShell,
} from '@/components/ui';
import { CheckCircle2, MessageSquare, PlayCircle, XCircle } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { SmsMessage } from '@/lib/types';

interface SmsRow extends SmsMessage {
  pending1?: boolean;
  pending2?: boolean;
  responded1?: 'YES' | 'NO' | null;
  responded2?: 'YES' | 'NO' | null;
}

interface BookingTestRow {
  id: string;
  booking_code: string;
  end_at: string;
  plate_raw: string;
  pending1: boolean;
  pending2: boolean;
  responded1: 'YES' | 'NO' | null;
  responded2: 'YES' | 'NO' | null;
}

export default function AdminSmsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [bookingStates, setBookingStates] = useState<BookingTestRow[]>([]);
  const [filter, setFilter] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reminders, setReminders] = useState({ reminder_1_minutes_before: 30, reminder_2_minutes_before: 15, enforce_minutes_after: 2, restriction_days: 7 });

  const load = useCallback(async () => {
    const [{ data: msgs }, { data: policy }] = await Promise.all([
      supabase
        .from('sms_messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('parking_policies').select('value').eq('key', 'sms_enforcement').maybeSingle(),
    ]);
    setMessages((msgs ?? []) as SmsMessage[]);
    if (policy?.value) {
      setReminders({
        reminder_1_minutes_before: Number(policy.value.reminder_1_minutes_before ?? 30),
        reminder_2_minutes_before: Number(policy.value.reminder_2_minutes_before ?? 15),
        enforce_minutes_after: Number(policy.value.enforce_minutes_after ?? 2),
        restriction_days: Number(policy.value.restriction_days ?? 7),
      });
    }

    // Build per-booking response state for test controls
    const { data: responses } = await supabase
      .from('sms_responses')
      .select('booking_id, response, sms_messages!inner(kind)');
    const byBooking = new Map<string, { r1?: string; r2?: string }>();
    for (const r of responses ?? []) {
      const kind = (r.sms_messages as unknown as { kind: string })?.kind;
      const cur = byBooking.get(r.booking_id) ?? {};
      if (kind === 'expiry_reminder_1') cur.r1 = r.response;
      if (kind === 'expiry_reminder_2') cur.r2 = r.response;
      byBooking.set(r.booking_id, cur);
    }

    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, booking_code, end_at, registered_vehicles(plate_raw)')
      .order('end_at', { ascending: false })
      .limit(50);

    const kindsByBooking = new Map<string, Set<string>>();
    for (const m of msgs ?? []) {
      if (!m.booking_id) continue;
      const set = kindsByBooking.get(m.booking_id) ?? new Set();
      set.add(m.kind);
      kindsByBooking.set(m.booking_id, set);
    }

    setBookingStates(
      (bookings ?? []).map((b: Record<string, unknown>) => {
        const kinds = kindsByBooking.get(b.id as string) ?? new Set<string>();
        const resp = byBooking.get(b.id as string) ?? {};
        return {
          id: b.id as string,
          booking_code: b.booking_code as string,
          end_at: b.end_at as string,
          plate_raw: (b.registered_vehicles as { plate_raw: string })?.plate_raw,
          pending1: !kinds.has('expiry_reminder_1') && !kinds.has('enforcement'),
          pending2: !kinds.has('expiry_reminder_2') && !kinds.has('enforcement'),
          responded1: (resp.r1 as 'YES' | 'NO' | undefined) ?? null,
          responded2: (resp.r2 as 'YES' | 'NO' | undefined) ?? null,
        };
      })
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function runScheduler() {
    setRunning(true);
    setResult(null);
    setError(null);
    const { data, error: err } = await supabase.rpc('run_sms_scheduler');
    setRunning(false);
    if (err) {
      setError(err.message);
      return;
    }
    setResult(JSON.stringify(data));
    load();
  }

  async function respond(bookingId: string, reminder: number, response: 'YES' | 'NO') {
    setError(null);
    const { error: err } = await supabase.rpc('simulate_sms_response', {
      p_booking_id: bookingId,
      p_reminder_number: reminder,
      p_response: response,
    });
    if (err) {
      setError(err.message);
      return;
    }
    load();
  }

  const filtered = messages.filter(
    (m) =>
      !filter ||
      m.kind === filter ||
      (m.booking_code ?? '').toLowerCase().includes(filter.toLowerCase()) ||
      m.body.toLowerCase().includes(filter.toLowerCase())
  );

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
        title="SMS Centre — Simulation"
        subtitle="All SMS messages in this prototype are SIMULATED and clearly labelled. No real SMS is ever delivered."
        actions={
          <button type="button" onClick={runScheduler} disabled={running} className="btn-primary">
            <PlayCircle className="h-4 w-4" aria-hidden />
            {running ? 'Running…' : 'Run scheduler now'}
          </button>
        }
      />

      <div className="mb-6">
        <Alert tone="warning" title="Simulated SMS gateway">
          Messages marked <SimulatedBadge /> are generated in the database for testing. The
          scheduling runs server-side via Vercel Cron (every minute) and does not depend on any
          browser being open. A real SMS gateway can be integrated later without changing this
          workflow.
        </Alert>
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="error" title="Action failed">{error}</Alert>
        </div>
      )}
      {result && (
        <div className="mb-4">
          <Alert tone="success" title="Scheduler executed">{result}</Alert>
        </div>
      )}

      {/* Schedule config */}
      <div className="card mb-6 grid gap-4 p-5 sm:grid-cols-4">
        <div>
          <p className="text-sm text-slate-500">Reminder #1</p>
          <p className="text-lg font-bold text-navy-900">
            T−{reminders.reminder_1_minutes_before} min
          </p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Reminder #2</p>
          <p className="text-lg font-bold text-navy-900">
            T−{reminders.reminder_2_minutes_before} min
          </p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Enforcement decision</p>
          <p className="text-lg font-bold text-navy-900">
            T+{reminders.enforce_minutes_after} min
          </p>
        </div>
        <div>
          <p className="text-sm text-slate-500">Restriction duration</p>
          <p className="text-lg font-bold text-navy-900">{reminders.restriction_days} days</p>
        </div>
      </div>

      {/* Test controls */}
      <div className="card mb-8 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          <MessageSquare className="h-5 w-5 text-navy-600" aria-hidden /> Response scenario testing
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Test YES, NO and no-response scenarios. The scheduler enforces: YES to both reminders
          → clear; NO or any missing response → 7-day restriction.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead>
              <tr>
                <th className="table-th">Booking</th>
                <th className="table-th">Plate</th>
                <th className="table-th">Ends</th>
                <th className="table-th">Reminder 1</th>
                <th className="table-th">Reminder 2</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookingStates.slice(0, 15).map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="table-td font-medium text-navy-900">{b.booking_code}</td>
                  <td className="table-td">{b.plate_raw}</td>
                  <td className="table-td text-xs">{formatDateTime(b.end_at!)}</td>
                  {([1, 2] as const).map((n) => {
                    const responded = n === 1 ? b.responded1 : b.responded2;
                    const pending = n === 1 ? b.pending1 : b.pending2;
                    return (
                      <td key={n} className="table-td">
                        {responded ? (
                          <span
                            className={`chip ${responded === 'YES' ? 'border border-green-200 bg-green-50 text-green-700' : 'border border-red-200 bg-red-50 text-red-700'}`}
                          >
                            {responded}
                          </span>
                        ) : (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => respond(b.id, n, 'YES')}
                              className="rounded border border-green-200 px-2 py-1 text-xs font-semibold text-green-700 hover:bg-green-50"
                            >
                              <CheckCircle2 className="mr-0.5 inline h-3 w-3" aria-hidden />
                              YES
                            </button>
                            <button
                              type="button"
                              onClick={() => respond(b.id, n, 'NO')}
                              className="rounded border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <XCircle className="mr-0.5 inline h-3 w-3" aria-hidden />
                              NO
                            </button>
                            <span className="self-center text-[10px] text-slate-400">
                              {pending ? 'or leave unanswered' : ''}
                            </span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Message log */}
      <div className="mb-4 max-w-xs">
        <Field label="Filter messages">
          <input
            className="input"
            placeholder="kind, booking code or body text…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </Field>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No simulated SMS messages yet"
          description="Run the scheduler near a booking's expiry time to generate reminder messages."
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Sent</th>
              <th className="table-th">Type</th>
              <th className="table-th">Direction</th>
              <th className="table-th">Booking</th>
              <th className="table-th">Message body</th>
              <th className="table-th">Label</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50">
                <td className="table-td text-xs">{formatDateTime(m.sent_at)}</td>
                <td className="table-td">
                  <span className="chip border border-navy-200 bg-navy-50 text-navy-700">
                    {m.kind.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="table-td capitalize text-xs">{m.direction}</td>
                <td className="table-td text-xs">{m.booking_code ?? '—'}</td>
                <td className="table-td max-w-md text-xs">{m.body}</td>
                <td className="table-td">
                  <SimulatedBadge />
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
