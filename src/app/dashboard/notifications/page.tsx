'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { EmptyState, PageHeader, Spinner } from '@/components/ui';
import { Bell, CheckCheck } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';
import type { Notification } from '@/lib/types';

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Notification[]>([]);

  async function load() {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    setItems((data ?? []) as Notification[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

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
        title="Notifications"
        subtitle={`${unread} unread · Booking updates, expiry reminders and restriction notices appear here.`}
        actions={
          unread > 0 ? (
            <button type="button" onClick={markAllRead} className="btn-secondary">
              <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
            </button>
          ) : undefined
        }
      />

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
