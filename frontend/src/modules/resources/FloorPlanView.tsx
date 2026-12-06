import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Armchair, ArrowUpRight, BrickWall, Check, ChevronDown, CircleDot, DoorOpen, Expand, Grip, Info, Layers3, MapPin, Mic2, Minus, MousePointer2, Plus, RotateCw, Save, Store, Toilet, Trash2, Type, Undo2, X, type LucideIcon } from 'lucide-react';
import { Badge, Button, Modal } from '@/shared/components/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { collisionIds, findFreePosition, fixtureItem, FLOOR_GRID, floorKindLabels, moveOnFloor, resourceDimensions, validateFloorPlan } from '@/shared/lib/floorPlan';
import { type FloorPlan, type FloorPlanItem, type FloorItemKind, type Resource } from '@/shared/store/model';
import { useNavigationGuard } from '@/shared/store/navigationGuard';
import { deleteFloorPlan, getFloorPlan, saveFloorPlan } from './floorPlansApi';
import type { ResourceZone } from './zonesApi';
import './floor-plan.css';

const kindIcons: Record<FloorItemKind, LucideIcon> = { RESOURCE: Armchair, WALL: BrickWall, ENTRANCE: DoorOpen, COUNTER: Store, STAIRS: Layers3, RESTROOM: Toilet, LABEL: Type };
const statusLabels = { AVAILABLE: 'Sẵn sàng', OCCUPIED: 'Đang phục vụ', RESERVED: 'Đã đặt trước', MAINTENANCE: 'Bảo trì' };
const resourceIcons = { TABLE: Armchair, BILLIARDS: CircleDot, KARAOKE: Mic2 };
type Pending = { kind: 'zone'; zone: string } | { kind: 'cancel' } | { kind: 'suggest' };
type Drag = { pointerId: number; itemId: string; clientX: number; clientY: number; x: number; y: number; moved: boolean; origin: FloorPlan };

export function FloorPlanView({ tenantId, branchId, branchName, zones, resources, displayStates, sessionClocks, canEdit, matchingIds, focusZone, focusKey, onResourceSelect, onEditingChange }: { tenantId: string; branchId: string; branchName: string; zones: ResourceZone[]; resources: Resource[]; displayStates: Record<string, string>; sessionClocks: Record<string, string>; canEdit: boolean; matchingIds: Set<string>; focusZone?: string; focusKey: string; onResourceSelect: (id: string) => void; onEditingChange: (editing: boolean) => void }) {
  const { setDirty: setNavigationDirty } = useNavigationGuard();
  const client = useQueryClient();
  const [zone, setZone] = useState(zones[0]?.id ?? '');
  const activeZone = zones.some(item => item.id === zone) ? zone : zones[0]?.id ?? '';
  const zoneName = zones.find(item => item.id === activeZone)?.name ?? '';
  const planQuery = useQuery({ queryKey: ['floor-plan', tenantId, branchId, activeZone], queryFn: () => getFloorPlan(branchId, activeZone), enabled: !!activeZone, retry: false });
  const saved = useMemo<FloorPlan | undefined>(() => planQuery.data ? { id: activeZone, branchId, zone: activeZone, width: planQuery.data.width, height: planQuery.data.height, items: planQuery.data.items, updatedAt: planQuery.data.updatedAt } : undefined, [planQuery.data, activeZone, branchId]);
  const suggestion = useMemo<FloorPlan>(() => ({ id: activeZone, branchId, zone: activeZone, width: 1000, height: 640, updatedAt: '', items: [] }), [branchId, activeZone]);
  const persist = useMutation({ mutationFn: (value: FloorPlan) => saveFloorPlan(branchId, activeZone, { width: value.width, height: value.height, schemaVersion: 1, version: planQuery.data?.version ?? null, items: value.items }), onSuccess: async () => { await client.invalidateQueries({ queryKey: ['floor-plan', tenantId, branchId, activeZone] }); exitEditing(); } });
  const removePlan = useMutation({ mutationFn: () => deleteFloorPlan(branchId, activeZone, planQuery.data!.version), onSuccess: async () => { setDeleteOpen(false); await client.invalidateQueries({ queryKey: ['floor-plan', tenantId, branchId, activeZone] }); }, onError: failure => setError(`Không xóa được sơ đồ: ${failure.message}`) });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [draft, setDraft] = useState<FloorPlan | null>(null);
  const draftRef = useRef<FloorPlan | null>(null);
  const origin = useRef<FloorPlan | null>(null);
  const drag = useRef<Drag | null>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const [history, setHistory] = useState<FloorPlan[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState('');
  const appliedFocusKey = useRef<string | null>(null);
  const [zoom, setZoom] = useState(.85);
  const viewport = useRef<HTMLDivElement>(null);
  const floorView = useRef<HTMLDivElement>(null);
  const editing = draft !== null;
  const plan = draft ?? saved ?? suggestion;
  const dirty = editing && JSON.stringify(draft.items) !== JSON.stringify(origin.current?.items);
  const selected = editing ? plan.items.find((item) => item.id === selectedId) : undefined;
  const selectedResource = resources.find((resource) => resource.id === selected?.resourceId);
  const areaResources = resources.filter((resource) => resource.zone === activeZone);
  const placedIds = new Set(plan.items.filter((item) => item.kind === 'RESOURCE').map((item) => item.resourceId));
  const unplaced = areaResources.filter((resource) => !placedIds.has(resource.id));
  const collisions = collisionIds(plan.items);

  useEffect(() => {
    if (!editing && appliedFocusKey.current !== focusKey) {
      if (focusZone) setZone(focusZone);
      appliedFocusKey.current = focusKey;
    }
  }, [editing, focusZone, focusKey]);

  useEffect(() => {
    setNavigationDirty(dirty);
    return () => setNavigationDirty(false);
  }, [dirty, setNavigationDirty]);

  function writeDraft(next: FloorPlan, track = true) {
    const previous = draftRef.current;
    if (track && previous) setHistory((items) => [...items.slice(-29), structuredClone(previous)]);
    draftRef.current = next; setDraft(next); setError('');
  }
  function changeItem(id: string, patch: Partial<FloorPlanItem>, track = true) {
    const current = draftRef.current; if (!current) return;
    writeDraft({ ...current, items: current.items.map((item) => item.id === id ? { ...item, ...patch } : item) }, track);
  }
  function beginEditing() {
    const next = structuredClone(saved ?? suggestion);
    draftRef.current = next; origin.current = structuredClone(next); setDraft(next); setHistory([]); setSelectedId(undefined); setError(''); onEditingChange(true);
  }
  function exitEditing() {
    draftRef.current = null; origin.current = null; drag.current = null;
    setDraft(null); setHistory([]); setSelectedId(undefined); setError(''); onEditingChange(false);
  }
  function undo() {
    const previous = history.at(-1); if (!previous) return;
    draftRef.current = structuredClone(previous); setDraft(draftRef.current); setHistory((items) => items.slice(0, -1)); setError('');
  }
  function save() {
    if (!draftRef.current) return;
    const problem = validateFloorPlan(draftRef.current, resources);
    if (problem) { setError(problem); return; }
    persist.mutate(draftRef.current, { onError: failure => setError(`Không lưu được sơ đồ: ${failure.message}. Bản nháp vẫn được giữ; hãy kiểm tra trước khi tải lại.`) });
  }
  function changeZone(next: string) {
    if (editing && dirty) { setPending({ kind: 'zone', zone: next }); return; }
    exitEditing(); setZone(next);
  }
  function addItem(kind: Exclude<FloorItemKind, 'RESOURCE'>, resourceId?: string, drop?: { x: number; y: number }) {
    const current = draftRef.current; if (!current) return;
    const resource = resourceId ? areaResources.find((item) => item.id === resourceId) : undefined;
    if (resourceId && !resource) return;
    const item: FloorPlanItem = resource ? { id: crypto.randomUUID(), kind: 'RESOURCE', resourceId: resource.id, label: resource.name.slice(0, 60), x: 0, y: 0, ...resourceDimensions(resource), rotation: 0 } : fixtureItem(kind);
    const position = drop ? moveOnFloor(item, drop.x, drop.y, current) : findFreePosition(current.items, item, current);
    if (!position) { setError('Chưa còn vị trí trống đủ lớn. Di chuyển hoặc thu gọn các đối tượng trước khi thêm.'); return; }
    const next = { ...item, ...position };
    writeDraft({ ...current, items: [...current.items, next] }); setSelectedId(next.id);
  }
  function removeSelected() {
    const current = draftRef.current; if (!current || !selectedId) return;
    writeDraft({ ...current, items: current.items.filter((item) => item.id !== selectedId) }); setSelectedId(undefined);
  }
  function rotateSelected() {
    if (!selected || !draftRef.current) return;
    const next = { ...selected, width: selected.height, height: selected.width, rotation: ((selected.rotation + 90) % 360) as FloorPlanItem['rotation'] };
    changeItem(selected.id, moveOnFloor(next, next.x, next.y, draftRef.current));
  }
  function resizeSelected(field: 'width' | 'height', value: number) {
    if (!selected || !draftRef.current) return false;
    const min = selected.kind === 'RESOURCE' ? field === 'width' ? 80 : 70 : 10;
    if (!Number.isFinite(value) || value < min) { setError(`Kích thước cần từ ${min} trở lên.`); return false; }
    const next = { ...selected, [field]: Math.round(value) };
    if (next.shape === 'ROUND') next.width = next.height = Math.round(value);
    if (next.width > plan.width || next.height > plan.height) { setError('Đối tượng lớn hơn mặt bằng.'); return false; }
    changeItem(selected.id, moveOnFloor(next, next.x, next.y, plan)); return true;
  }
  function startDrag(event: PointerEvent<HTMLButtonElement>, item: FloorPlanItem) {
    if (!editing || event.button !== 0 || !draftRef.current) return;
    event.currentTarget.focus({ preventScroll: true }); setSelectedId(item.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, itemId: item.id, clientX: event.clientX, clientY: event.clientY, x: item.x, y: item.y, moved: false, origin: structuredClone(draftRef.current) };
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current; const currentPlan = draftRef.current;
    if (!current || !currentPlan || current.pointerId !== event.pointerId) return;
    const dx = (event.clientX - current.clientX) / zoom, dy = (event.clientY - current.clientY) / zoom;
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    current.moved = true;
    const item = currentPlan.items.find((value) => value.id === current.itemId);
    if (item) changeItem(item.id, moveOnFloor(item, current.x + dx, current.y + dy, currentPlan), false);
  }
  function stopDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) setHistory((items) => [...items.slice(-29), current.origin]);
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function itemKeys(event: KeyboardEvent<HTMLButtonElement>, item: FloorPlanItem) {
    if (!editing) return;
    const step = event.shiftKey ? 1 : FLOOR_GRID;
    const directions: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (directions[event.key]) { event.preventDefault(); setSelectedId(item.id); const [dx, dy] = directions[event.key]; changeItem(item.id, moveOnFloor(item, item.x + dx, item.y + dy, plan, step)); }
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); const current = draftRef.current; if (current) { writeDraft({ ...current, items: current.items.filter((value) => value.id !== item.id) }); setSelectedId(undefined); } }
  }
  function fitView() {
    const container = viewport.current; if (!container) return;
    setZoom(Math.max(.4, Math.min(1.2, (container.clientWidth - 40) / plan.width)));
    container.scrollTo({ left: 0, top: 0 });
  }
  function confirmPending() {
    if (!pending) return;
    if (pending.kind === 'suggest') { writeDraft(structuredClone(suggestion)); setSelectedId(undefined); }
    else { exitEditing(); if (pending.kind === 'zone') setZone(pending.zone); }
    setPending(null);
  }

  useEffect(() => {
    const element = floorView.current;
    if (!element) return;
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !(event.target as HTMLElement).closest('input, textarea, select')) { event.preventDefault(); undo(); }
    }
    element.addEventListener('keydown', handleKeyDown);
    return () => element.removeEventListener('keydown', handleKeyDown);
  });

  if (!zones.length) return <p className="panel p-5">Chưa có khu vực. Hãy tạo khu vực trước khi bố trí sơ đồ.</p>;
  if (planQuery.isPending) return <p className="panel p-5">Đang tải sơ đồ…</p>;
  if (planQuery.isError) return <div className="panel p-5" role="alert">Không tải được sơ đồ: {planQuery.error.message} <Button variant="secondary" onClick={() => void planQuery.refetch()}>Thử lại</Button></div>;
  return <div ref={floorView} className={`floor-view ${editing ? 'floor-view-editing' : ''}`} role="region" aria-label="Sơ đồ bàn và phòng">
    <div className="floor-toolbar">
      <div className="floor-location"><span className="floor-location-icon"><Layers3 size={19} /></span><label><span>Tầng / khu vực</span><select aria-label="Tầng hoặc khu vực trên sơ đồ" value={activeZone} onChange={(event) => changeZone(event.target.value)}>{zones.map((item) => <option key={item.id} value={item.id}>{item.name} · {resources.filter((resource) => resource.zone === item.id).length} bàn/phòng</option>)}</select></label><ChevronDown size={15} /></div>
      <div className="floor-toolbar-actions">{editing ? <><span className="floor-draft-indicator"><i />{dirty ? 'Thay đổi chưa lưu' : 'Chế độ bố trí'}</span><Button variant="ghost" disabled={persist.isPending} onClick={() => dirty ? setPending({ kind: 'cancel' }) : exitEditing()}><X size={15} /> Hủy</Button><Button onClick={save} disabled={persist.isPending || collisions.size > 0 || (!dirty && !!saved)}><Save size={15} /> Lưu sơ đồ</Button></> : <><span className="floor-save-label">{saved ? <>Đã lưu {new Date(saved.updatedAt).toLocaleDateString('vi-VN')}</> : 'Chưa có sơ đồ'}</span>{canEdit && saved && <Button variant="ghost" onClick={() => { setError(''); setDeleteOpen(true); }}><Trash2 size={16} /> Xóa sơ đồ</Button>}{canEdit && <Button variant="secondary" onClick={beginEditing}><Grip size={16} /> Tự bố trí</Button>}</>}</div>
    </div>
    <div className="floor-workspace">
      <div className="floor-main">
        <div className="floor-map-heading"><div><span className="eyebrow">{branchName}</span><h2><MapPin size={16} />{zoneName}</h2></div><div className="floor-zoom"><button aria-label="Thu nhỏ sơ đồ" disabled={zoom <= .4} onClick={() => setZoom((value) => Math.max(.4, +(value - .1).toFixed(2)))}><Minus size={15} /></button><span>{Math.round(zoom * 100)}%</span><button aria-label="Phóng to sơ đồ" disabled={zoom >= 1.4} onClick={() => setZoom((value) => Math.min(1.4, +(value + .1).toFixed(2)))}><Plus size={15} /></button><button aria-label="Vừa khung sơ đồ" title="Vừa khung" onClick={fitView}><Expand size={16} /></button></div></div>
        <div ref={viewport} className="floor-viewport" aria-label={`Mặt bằng ${activeZone}`}>
          <div className="floor-scaled-frame" style={{ width: plan.width * zoom, height: plan.height * zoom }}>
            <div className={`floor-canvas ${editing ? 'floor-canvas-editing' : ''}`} style={{ width: plan.width, height: plan.height, transform: `scale(${zoom})` }} onDragOver={event => { if (editing) event.preventDefault(); }} onDrop={event => { if (!editing) return; event.preventDefault(); const id = event.dataTransfer.getData('application/x-mimp-resource'); if (!id || !unplaced.some(item => item.id === id)) return; const bounds = event.currentTarget.getBoundingClientRect(); addItem('LABEL', id, { x: (event.clientX - bounds.left) / zoom, y: (event.clientY - bounds.top) / zoom }); }}>
              <svg className="floor-grid" width={plan.width} height={plan.height} aria-hidden="true"><defs><pattern id="floor-grid-pattern" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#e6ece7" strokeWidth=".7" /></pattern></defs><rect width="100%" height="100%" fill="url(#floor-grid-pattern)" /></svg>
              {plan.items.map((item) => {
                const resource = item.kind === 'RESOURCE' ? areaResources.find((value) => value.id === item.resourceId) : undefined;
                if (item.kind === 'RESOURCE' && !resource) return null;
                const clock = resource ? sessionClocks[resource.id] : undefined;
                const status = resource ? displayStates[resource.id] ?? statusLabels[resource.status] : '';
                const Icon = resource ? resourceIcons[resource.type] : kindIcons[item.kind];
                const dimmed = !!resource && !matchingIds.has(resource.id) && !editing;
                const label = resource?.name ?? item.label;
                return <button type="button" key={item.id} disabled={!editing && (!resource || dimmed)} className={`floor-object floor-object-${item.kind.toLowerCase()} ${item.kind !== 'RESOURCE' && item.width < item.height ? 'floor-object-vertical' : ''} ${resource ? `floor-resource floor-resource-${resource.status.toLowerCase()} floor-resource-${resource.type.toLowerCase()}` : ''} ${item.shape === 'ROUND' ? 'floor-round' : ''} ${selected?.id === item.id ? 'floor-selected' : ''} ${dimmed ? 'floor-dimmed' : ''} ${collisions.has(item.id) && editing ? 'floor-collision' : ''}`} style={{ left: item.x, top: item.y, width: item.width, height: item.height, '--object-rotation': `${item.rotation}deg` } as CSSProperties} onPointerDown={(event) => startDrag(event, item)} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={(event) => { if (drag.current?.pointerId === event.pointerId) stopDrag(event); }} onClick={() => { if (editing) setSelectedId(item.id); else if (resource) onResourceSelect(resource.id); }} onKeyDown={(event) => itemKeys(event, item)} aria-label={`${label}${resource ? `, ${status}` : ''}${editing ? ', di chuyển bằng phím mũi tên' : ''}`} title={resource ? `${label} · ${status}${clock ? ` · ${clock}` : ''}` : label}>
                  {item.kind !== 'WALL' && <><Icon size={resource ? 20 : 19} strokeWidth={1.6} className="floor-object-icon" /><strong>{label}</strong>{resource && <span className="floor-resource-state"><i />{status}</span>}{clock && <small className="floor-object-time">{clock}</small>}{editing && <span className="floor-drag-mark"><Grip size={12} /></span>}</>}
                </button>;
              })}
            </div>
          </div>
        </div>
        <div className="floor-status-legend">{Object.entries(statusLabels).map(([value, label]) => <span key={value}><i className={`floor-dot-${value.toLowerCase()}`} />{label}<strong>{areaResources.filter((resource) => resource.status === value).length}</strong></span>)}</div>
        <div className="floor-hint"><Info size={15} /><p>{editing ? 'Kéo để di chuyển, dùng phím mũi tên để căn vị trí. Shift + mũi tên di chuyển nhỏ; Ctrl + Z hoàn tác. Lưu trước khi rời màn hình.' : 'Bấm vào bàn/phòng để phục vụ. Khi lọc, những bàn/phòng khác được làm mờ để giữ nguyên vị trí trên mặt bằng.'}</p></div>
        {!saved && !editing && <div className="floor-suggestion-note"><span>Khu vực này chưa có sơ đồ.</span>{canEdit && <button onClick={beginEditing}>Bố trí ngay <ArrowUpRight size={14} /></button>}</div>}
        {(error || (editing && collisions.size > 0)) && <div className="floor-error" role="alert">{error || `${collisions.size} bàn/phòng đang chồng nhau. Di chuyển các ô viền đỏ trước khi lưu.`}</div>}
        {!editing && unplaced.length > 0 && <div className="floor-unplaced-notice"><Info size={16} /><span>{unplaced.length} bàn/phòng chưa có vị trí trong khu vực này.</span>{canEdit && <button onClick={beginEditing}>Bố trí thêm</button>}</div>}
      </div>
      {editing && <aside className="floor-inspector" aria-label="Công cụ bố trí mặt bằng">
        <div className="floor-inspector-heading"><span><MousePointer2 size={17} />Bố trí mặt bằng</span><button className="icon-button" aria-label="Hoàn tác bố trí" title="Hoàn tác · Ctrl + Z" disabled={!history.length} onClick={undo}><Undo2 size={16} /></button></div>
        <section className="floor-inspector-section"><h3>Thêm mốc nhận diện</h3><div className="floor-fixture-tools">{(['WALL', 'ENTRANCE', 'COUNTER', 'STAIRS', 'RESTROOM', 'LABEL'] as const).map((kind) => { const Icon = kindIcons[kind]; return <button key={kind} onClick={() => addItem(kind)}><Icon size={16} /><span>{floorKindLabels[kind]}</span><Plus size={12} /></button>; })}</div></section>
        <section className="floor-inspector-section"><h3>Chưa bố trí <span>{unplaced.length}</span></h3>{unplaced.length ? <div className="floor-unplaced-list">{unplaced.map((resource) => <button key={resource.id} draggable onDragStart={event => event.dataTransfer.setData('application/x-mimp-resource', resource.id)} onClick={() => addItem('LABEL', resource.id)}><Armchair size={16} /><span>{resource.name}</span><Plus size={14} /></button>)}</div> : <p className="floor-inspector-caption"><Check size={14} />Tất cả bàn/phòng đã có vị trí.</p>}</section>
        <section className="floor-inspector-section"><h3>Đối tượng đang chọn</h3>{selected ? <div className="floor-properties"><div className="floor-selected-name"><strong>{selectedResource?.name ?? floorKindLabels[selected.kind]}</strong><Badge tone="neutral">{selected.kind === 'RESOURCE' ? 'Tài nguyên' : 'Mốc vị trí'}</Badge></div>{selected.kind !== 'RESOURCE' && <label className="field"><span>Tên hiển thị</span><input className="input" maxLength={60} value={selected.label} onChange={(event) => changeItem(selected.id, { label: event.target.value })} /></label>}<div className="form-grid"><label className="field"><span>Rộng</span><input key={`${selected.id}-w-${selected.width}`} aria-label="Chiều rộng đối tượng" className="input" type="number" min={selected.kind === 'RESOURCE' ? 80 : 10} max={plan.width} step={10} defaultValue={selected.width} onBlur={(event) => { if (!resizeSelected('width', Number(event.target.value))) event.target.value = String(selected.width); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label><label className="field"><span>Cao</span><input key={`${selected.id}-h-${selected.height}`} aria-label="Chiều cao đối tượng" className="input" type="number" min={selected.kind === 'RESOURCE' ? 70 : 10} max={plan.height} step={10} defaultValue={selected.height} onBlur={(event) => { if (!resizeSelected('height', Number(event.target.value))) event.target.value = String(selected.height); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label></div>{selected.kind === 'RESOURCE' && <label className="field"><span>Hình dáng</span><select className="select" value={selected.shape} onChange={(event) => { const shape = event.target.value as FloorPlanItem['shape']; const size = Math.max(selected.width, selected.height); changeItem(selected.id, moveOnFloor({ ...selected, shape, ...(shape === 'ROUND' ? { width: size, height: size } : {}) }, selected.x, selected.y, plan)); }}><option value="RECT">Chữ nhật</option><option value="ROUND">Tròn</option></select></label>}<div className="floor-property-actions"><Button variant="secondary" size="sm" onClick={rotateSelected}><RotateCw size={14} />Xoay 90°</Button><Button variant="danger" size="sm" onClick={removeSelected}><Trash2 size={14} />{selected.kind === 'RESOURCE' ? 'Gỡ vị trí' : 'Xóa mốc'}</Button></div><p className="floor-inspector-caption">{selected.kind === 'RESOURCE' ? 'Gỡ vị trí chỉ đưa bàn/phòng về danh sách chưa bố trí, không xóa tài nguyên.' : `Vị trí ${Math.round(selected.x)}, ${Math.round(selected.y)} · Xoay ${selected.rotation}°`}</p></div> : <div className="floor-nothing-selected"><MousePointer2 size={23} /><p>Chọn một bàn/phòng hoặc mốc trên sơ đồ để điều chỉnh.</p></div>}</section>
        <div className="floor-inspector-bottom"><span>Thao tác chỉ thay đổi bản nháp.</span></div>
      </aside>}
    </div>
    {pending && <Modal title={pending.kind === 'suggest' ? 'Tạo lại bố trí gợi ý?' : 'Bỏ thay đổi chưa lưu?'} description={pending.kind === 'suggest' ? 'Sắp xếp lại bàn/phòng và các mốc theo bố trí khởi đầu. Bạn vẫn cần lưu để áp dụng.' : 'Các thay đổi vị trí trong bản nháp sẽ bị bỏ. Sơ đồ đã lưu vẫn được giữ nguyên.'} onClose={() => setPending(null)}><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPending(null)}>Tiếp tục chỉnh sửa</Button><Button variant={pending.kind === 'suggest' ? 'primary' : 'danger'} onClick={confirmPending}>{pending.kind === 'suggest' ? 'Tạo bản gợi ý' : 'Bỏ thay đổi'}</Button></div></Modal>}
    {deleteOpen && <Modal title="Xóa sơ đồ?" description="Chỉ xóa bố trí của khu vực. Bàn/phòng, đơn hàng và phiên vẫn được giữ." closeOnBackdrop={false} onClose={() => { if (!removePlan.isPending) setDeleteOpen(false); }}><div className="stack">{removePlan.isError && <p role="alert">{removePlan.error.message}</p>}<div className="flex justify-end gap-2"><Button variant="secondary" disabled={removePlan.isPending} onClick={() => setDeleteOpen(false)}>Hủy</Button><Button variant="danger" disabled={removePlan.isPending} onClick={() => removePlan.mutate()}>Xóa sơ đồ</Button></div></div></Modal>}
  </div>;
}
