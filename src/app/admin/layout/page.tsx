'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Field, PageHeader, Spinner } from '@/components/ui';
import { Grid3x3, MapPin, Move, Save, Wand2 } from 'lucide-react';
import { allocationLabel, categoryLabel, cn } from '@/lib/utils';
import type { ParkingLocation, ParkingSlot } from '@/lib/types';

type Pos = { x: number; y: number; w: number; h: number };
type Zone = { category: string; y: number };

const CATEGORY_ORDER = ['two_wheeler', 'small_car', 'large_car'] as const;

const CAT_STYLE: Record<string, { bar: string; box: string }> = {
  two_wheeler: {
    bar: 'border-sky-300 bg-sky-100 text-sky-900',
    box: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  small_car: {
    bar: 'border-indigo-300 bg-indigo-100 text-indigo-900',
    box: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  },
  large_car: {
    bar: 'border-purple-300 bg-purple-100 text-purple-900',
    box: 'border-purple-300 bg-purple-50 text-purple-900',
  },
};

/** Standard bay sizes per vehicle category (px on the designer canvas). */
const CAT_BOX: Record<string, { w: number; h: number }> = {
  two_wheeler: { w: 45, h: 75 },
  small_car: { w: 65, h: 110 },
  large_car: { w: 75, h: 130 },
};

const ZONE_HEADER_H = 36;
const ZONE_GAP = 26;

export default function LayoutDesignerPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<ParkingLocation[]>([]);
  const [allSlots, setAllSlots] = useState<ParkingSlot[]>([]);
  const [locationId, setLocationId] = useState('');
  const [positions, setPositions] = useState<Record<string, Pos>>({});
  const [zones, setZones] = useState<Zone[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Grid controls (Method A)
  const [cols, setCols] = useState(10);
  const [spacing, setSpacing] = useState(14);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const slots = useMemo(
    () => allSlots.filter((s) => s.location_id === locationId),
    [allSlots, locationId]
  );

  /** Slots of a location grouped into the three category zones. */
  function groupByCategory(list: ParkingSlot[]): { category: string; items: ParkingSlot[] }[] {
    return CATEGORY_ORDER.map((category) => ({
      category,
      items: list
        .filter((s) => s.category === category)
        .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)),
    })).filter((g) => g.items.length > 0);
  }

  /** Structured zone layout: each vehicle category gets its own labelled band. */
  function buildStructured(list: ParkingSlot[], perRow: number, gap: number) {
    const pos: Record<string, Pos> = {};
    const nextZones: Zone[] = [];
    let y = 16;
    for (const group of groupByCategory(list)) {
      const box = CAT_BOX[group.category] ?? { w: 65, h: 110 };
      const cellW = box.w + gap;
      const cellH = box.h + gap;
      nextZones.push({ category: group.category, y });
      group.items.forEach((s, i) => {
        pos[s.id] = {
          x: 24 + (i % perRow) * cellW,
          y: y + ZONE_HEADER_H + Math.floor(i / perRow) * cellH,
          w: box.w,
          h: box.h,
        };
      });
      y += ZONE_HEADER_H + Math.ceil(group.items.length / perRow) * cellH + ZONE_GAP;
    }
    return { pos, zones: nextZones, height: y + 24 };
  }

  /** Zone guides for arbitrary (loaded / dragged) positions. */
  function zonesFromPositions(list: ParkingSlot[], pos: Record<string, Pos>): Zone[] {
    return groupByCategory(list).map((group) => {
      const minY = Math.min(...group.items.map((s) => (pos[s.id] ? pos[s.id].y : 0)));
      return { category: group.category, y: Math.max(0, minY - ZONE_HEADER_H - 8) };
    });
  }

  const load = useCallback(async () => {
    const { data: locs } = await supabase
      .from('parking_locations')
      .select('*')
      .order('sort_order');
    const list = (locs ?? []) as ParkingLocation[];
    setLocations(list);

    const { data: slotRows } = await supabase
      .from('parking_slots')
      .select('*')
      .order('location_id')
      .order('seq');
    const rowsData = (slotRows ?? []) as ParkingSlot[];
    setAllSlots(rowsData);

    const target = locationId || list[0]?.id;
    if (!locationId && target) setLocationId(target);
    if (target) {
      const current = rowsData.filter((s) => s.location_id === target);
      const pos: Record<string, Pos> = {};
      for (const s of current) {
        pos[s.id] = { x: Number(s.x), y: Number(s.y), w: Number(s.w), h: Number(s.h) };
      }

      // Stacked / degenerate positions (e.g. several creation batches landed on
      // top of each other) → auto-arrange into the structured zone layout.
      const corners = new Set(current.map((s) => `${Number(s.x)},${Number(s.y)}`));
      const hasOverlap = corners.size < current.length;
      if (hasOverlap && current.length > 0) {
        const built = buildStructured(current, cols, spacing);
        setPositions(built.pos);
        setZones(built.zones);
        setDirty(true);
        setInfo(
          'Some slots were stacked on top of each other — they have been arranged into category zones (Two-Wheeler / Small Car / Large Car). Review and click “Save layout” to persist.'
        );
      } else {
        setPositions(pos);
        setZones(zonesFromPositions(current, pos));
        setDirty(false);
      }
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, locationId]);

  useEffect(() => {
    load();
  }, [load]);

  // ---------- Method A: structured category zones ----------
  function generateStructuredLayout() {
    if (slots.length === 0) return;
    const built = buildStructured(slots, cols, spacing);
    setPositions(built.pos);
    setZones(built.zones);
    setDirty(true);
    setSaved(false);
    setInfo(
      `Structured layout generated — ${groupByCategory(slots).length} category zone(s), ${cols} slot(s) per row. Drag slots to fine-tune, then save.`
    );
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
    setSaved(false);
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
          rows: null,
          cols,
          spacing,
          orientation: 'horizontal',
          created_by: (await supabase.auth.getUser()).data.user?.id ?? null,
        })
        .select('id')
        .single();

      if (layoutErr || !layout) {
        setInfo(`Save failed: ${layoutErr?.message ?? 'could not create the layout record.'}`);
        return;
      }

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
        p_details: { location_id: locationId, slots: slots.length, cols, zones: zones.map((z) => z.category) },
      });

      setDirty(false);
      if (failed.length > 0) {
        setSaved(false);
        setInfo(
          `Layout record saved, but ${failed.length} slot position(s) failed to update (${failed.slice(0, 5).join(', ')}${failed.length > 5 ? '…' : ''}). Please check permissions and try again.`
        );
      } else {
        setSaved(true);
        setInfo(`Layout saved for this location. Positions persisted for all ${slots.length} slot(s).`);
      }
    } catch (e) {
      setSaved(false);
      setInfo(`Save failed: ${e instanceof Error ? e.message : 'unexpected error'}`);
    } finally {
      setBusy(false);
    }
  }

  const canvasHeight = Math.max(
    620,
    ...Object.values(positions).map((p) => p.y + p.h + 80),
    zones.length ? zones[zones.length - 1].y + 120 : 0
  );

  const locationCounts = useCallback(
    (id: string) => {
      const list = allSlots.filter((s) => s.location_id === id);
      return {
        total: list.length,
        two_wheeler: list.filter((s) => s.category === 'two_wheeler').length,
        small_car: list.filter((s) => s.category === 'small_car').length,
        large_car: list.filter((s) => s.category === 'large_car').length,
      };
    },
    [allSlots]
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
        title="Parking Layout Designer"
        subtitle="Each location has its own layout · slots are grouped into separate zones for Two-Wheeler, Small Car and Large Car."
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

      {/* ---------- Locations ---------- */}
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <MapPin className="h-3.5 w-3.5" aria-hidden /> Parking locations — select one to design
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {locations.map((l) => {
          const c = locationCounts(l.id);
          const active = l.id === locationId;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => {
                if (l.id === locationId) return;
                if (
                  dirty &&
                  !confirm('You have unsaved layout changes. Switch location and discard them?')
                )
                  return;
                setLocationId(l.id);
                setInfo(null);
              }}
              className={cn(
                'rounded-xl border-2 p-4 text-left transition',
                active
                  ? 'border-navy-800 bg-navy-50 shadow-md'
                  : 'border-slate-200 bg-white hover:border-navy-300'
              )}
            >
              <p className={cn('font-semibold leading-tight', active ? 'text-navy-900' : 'text-slate-700')}>
                {l.name}
              </p>
              <p className="mt-1 text-xs text-slate-500">{c.total} slot(s) · {l.code}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                  TW {c.two_wheeler}
                </span>
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                  SC {c.small_car}
                </span>
                <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                  LC {c.large_car}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ---------- Controls ---------- */}
      <div className="mb-4 flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <Field label="Slots per row">
          <input
            type="number"
            min={1}
            max={30}
            className="input w-28"
            value={cols}
            onChange={(e) => setCols(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
          />
        </Field>
        <Field label="Spacing (px)">
          <input
            type="number"
            min={0}
            max={50}
            className="input w-28"
            value={spacing}
            onChange={(e) => setSpacing(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
          />
        </Field>
        <button type="button" onClick={generateStructuredLayout} className="btn-primary">
          <Wand2 className="h-4 w-4" aria-hidden /> Method A — Generate structured zones
        </button>
        <span className="flex items-center gap-1.5 pb-2 text-xs text-slate-500">
          <Move className="h-4 w-4" aria-hidden /> Method B — Drag slots inside the canvas; use ± to
          resize. {dirty && <strong className="text-amber-600">Unsaved changes</strong>}
        </span>
      </div>

      {/* ---------- Canvas with category zones ---------- */}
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
            style={{ width: 1420, height: canvasHeight, minWidth: '100%' }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            {/* Category zone headers */}
            {zones.map((z) => (
              <div
                key={`zone-${z.category}`}
                className={cn(
                  'absolute left-2 flex items-center gap-2 rounded-lg border-2 px-4 py-1.5 text-xs font-bold tracking-wide',
                  CAT_STYLE[z.category]?.bar
                )}
                style={{ top: z.y, width: 1390, pointerEvents: 'none' }}
              >
                {categoryLabel(z.category)} Zone
                <span className="font-normal opacity-70">
                  · {slots.filter((s) => s.category === z.category).length} slot(s) ·{' '}
                  {slots
                    .filter((s) => s.category === z.category)
                    .map((s) => allocationLabel(s.allocation))
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .join(' / ')}
                </span>
              </div>
            ))}

            {/* Slot boxes */}
            {slots.map((s) => {
              const p = positions[s.id] ?? { x: 0, y: 0, w: 60, h: 100 };
              return (
                <div
                  key={s.id}
                  onPointerDown={(e) => onPointerDown(e, s.id)}
                  className={cn(
                    'absolute flex cursor-move select-none flex-col items-center justify-center rounded-lg border-2 text-[10px] font-semibold shadow-sm',
                    CAT_STYLE[s.category]?.box
                  )}
                  style={{ left: p.x, top: p.y, width: p.w, height: p.h, touchAction: 'none' }}
                  title={`${s.slot_code} · ${categoryLabel(s.category)} · ${allocationLabel(s.allocation)} — drag to move`}
                >
                  <span className="px-1 text-center leading-tight">{s.slot_code}</span>
                  <span className="mt-0.5 text-[8px] opacity-70">{allocationLabel(s.allocation)}</span>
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

      {/* Legend / help */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm">
          <p className="font-semibold text-navy-900">Legend</p>
          <div className="mt-2 space-y-1.5">
            {CATEGORY_ORDER.map((c) => (
              <div key={c} className="flex items-center gap-2">
                <span className={cn('h-4 w-6 rounded border-2', CAT_STYLE[c].box.split(' ')[0], CAT_STYLE[c].box.split(' ')[1])} />
                <span className="text-slate-600">{categoryLabel(c)} — separate zone</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-4 text-sm sm:col-span-2">
          <p className="font-semibold text-navy-900">How it works</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-slate-600">
            <li>
              <strong>Locations</strong> are separate — pick a location card above and design its own
              canvas; each keeps its own saved layout.
            </li>
            <li>
              <strong>Method A</strong> arranges slots into <strong>separate category zones</strong>:
              a labelled band for Two-Wheelers, Small Cars and Large Cars, in that order.
            </li>
            <li>
              <strong>Method B</strong> lets you drag each slot box anywhere and resize it with +/−
              for irregular areas.
            </li>
            <li>Saving persists each slot&apos;s position on its own record for this location.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
