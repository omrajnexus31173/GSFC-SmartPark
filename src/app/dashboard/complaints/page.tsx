'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, EmptyState, Field, Modal, PageHeader, Spinner, StatusChip, TableShell } from '@/components/ui';
import { MessageSquareWarning, Plus } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { COMPLAINT_CATEGORIES } from '@/lib/constants';
import type { Complaint } from '@/lib/types';

export default function ComplaintsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>(COMPLAINT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [bookingCode, setBookingCode] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase
      .from('complaints')
      .select('*')
      .order('created_at', { ascending: false });
    setComplaints((data ?? []) as Complaint[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    let bookingId: string | null = null;
    if (bookingCode.trim()) {
      const { data: bk } = await supabase
        .from('bookings')
        .select('id')
        .eq('booking_code', bookingCode.trim().toUpperCase())
        .maybeSingle();
      if (!bk) {
        setError('No booking found with that booking ID.');
        setBusy(false);
        return;
      }
      bookingId = bk.id;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data: created, error: err } = await supabase
      .from('complaints')
      .insert({
        user_id: user!.id,
        category,
        description,
        booking_id: bookingId,
      })
      .select('id')
      .single();

    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }

    // Optional attachment → Supabase Storage (bucket: complaint-attachments)
    if (attachment && created) {
      const path = `${user!.id}/${created.id}/${attachment.name}`;
      const { error: upErr } = await supabase.storage
        .from('complaint-attachments')
        .upload(path, attachment);
      if (!upErr) {
        await supabase.from('complaint_attachments').insert({
          complaint_id: created.id,
          file_path: path,
        });
      }
    }

    // Notify admins
    const { data: admins } = await supabase
      .from('user_roles')
      .select('user_id')
      .in('role', ['admin', 'super_admin']);
    if (admins?.length) {
      await supabase.from('notifications').insert(
        admins.map((a) => ({
          user_id: a.user_id,
          title: 'New complaint submitted',
          body: `Complaint: ${category}`,
          type: 'complaint',
          link: '/admin/complaints',
        }))
      );
    }

    setBusy(false);
    setOpen(false);
    setDescription('');
    setBookingCode('');
    setAttachment(null);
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
        title="Complaints"
        subtitle="Report parking issues — the administration reviews and responds to each complaint."
        actions={
          <button type="button" onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> Submit complaint
          </button>
        }
      />

      {complaints.length === 0 ? (
        <EmptyState
          title="No complaints submitted"
          description="If a slot is blocked, someone parks incorrectly, or you face any parking issue, submit a complaint here."
          action={
            <button type="button" onClick={() => setOpen(true)} className="btn-primary">
              Submit complaint
            </button>
          }
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th">Category</th>
              <th className="table-th">Description</th>
              <th className="table-th">Submitted</th>
              <th className="table-th">Status</th>
              <th className="table-th">Admin response</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {complaints.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="table-td font-medium text-navy-900">{c.category}</td>
                <td className="table-td max-w-xs">
                  <p className="line-clamp-2">{c.description}</p>
                </td>
                <td className="table-td">{formatDateTime(c.created_at)}</td>
                <td className="table-td">
                  <StatusChip status={c.status} />
                </td>
                <td className="table-td max-w-xs text-xs text-slate-500">
                  {c.admin_response ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Submit a complaint">
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert tone="error" title="Could not submit">{error}</Alert>}
          <Field label="Complaint category" htmlFor="category">
            <select
              id="category"
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {COMPLAINT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Related booking ID (optional)" htmlFor="bookingCode">
            <input
              id="bookingCode"
              className="input uppercase"
              placeholder="e.g. BK-261216-A1B2C3"
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
            />
          </Field>
          <Field label="Description" htmlFor="description">
            <textarea
              id="description"
              required
              rows={4}
              className="input"
              placeholder="Describe the issue…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label="Attachment (optional)" htmlFor="attachment">
            <input
              id="attachment"
              type="file"
              accept="image/*,.pdf"
              className="input"
              onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}
            />
          </Field>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Submitting…' : 'Submit complaint'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
