'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner } from '@/components/ui';
import { Grid3x3, Move, Save, Wand2 } from 'lucide-react';
import { allocationLabel, categoryLabel, cn } from '@/lib/utils';
import type { ParkingLocation, ParkingSlot } from '@/lib/types';

const STATE_COLORS: Record<string, string> = {
  two_wheeler: 'border-sky-300 bg-sky-50 text-sky-900',
  small_car: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  large_car: 'border-purple-300 bg-purple-50 text-purple-900',
};

export default function LayoutDesignerPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [locationId, setLocationId] = useState('');
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number; w: number; h: number }>>({});
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Method A — automatic grid
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(8);
  const [spacing, setSpacing] = useState(10);
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal');

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const load = useCallback(async () => {
    const { data: locs } = await supabase
      .from('parking_locations')
      .select('*')
      .order('sort_order');
    const list = (locs ?? []) as ParkingLocation[];
    setLocations(list);
    const target = locationId || list[0]?.id;
    if (!locationId && target) setLocationId(target);
    if (target) {
      const { data: slotRows } = await supabase
        .from('parking_slots')
        .select('*')
        .eq('location_id', target)
        .order('seq');
      const rowsData = (slotRows ?? []) as ParkingSlot[];
      setSlots(rowsData);
      const pos: Record<string, { x: number; y: number; w: number; h: number }> = {};
      for (const s of rowsData) {
        pos[s.id] = { x: Number(s.x), y: Number(s.y), w: Number(s.w), h: Number(s.h) };
      }

      // If two or more slots share the same top-left corner (e.g. batches were
      // created on top of each other), auto-arrange them into a clean grid so
      // the designer never shows collapsed/overlapping boxes.
      const corners = new Set(rowsData.map((s) => `${Number(s.x)},${Number(s.y)}`));
      const hasOverlap = corners.size < rowsData.length;
      if (hasOverlap && rowsData.length > 0) {
        const cellW = Math.max(...rowsData.map((s) => Number(s.w))) + spacing;
        const cellH = Math.max(...rowsData.map((s) => Number(s.h))) + spacing;
        const perRow = Math.max(1, cols);
        rowsData.forEach((s, i) => {
          pos[s.id] = {
            x: 20 + (i % perRow) * cellW,
            y: 20 + Math.floor(i / perRow) * cellH,
            w: Number(s.w),
            h: Number(s.h),
          };
        });
        setDirty(true);
        setInfo('Some slots were stacked on top of each other — they have been auto-arranged into a grid. Review and click “Save layout” to persist.');
      } else {
        setDirty(false);
      }
      setPositions(pos);
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, locationId]);

  useEffect(() => {
    load();
  }, [load]);

  // ---------- Method A: automatic generation ----------
  function generateAuto() {
    // Uniform cell size based on the LARGEST slot so different categories
    // (two-wheelers vs cars) can never overlap in the grid.
    const cellW = Math.max(...slots.map((s) => (s.category === 'two_wheeler' ? 45 : s.category === 'large_car' ? 72 : 62))) + spacing;
    const cellH = Math.max(...slots.map((s) => (s.category === 'two_wheeler' ? 72 : s.category === 'large_car' ? 118 : 104))) + spacing;
    const pos: Record<string, { x: number; y: number; w: number; h: number }> = {};
    slots.forEach((s, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const w = s.category === 'two_wheeler' ? 45 : s.category === 'large_car' ? 72 : 62;
      const h = s.category === 'two_wheeler' ? 72 : s.category === 'large_car' ? 118 : 104;
      if (orientation === 'horizontal') {
        pos[s.id] = { x: 20 + col * cellW, y: 20 + row * cellH, w, h };
      } else {
        pos[s.id] = { x: 20 + row * cellW, y: 20 + col * cellH, w, h };
      }
    });
    setPositions(pos);
    setDirty(true);
    setInfo(`Automatic grid generated: ${cols} columns for ${slots.length} slots, using uniform cells (${Math.round(cellW)}×${Math.round(cellH)} px) so categories never overlap.`);
  }

  // ---------- Method B: manual drag ----------
  function onPointerDown(e: React.PointerEvent, id: string) {
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      id,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!dragRef.current || !canvasRef.current) return;
    const canvasRect = canvasRef.current.getBoundingClientRect();
    const { id, offsetX, offsetY } = dragRef.current;
    const p = positions[id];
    if (!p) return;
    const x = Math.max(0, e.clientX - canvasRect.left - offsetX);
    const y = Math.max(0, e.clientY - canvasRect.top - offsetY);
    setPositions((prev) => ({ ...prev, [id]: { ...prev[id], x, y } }));
    setDirty(true);
    setSaved(false);
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  function resizeSlot(id: string, dw: number, dh: number) {
    setPositions((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        w: Math.max(30, Math.min(160, prev[id].w + dw)),
        h: Math.max(40, Math.min(220, prev[id].h + dh)),
      },
    }));
    setDirty(true);
  }

  // ---------- Save layout ----------
  async function saveLayout() {
    if (!locationId) {
      setInfo('Please select a parking location first, then save.');
      return;
    }
    setBusy(true);
    setInfo(null);

    try {
      const { data: layout, error: layoutErr } = await supabase
        .from('parking_layouts')
        .insert({
          location_id: locationId,
          name: `Layout ${new Date().toLocaleString('en-IN')}`,
          method: dirty ? 'manual' : 'auto',
          rows,
          cols,
          spacing,
          orientation,
          created_by: (await supabase.auth.getUser()).data.user?.id ?? null,
        })
        .select('id')
        .single();

      if (layoutErr || !layout) {
        setInfo(`Save failed: ${layoutErr?.message ?? 'could not create the layout record.'}`);
        return;
      }

      // Persist positions to slot records — collect failures instead of hiding them
      const failed: string[] = [];
      for (const s of slots) {
        const p = positions[s.id];
        if (!p) continue;
        const { error: updErr } = await supabase
          .from('parking_slots')
          .update({
            layout_id: layout.id,
            x: p.x,
            y: p.y,
            w: p.w,
            h: p.h,
            row_idx: Math.round(p.y),
            col_idx: Math.round(p.x),
            orientation: p.w > p.h ? 'horizontal' : 'vertical',
          })
          .eq('id', s.id);
        if (updErr) failed.push(s.slot_code);
      }

      await supabase.rpc('log_audit', {
        p_action: 'layout_saved',
        p_entity: 'parking_layouts',
        p_entity_id: layout.id,
        p_details: { location_id: locationId, slots: slots.length, rows, cols },
      });

      setDirty(false);
      if (failed.length > 0) {
        setSaved(false);
        setInfo(
          `Layout record saved, but ${failed.length} slot position(s) failed to update (${failed.slice(0, 5).join(', ')}…). Error on first failure: check your permissions and try again.`
        );
      } else {
        setSaved(true);
        setInfo(`Layout saved. Positions persisted for all ${slots.length} slot(s). Reload the page to confirm.`);
      }
    } catch (e) {
      setSaved(false);
      setInfo(`Save failed: ${e instanceof Error ? e.message : 'unexpected error'}`);
    } finally {
      setBusy(false);
    }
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
        title="Parking Layout Designer"
        subtitle="Method A: automatic grid generation · Method B: drag, reposition and resize slots manually."
        actions={
          <button type="button" onClick={saveLayout} disabled={busy || !dirty} className="btn-primary">
            <Save className="h-4 w-4" aria-hidden /> {busy ? 'Saving…' : 'Save layout'}
          </button>
        }
      />

      {info && (
        <div className="mb-4">
          <Alert tone={saved ? 'success' : 'info'}>{info}</Alert>
        </div>
      )}

      {/* Controls */}
      <div className="card mb-6 grid gap-4 p-5 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <Field label="Parking location">
            <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Rows">
          <input type="number" min={1} max={30} className="input" value={rows} onChange={(e) => setRows(Number(e.target.value))} />
        </Field>
        <Field label="Columns">
          <input type="number" min={1} max={30} className="input" value={cols} onChange={(e) => setCols(Number(e.target.value))} />
        </Field>
        <Field label="Spacing (px)">
          <input type="number" min={0} max={50} className="input" value={spacing} onChange={(e) => setSpacing(Number(e.target.value))} />
        </Field>
        <Field label="Orientation">
          <select className="input" value={orientation} onChange={(e) => setOrientation(e.target.value as 'horizontal' | 'vertical')}>
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
          </select>
        </Field>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={generateAuto} className="btn-secondary">
          <Wand2 className="h-4 w-4" aria-hidden /> Method A — Generate automatically
        </button>
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <Move className="h-4 w-4" aria-hidden /> Method B — Drag slots on the canvas; use ± to
          resize. {dirty && <strong className="text-amber-600">Unsaved changes</strong>}
        </span>
      </div>

      {/* Canvas */}
      <div className="card overflow-auto p-2">
        {slots.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Grid3x3 className="h-10 w-10 text-slate-300" aria-hidden />
            <p className="font-semibold text-slate-600">No slots at this location yet</p>
            <p className="text-sm text-slate-400">
              Create slots in “Parking Slots” first, then design the layout here.
            </p>
          </div>
        ) : (
          <div
            ref={canvasRef}
            className="relative rounded-lg border-2 border-dashed border-slate-200 bg-slate-50"
            style={{ width: 1400, height: 900, minWidth: '100%' }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            {slots.map((s) => {
              const p = positions[s.id] ?? { x: 0, y: 0, w: 60, h: 100 };
              return (
                <div
                  key={s.id}
                  onPointerDown={(e) => onPointerDown(e, s.id)}
                  className={cn(
                    'absolute flex cursor-move select-none flex-col items-center justify-center rounded-lg border-2 text-[10px] font-semibold shadow-sm',
                    STATE_COLORS[s.category]
                  )}
                  style={{ left: p.x, top: p.y, width: p.w, height: p.h, touchAction: 'none' }}
                  title={`${s.slot_code} · ${categoryLabel(s.category)} · ${allocationLabel(s.allocation)} — drag to move`}
                >
                  <span className="px-1 text-center leading-tight">{s.slot_code}</span>
                  <span className="mt-0.5 text-[8px] opacity-70">
                    {categoryLabel(s.category)} · {allocationLabel(s.allocation)}
                  </span>
                  <div className="absolute -bottom-2 right-0 flex gap-0.5">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => resizeSlot(s.id, -6, -6)}
                      className="h-4 w-4 rounded-full border border-slate-300 bg-white text-[9px] leading-none text-slate-600 shadow"
                      title="Smaller"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => resizeSlot(s.id, 6, 6)}
                      className="h-4 w-4 rounded-full border border-slate-300 bg-white text-[9px] leading-none text-slate-600 shadow"
                      title="Larger"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm">
          <p className="font-semibold text-navy-900">Legend</p>
          <div className="mt-2 space-y-1.5">
            {[
              { cls: STATE_COLORS.two_wheeler, label: 'Two-Wheeler' },
              { cls: STATE_COLORS.small_car, label: 'Small Car' },
              { cls: STATE_COLORS.large_car, label: 'Large Car' },
            ].map((l) => (
              <div key={l.label} className="flex items-center gap-2">
                <span className={cn('h-4 w-6 rounded border-2', l.cls.split(' ')[0], l.cls.split(' ')[1])} />
                <span className="text-slate-600">{l.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-4 text-sm sm:col-span-2">
          <p className="font-semibold text-navy-900">How it works</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-slate-600">
            <li>
              <strong>Method A</strong> arranges every slot into the configured rows × columns grid
              automatically.
            </li>
            <li>
              <strong>Method B</strong> lets you drag each slot box anywhere on the canvas and
              resize it with the +/− controls — perfect for irregular areas.
            </li>
            <li>Saving records the layout and persists each slot&apos;s position on its own row.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
