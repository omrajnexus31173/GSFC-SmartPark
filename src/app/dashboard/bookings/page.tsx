'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Modal, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { CalendarCheck, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { categoryLabel, formatDateTime } from '@/lib/utils';
import type { Booking } from '@/lib/types';

export default function BookingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const params = useSearchParams();
  const confirmedCode = params.get('confirmed');

  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [detail, setDetail] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data, error: err } = await supabase
      .from('bookings')
      .select(
        '*, parking_slots!inner(slot_code, category, allocation), parking_locations!inner(name), registered_vehicles!inner(plate_raw, category, make_model)'
      )
      .order('start_at', { ascending: false });
    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }
    setBookings(
      (data ?? []).map((b: Record<string, unknown>) => {
        const slot = b.parking_slots as { slot_code: string; category: string; allocation: string };
        const loc = b.parking_locations as { name: string };
        const veh = b.registered_vehicles as { plate_raw: string; category: string; make_model: string | null };
        return {
          ...(b as object),
          slot_code: slot?.slot_code,
          location_name: loc?.name,
          plate_raw: veh?.plate_raw,
          vehicle_category: veh?.category,
        };
      }) as Booking[]
    );
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  async function doCancel() {
    if (!cancelTarget) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc('cancel_booking', {
      p_booking_id: cancelTarget.id,
      p_reason: cancelReason || null,
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setCancelTarget(null);
    setCancelReason('');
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
        title="My Bookings"
        subtitle="View confirmations, upcoming reservations and booking history."
        actions={
          <Link href="/dashboard/book" className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> New booking
          </Link>
        }
      />

      {confirmedCode && (
        <div className="mb-6">
          <Alert tone="success" title="Booking confirmed">
            Booking <strong>{confirmedCode}</strong> was created successfully. Your digital
            confirmation is listed below.
          </Alert>
        </div>
      )}
      {error && (
        <div className="mb-6">
          <Alert tone="error" title="Action failed">{error}</Alert>
        </div>
      )}

      {bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="When you book a parking slot, your confirmations will appear here."
          action={
            <Link href="/dashboard/book" className="btn-primary">
              Book parking
            </Link>
          }
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Booking</th>
              <th className="table-th">Location / Slot</th>
              <th className="table-th">Vehicle</th>
              <th className="table-th">Schedule</th>
              <th className="table-th">Status</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bookings.map((b) => {
              const canCancel = b.status === 'confirmed' && new Date(b.start_at) > new Date();
              return (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="table-td font-medium text-navy-900">{b.booking_code}</td>
                  <td className="table-td">
                    {b.location_name}
                    <div className="text-xs text-slate-400">Slot {b.slot_code}</div>
                  </td>
                  <td className="table-td">
                    {b.plate_raw}
                    <div className="text-xs text-slate-400">
                      {b.vehicle_category ? categoryLabel(b.vehicle_category) : ''}
                    </div>
                  </td>
                  <td className="table-td">
                    <div>{formatDateTime(b.start_at)}</div>
                    <div className="text-xs text-slate-400">to {formatDateTime(b.end_at)}</div>
                  </td>
                  <td className="table-td">
                    <StatusChip status={b.status} />
                  </td>
                  <td className="table-td text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDetail(b)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                        Confirmation
                      </button>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(b)}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableShell>
      )}

      {/* Digital booking confirmation */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title="Digital Booking Confirmation"
      >
        {detail && (
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-navy-700 bg-white p-5">
              <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-3">
                <div>
                  <p className="text-lg font-bold text-navy-900">GSFC SmartPark</p>
                  <p className="text-xs text-navy-500">Intelligent Parking. Smarter Campus.</p>
                </div>
                <CalendarCheck className="h-8 w-8 text-navy-700" aria-hidden />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-400">Booking ID</dt>
                  <dd className="font-semibold text-navy-900">{detail.booking_code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Status</dt>
                  <dd>
                    <StatusChip status={detail.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Parking location</dt>
                  <dd className="font-medium text-slate-800">{detail.location_name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Slot ID</dt>
                  <dd className="font-medium text-slate-800">{detail.slot_code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Vehicle number</dt>
                  <dd className="font-medium text-slate-800">{detail.plate_raw}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Vehicle category</dt>
                  <dd className="font-medium text-slate-800">
                    {detail.vehicle_category ? categoryLabel(detail.vehicle_category) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Date & start</dt>
                  <dd className="font-medium text-slate-800">{formatDateTime(detail.start_at)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">End time</dt>
                  <dd className="font-medium text-slate-800">{formatDateTime(detail.end_at)}</dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-dashed border-slate-200 pt-3 text-center text-xs text-slate-400">
                GSFC University · Present this confirmation at the entry gate if requested.
              </p>
            </div>
            <button type="button" onClick={() => setDetail(null)} className="btn-secondary w-full">
              Close
            </button>
          </div>
        )}
      </Modal>

      {/* Cancellation */}
      <Modal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title="Cancel booking"
      >
        {cancelTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Cancel booking <strong>{cancelTarget.booking_code}</strong> ({cancelTarget.slot_code}{' '}
              · {formatDateTime(cancelTarget.start_at)})? The slot becomes available for others
              immediately. Cancellation is disabled once a booking has started.
            </p>
            <div>
              <label htmlFor="reason" className="label">
                Reason (optional)
              </label>
              <input
                id="reason"
                className="input"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. schedule changed"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="btn-secondary flex-1">
                Keep booking
              </button>
              <button type="button" onClick={doCancel} disabled={busy} className="btn-danger flex-1">
                {busy ? 'Cancelling…' : 'Cancel booking'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
