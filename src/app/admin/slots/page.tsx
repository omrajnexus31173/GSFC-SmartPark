'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  Alert,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Spinner,
  TableShell,
} from '@/components/ui';
import { ALLOC_PREFIX, SLOT_PREFIX, VEHICLE_CATEGORIES, ALLOCATIONS } from '@/lib/constants';
import { allocationLabel, categoryLabel, cn, formatDateTime } from '@/lib/utils';
import { History, LayoutGrid, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import type { AuditLog, ParkingLocation, ParkingSlot } from '@/lib/types';

const DEFAULT_DIMS: Record<string, { length_cm: number; width_cm: number }> = {
  two_wheeler: { length_cm: 200, width_cm: 100 },
  small_car: { length_cm: 450, width_cm: 220 },
  large_car: { length_cm: 550, width_cm: 250 },
};

export default function AdminSlotsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [history, setHistory] = useState<AuditLog[]>([]);
  const [locationId, setLocationId] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [filterAlloc, setFilterAlloc] = useState('');

  // Create modal
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>('two_wheeler');
  const [allocation, setAllocation] = useState<string>('student');
  const [count, setCount] = useState(5);
  const [lengthCm, setLengthCm] = useState(200);
  const [widthCm, setWidthCm] = useState(100);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Edit modal
  const [editSlot, setEditSlot] = useState<ParkingSlot | null>(null);
  const [editStatus, setEditStatus] = useState('active');
  const [editLength, setEditLength] = useState(200);
  const [editWidth, setEditWidth] = useState(100);

  // Bulk selection
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkInfo, setBulkInfo] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: locs } = await supabase
      .from('parking_locations')
      .select('*')
      .order('sort_order');
    const list = (locs ?? []) as ParkingLocation[];
    setLocations(list);
    if (!locationId && list.length) setLocationId(list[0].id);

    const target = locationId || list[0]?.id;
    if (target) {
      const { data: slotRows } = await supabase
        .from('parking_slots')
        .select('*')
        .eq('location_id', target)
        .order('seq');
      setSlots((slotRows ?? []) as ParkingSlot[]);
    }

    const { data: auditRows } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('entity', 'parking_slots')
      .order('created_at', { ascending: false })
      .limit(25);
    setHistory((auditRows ?? []) as AuditLog[]);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, locationId]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setError(null);
    setCount(5);
    setOpen(true);
  }

  useEffect(() => {
    setLengthCm(DEFAULT_DIMS[category]?.length_cm ?? 450);
    setWidthCm(DEFAULT_DIMS[category]?.width_cm ?? 220);
  }, [category]);

  async function createSlots(e: React.FormEvent) {
    e.preventDefault();
    if (!locationId) return;
    setBusy(true);
    setError(null);

    // Determine starting seq per (location, category, allocation)
    const { data: existing } = await supabase
      .from('parking_slots')
      .select('seq, slot_code')
      .eq('location_id', locationId)
      .eq('category', category)
      .eq('allocation', allocation);

    let nextSeq = Math.max(0, ...(existing ?? []).map((s) => s.seq)) + 1;
    const prefix = `${SLOT_PREFIX[category]}-${ALLOC_PREFIX[allocation]}`;

    // Place new slots WITHOUT overlapping existing ones: start to the right of
    // the rightmost existing slot; wrap to a fresh row below everything when
    // the row would run off the designer canvas.
    const { data: allNow } = await supabase
      .from('parking_slots')
      .select('x, y, w, h')
      .eq('location_id', locationId);
    const rects = (allNow ?? []).map((s) => ({
      x: Number(s.x),
      y: Number(s.y),
      w: Number(s.w),
      h: Number(s.h),
    }));
    const maxRight = rects.length ? Math.max(...rects.map((r) => r.x + r.w)) : 0;
    const maxBottom = rects.length ? Math.max(...rects.map((r) => r.y + r.h)) : 0;
    let startX = maxRight > 0 ? maxRight + 20 : 20;
    const startY = maxBottom > 0 ? maxBottom + 30 : 20;
    if (startX + 10 * 80 > 1400) startX = 20;

    const rows = [];
    for (let i = 0; i < count; i++) {
      let code = `${prefix}-${String(nextSeq).padStart(3, '0')}`;
      // collision-safe: advance while the code exists in this location
      while ((existing ?? []).some((s) => s.slot_code === code)) {
        nextSeq++;
        code = `${prefix}-${String(nextSeq).padStart(3, '0')}`;
      }
      const col = i % 10;
      const row = Math.floor(i / 10);
      rows.push({
        location_id: locationId,
        slot_code: code,
        category,
        allocation,
        length_cm: lengthCm,
        width_cm: widthCm,
        seq: nextSeq,
        row_idx: row,
        col_idx: col,
        x: startX + col * 80,
        y: startY + row * 130,
        w: category === 'two_wheeler' ? 45 : 65,
        h: category === 'two_wheeler' ? 75 : 110,
      });
      nextSeq++;
    }

    const { error: err } = await supabase.from('parking_slots').insert(rows);
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }

    await supabase.rpc('log_audit', {
      p_action: 'slots_created',
      p_entity: 'parking_slots',
      p_entity_id: locationId,
      p_details: { count, category, allocation, codes: rows.map((r) => r.slot_code) },
    });

    setBusy(false);
    setOpen(false);
    load();
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editSlot) return;
    setBusy(true);
    const { error: err } = await supabase
      .from('parking_slots')
      .update({
        status: editStatus,
        length_cm: editLength,
        width_cm: editWidth,
      })
      .eq('id', editSlot.id);
    if (err) setError(err.message);
    await supabase.rpc('log_audit', {
      p_action: 'slot_updated',
      p_entity: 'parking_slots',
      p_entity_id: editSlot.id,
      p_details: { slot_code: editSlot.slot_code, status: editStatus },
    });
    setBusy(false);
    setEditSlot(null);
    load();
  }

  async function removeSlot(slot: ParkingSlot) {
    if (!confirm(`Remove slot ${slot.slot_code}? It must have no active bookings.`)) return;
    const { error: err } = await supabase.from('parking_slots').delete().eq('id', slot.id);
    if (err) {
      alert(err.message);
      return;
    }
    await supabase.rpc('log_audit', {
      p_action: 'slot_removed',
      p_entity: 'parking_slots',
      p_entity_id: slot.id,
      p_details: { slot_code: slot.slot_code },
    });
    load();
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setBulkInfo(null);
  }

  function selectAllFiltered() {
    setSelected(new Set(filtered.map((s) => s.id)));
    setBulkInfo(null);
  }

  function clearSelection() {
    setSelected(new Set());
    setBulkInfo(null);
  }

  async function bulkRemove() {
    const targets = slots.filter((s) => selected.has(s.id));
    if (targets.length === 0) return;
    if (
      !confirm(
        `Remove ${targets.length} selected slot(s)?\n\nSlots that have any bookings will be skipped automatically. This cannot be undone.`
      )
    )
      return;

    setBusy(true);
    setBulkInfo(null);

    // Slots referenced by bookings cannot be deleted (FK) — find and skip them.
    const { data: booked } = await supabase
      .from('bookings')
      .select('slot_id')
      .in(
        'slot_id',
        targets.map((s) => s.id)
      );
    const bookedIds = new Set((booked ?? []).map((b) => b.slot_id));
    const deletable = targets.filter((s) => !bookedIds.has(s.id));
    const skipped = targets.filter((s) => bookedIds.has(s.id));

    const removedCodes: string[] = [];
    const failedCodes: string[] = [];
    for (const s of deletable) {
      const { error: err } = await supabase.from('parking_slots').delete().eq('id', s.id);
      if (err) {
        failedCodes.push(s.slot_code);
      } else {
        removedCodes.push(s.slot_code);
        await supabase.rpc('log_audit', {
          p_action: 'slot_removed',
          p_entity: 'parking_slots',
          p_entity_id: s.id,
          p_details: { slot_code: s.slot_code, bulk: true },
        });
      }
    }

    const parts = [`Removed ${removedCodes.length} slot(s).`];
    if (skipped.length)
      parts.push(
        `Skipped ${skipped.length} with bookings (${skipped.slice(0, 3).map((s) => s.slot_code).join(', ')}${skipped.length > 3 ? '…' : ''}).`
      );
    if (failedCodes.length)
      parts.push(
        `Failed ${failedCodes.length} (${failedCodes.slice(0, 3).join(', ')}${failedCodes.length > 3 ? '…' : ''}).`
      );
    setBulkInfo(parts.join(' '));
    setSelected(new Set());
    setBusy(false);
    load();
  }

  async function toggleSlot(slot: ParkingSlot) {
    const newStatus = slot.status === 'active' ? 'disabled' : 'active';
    await supabase.from('parking_slots').update({ status: newStatus }).eq('id', slot.id);
    await supabase.rpc('log_audit', {
      p_action: 'slot_status_toggled',
      p_entity: 'parking_slots',
      p_entity_id: slot.id,
      p_details: { slot_code: slot.slot_code, new_status: newStatus },
    });
    load();
  }

  const filtered = slots.filter(
    (s) =>
      (!filterCat || s.category === filterCat) &&
      (!filterAlloc || s.allocation === filterAlloc)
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
        title="Dynamic Parking Slots"
        subtitle="Slots are created on demand — every slot is an individual database record. Capacity is never hardcoded."
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden /> Create slots
          </button>
        }
      />

      {/* Filters */}
      <div className="card mb-6 grid gap-4 p-4 sm:grid-cols-3">
        <Field label="Parking location">
          <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vehicle category">
          <select className="input" value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="">All categories</option>
            {VEHICLE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Allocation">
          <select className="input" value={filterAlloc} onChange={(e) => setFilterAlloc(e.target.value)}>
            <option value="">All allocations</option>
            {ALLOCATIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="chip border border-navy-200 bg-navy-50 text-navy-700">
          <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> {filtered.length} slots shown
        </span>
        <span className="chip border border-green-200 bg-green-50 text-green-700">
          {filtered.filter((s) => s.status === 'active').length} active
        </span>
        <span className="chip border border-slate-200 bg-slate-100 text-slate-600">
          {filtered.filter((s) => s.status === 'disabled').length} disabled
        </span>
      </div>

      {/* Bulk selection toolbar */}
      {filtered.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-navy-900">
              {selected.size === 0 ? 'No slots selected' : `${selected.size} slot(s) selected`}
            </span>
            <button type="button" onClick={selectAllFiltered} className="btn-secondary !px-3 !py-1.5 !text-xs">
              Select all shown ({filtered.length})
            </button>
            {selected.size > 0 && (
              <button type="button" onClick={clearSelection} className="btn-secondary !px-3 !py-1.5 !text-xs">
                Clear selection
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={bulkRemove}
            disabled={busy || selected.size === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {busy ? 'Removing…' : `Remove selected${selected.size > 0 ? ` (${selected.size})` : ''}`}
          </button>
        </div>
      )}

      {bulkInfo && (
        <div className="mb-4">
          <Alert tone="info" title="Bulk removal result">{bulkInfo}</Alert>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No slots defined for this selection"
          description="Use “Create slots” to generate slot records with automatic IDs (e.g. TW-ST-001)."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              Create slots
            </button>
          }
        />
      ) : (
        <TableShell>
          <thead>
            <tr>
              <th className="table-th w-10">
                <input
                  type="checkbox"
                  aria-label="Select all shown slots"
                  checked={filtered.length > 0 && filtered.every((s) => selected.has(s.id))}
                  onChange={(e) => (e.target.checked ? selectAllFiltered() : clearSelection())}
                  className="h-4 w-4 rounded border-slate-300"
                />
              </th>
              <th className="table-th">Slot ID</th>
              <th className="table-th">Category</th>
              <th className="table-th">Allocation</th>
              <th className="table-th">Dimensions</th>
              <th className="table-th">Status</th>
              <th className="table-th">Updated</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((s) => (
              <tr key={s.id} className={cn('hover:bg-slate-50', selected.has(s.id) && 'bg-blue-50/60')}>
                <td className="table-td">
                  <input
                    type="checkbox"
                    aria-label={`Select slot ${s.slot_code}`}
                    checked={selected.has(s.id)}
                    onChange={() => toggleSelect(s.id)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                </td>
                <td className="table-td font-semibold text-navy-900">{s.slot_code}</td>
                <td className="table-td">{categoryLabel(s.category)}</td>
                <td className="table-td">{allocationLabel(s.allocation)}</td>
                <td className="table-td text-xs text-slate-500">
                  {s.length_cm} × {s.width_cm} cm
                </td>
                <td className="table-td">
                  <span
                    className={`chip ${s.status === 'active' ? 'border border-green-200 bg-green-50 text-green-700' : 'border border-slate-200 bg-slate-100 text-slate-500'}`}
                  >
                    {s.status}
                  </span>
                </td>
                <td className="table-td text-xs text-slate-500">{formatDateTime(s.updated_at)}</td>
                <td className="table-td">
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditSlot(s);
                        setEditStatus(s.status);
                        setEditLength(s.length_cm);
                        setEditWidth(s.width_cm);
                      }}
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50"
                      title="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSlot(s)}
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50"
                      title={s.status === 'active' ? 'Disable' : 'Enable'}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlot(s)}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}

      {/* History */}
      <div className="card mt-8 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          <History className="h-5 w-5 text-navy-600" aria-hidden /> Slot creation & modification
          history
        </h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No slot changes recorded yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {history.map((h) => (
              <li key={h.id} className="flex items-start gap-3 rounded-lg bg-slate-50 px-4 py-2.5 text-sm">
                <span className="chip border border-navy-200 bg-white text-navy-700">
                  {h.action}
                </span>
                <span className="flex-1 text-slate-600">
                  {JSON.stringify(h.details).slice(0, 120)}
                </span>
                <span className="text-xs text-slate-400">{formatDateTime(h.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Create modal */}
      <Modal open={open} onClose={() => setOpen(false)} title="Create parking slots">
        <form onSubmit={createSlots} className="space-y-4">
          {error && <Alert tone="error" title="Creation failed">{error}</Alert>}
          <Field label="Parking location">
            <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Vehicle category">
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {VEHICLE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Allocation group">
              <select className="input" value={allocation} onChange={(e) => setAllocation(e.target.value)}>
                {ALLOCATIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Number of slots" htmlFor="count">
              <input
                id="count"
                type="number"
                min={1}
                max={200}
                className="input"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                required
              />
            </Field>
            <Field label="Slot ID preview">
              <input
                className="input bg-slate-50 font-mono"
                disabled
                value={`${SLOT_PREFIX[category]}-${ALLOC_PREFIX[allocation]}-XXX`}
              />
            </Field>
            <Field label="Length (cm)" htmlFor="length">
              <input
                id="length"
                type="number"
                min={50}
                className="input"
                value={lengthCm}
                onChange={(e) => setLengthCm(Number(e.target.value))}
              />
            </Field>
            <Field label="Width (cm)" htmlFor="width">
              <input
                id="width"
                type="number"
                min={50}
                className="input"
                value={widthCm}
                onChange={(e) => setWidthCm(Number(e.target.value))}
              />
            </Field>
          </div>
          <Alert tone="info">
            Slot IDs are generated automatically and collision-free (e.g.{' '}
            <code className="font-mono">{SLOT_PREFIX[category]}-{ALLOC_PREFIX[allocation]}-001</code>
            ). Each slot is stored as an individual database record.
          </Alert>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Creating…' : `Create ${count} slot${count === 1 ? '' : 's'}`}
          </button>
        </form>
      </Modal>

      {/* Edit modal */}
      <Modal open={!!editSlot} onClose={() => setEditSlot(null)} title={`Edit slot ${editSlot?.slot_code ?? ''}`}>
        <form onSubmit={saveEdit} className="space-y-4">
          <Field label="Status">
            <select className="input" value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
              <option value="active">Active</option>
              <option value="disabled">Disabled (temporarily unavailable)</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Length (cm)">
              <input
                type="number"
                className="input"
                value={editLength}
                onChange={(e) => setEditLength(Number(e.target.value))}
              />
            </Field>
            <Field label="Width (cm)">
              <input
                type="number"
                className="input"
                value={editWidth}
                onChange={(e) => setEditWidth(Number(e.target.value))}
              />
            </Field>
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
