'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, PageHeader, SimulatedBadge, Spinner } from '@/components/ui';
import { Bell, CheckCheck, MessageSquare } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';
import type { Notification, SmsMessage } from '@/lib/types';

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Notification[]>([]);
  const [smsItems, setSmsItems] = useState<SmsMessage[]>([]);
  const [responses, setResponses] = useState<Record<string, { r1?: string; r2?: string }>>({});
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [
      { data: notifs },
      { data: msgs },
      { data: respRows },
    ] = await Promise.all([
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('sms_messages').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('sms_responses').select('booking_id, response, sms_messages!inner(kind)'),
    ]);
    setItems((notifs ?? []) as Notification[]);
    setSmsItems((msgs ?? []) as SmsMessage[]);
    const byBooking: Record<string, { r1?: string; r2?: string }> = {};
    for (const r of respRows ?? []) {
      const kind = (r.sms_messages as unknown as { kind: string })?.kind;
      const cur = byBooking[r.booking_id] ?? {};
      if (kind === 'expiry_reminder_1') cur.r1 = r.response;
      if (kind === 'expiry_reminder_2') cur.r2 = r.response;
      byBooking[r.booking_id] = cur;
    }
    setResponses(byBooking);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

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

  async function markAllRead() {
    await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    load();
  }

  async function toggleRead(n: Notification) {
    await supabase.from('notifications').update({ is_read: !n.is_read }).eq('id', n.id);
    load();
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const unread = items.filter((n) => !n.is_read).length;

  return (
    <div>
      <PageHeader
        title="Notifications & SMS"
        subtitle={`${unread} unread · Website notifications and simulated SMS expiry reminders appear here.`}
        actions={
          unread > 0 ? (
            <button type="button" onClick={markAllRead} className="btn-secondary">
              <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {/* Simulated SMS inbox */}
      <div className="card mb-8 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          <MessageSquare className="h-5 w-5 text-navy-600" aria-hidden /> Simulated SMS inbox
        </h2>
        <div className="mt-1">
          <SimulatedBadge />
        </div>
        <p className="mt-2 text-sm text-slate-500">
          These are SIMULATED messages — no real SMS is delivered in this prototype. Respond YES
          or NO to expiry-vacate reminders; responding to both reminders prevents the 7-day
          vehicle restriction.
        </p>
        {smsItems.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No simulated SMS messages yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {smsItems.map((m) => {
              const kindNum = m.kind === 'expiry_reminder_1' ? 1 : m.kind === 'expiry_reminder_2' ? 2 : 0;
              const answered =
                m.booking_id && kindNum
                  ? kindNum === 1
                    ? responses[m.booking_id]?.r1
                    : responses[m.booking_id]?.r2
                  : undefined;
              return (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-navy-900">
                        {m.kind.replace(/_/g, ' ')}
                        {m.direction === 'inbound' ? ' (your reply)' : ''}
                      </p>
                      <p className="mt-1 text-slate-600">{m.body}</p>
                      <p className="mt-1 text-xs text-slate-400">{formatDateTime(m.sent_at)}</p>
                    </div>
                    <SimulatedBadge />
                  </div>
                  {kindNum > 0 && m.direction === 'outbound' && (
                    <div className="mt-3">
                      {answered ? (
                        <span
                          className={cn(
                            'chip',
                            answered === 'YES'
                              ? 'border border-green-200 bg-green-50 text-green-700'
                              : 'border border-red-200 bg-red-50 text-red-700'
                          )}
                        >
                          You replied {answered}
                        </span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => respond(m.booking_id!, kindNum, 'YES')}
                            className="rounded-lg border border-green-300 bg-green-50 px-4 py-1.5 text-xs font-semibold text-green-800 hover:bg-green-100"
                          >
                            YES, I will vacate
                          </button>
                          <button
                            type="button"
                            onClick={() => respond(m.booking_id!, kindNum, 'NO')}
                            className="rounded-lg border border-red-300 bg-red-50 px-4 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                          >
                            NO
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState title="No notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className={cn(
                'card flex cursor-pointer items-start gap-4 p-4 transition hover:shadow-pop',
                !n.is_read && 'border-l-4 border-l-navy-600 bg-navy-50/40'
              )}
              onClick={() => toggleRead(n)}
            >
              <div
                className={cn(
                  'rounded-lg p-2',
                  n.type === 'restriction'
                    ? 'bg-red-50 text-red-600'
                    : n.type === 'booking'
                      ? 'bg-green-50 text-green-600'
                      : 'bg-navy-50 text-navy-600'
                )}
              >
                <Bell className="h-5 w-5" aria-hidden />
              </div>
              <div className="flex-1">
                <p className={cn('text-sm', n.is_read ? 'text-slate-700' : 'font-semibold text-navy-900')}>
                  {n.title}
                </p>
                <p className="mt-0.5 text-sm text-slate-500">{n.body}</p>
                <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                  <span>{formatDateTime(n.created_at)}</span>
                  {n.link && (
                    <Link href={n.link} className="font-semibold text-navy-600 hover:underline">
                      Open →
                    </Link>
                  )}
                </div>
              </div>
              {!n.is_read && <span className="mt-1 h-2 w-2 rounded-full bg-navy-600" aria-hidden />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
