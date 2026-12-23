import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dimensions, Furniture, Opening, RoomLabel, Stairs, Walls } from "../planner/PlanDrawing";
import { Segmented, Slider, dollars, number } from "../ui/controls";
import { judgeBudget, judgeWideRange } from "../planner/costEstimate";
import { SETBACKS } from "../planner/planGenerator";
import { alongX } from "../house/walls";
import { CATALOG } from "../house/furniture";
import { useProject } from "../hooks/useProjectStore";
import {
  OPENINGS, ROOM_TYPES, addFloor, addItem, addOpening, addRoom, checks, ensureDoor, itemType, moveItem, moveOpening, moveRoom, moveWall,
  openingAt, overlapping, reframe, refurnish, remove, settle, splitRoom, turnItem,
} from "./planOps";
import { priceBuild } from "../project/build";
import { saveDxf } from "./saveDxf";
import { useSavedPlan } from "./useSavedPlan";
import "./editor.css";

const HouseScene = lazy(() => import("../house/HouseScene"));
const SIDES = ["left", "right", "top", "bottom"];
const feet = (v) => `${Math.floor(v + 0.02)}′${Math.round((v % 1) * 12) % 12 ? ` ${Math.round((v % 1) * 12) % 12}″` : ""}`;

function Icon({ d }) { return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>; }
const ICONS = { undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", redo: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3", plus: "M12 5v14M5 12h14", minus: "M5 12h14", fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" };

/** Number field that accepts loose typing and applies on Enter or blur. */
function Feet({ label, value, onChange, min = 1, max = 80 }) {
  const [text, setText] = useState(null);
  const apply = () => { const v = parseFloat(text); setText(null); if (Number.isFinite(v) && Math.abs(v - value) > 0.01) onChange(Math.min(max, Math.max(min, v))); };
  return (
    <label className="feet"><span>{label}</span>
      <span><input inputMode="decimal" value={text ?? String(Math.round(value * 100) / 100)} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => text != null && apply()} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /> ft</span>
    </label>
  );
}

function Palette({ tool, setTool, onRoom, onNote }) {
  const [tab, setTab] = useState("rooms");
  const groups = useMemo(() => { const out = {}; Object.entries(CATALOG).forEach(([type, c]) => (out[c.group] ||= []).push([type, c.label])); return Object.entries(out); }, []);
  const pick = (next) => setTool(tool && tool.type === next.type && tool.add === next.add ? null : next);
  return (
    <aside className="ed-palette" aria-label="Add to plan">
      <Segmented hideLabel label="What to add" value={tab} onChange={(t) => { setTab(t); setTool(null); }} options={[{ value: "rooms", label: "Rooms" }, { value: "openings", label: "Doors" }, { value: "furniture", label: "Items" }]} />
      <div className="ed-list">
        {tab === "rooms" && Object.entries(ROOM_TYPES).map(([type, r]) => <button key={type} type="button" onClick={() => onRoom(type)}>{r.label}</button>)}
        {tab === "openings" && Object.entries(OPENINGS).map(([type, o]) => <button key={type} type="button" aria-pressed={tool?.type === type} onClick={() => pick({ add: "opening", type })}>{o.label}</button>)}
        {tab === "furniture" && <>{groups.map(([name, list]) => <div key={name}><h3>{name}</h3>{list.map(([type, label]) => <button key={type} type="button" aria-pressed={tool?.add === "item" && tool.type === type} onClick={() => pick({ add: "item", type })}>{label}</button>)}</div>)}<div><h3>Notes</h3><button type="button" onClick={onNote}>Text note</button></div></>}
      </div>
    </aside>
  );
}

function Inspector({ story, selection, act, canDelete }) {
  if (!selection) return null;
  const { kind, id } = selection;
  if (kind === "room") {
    const r = story.rooms.find((q) => q.id === id);
    if (!r) return null;
    const size = (key, v) => act((s) => moveWall(s, id, key === "w" ? "right" : "bottom", v - r[key]));
    return (
      <section className="ed-inspector" aria-label="Selected room">
        <input className="text-input" aria-label="Room name" value={r.label} maxLength={32} onChange={(e) => act((s) => ({ ...s, rooms: s.rooms.map((q) => (q.id === id ? { ...q, label: e.target.value } : q)) }), "name")} />
        <select className="select" aria-label="Room type" value={r.type} onChange={(e) => act((s) => { const next = { ...s, rooms: s.rooms.map((q) => (q.id === id ? { ...q, type: e.target.value, kind: undefined, label: q.label === (ROOM_TYPES[q.type]?.label) ? ROOM_TYPES[e.target.value].label : q.label } : q)) }; return refurnish(next, id); })}>{Object.entries(ROOM_TYPES).map(([t, v]) => <option key={t} value={t}>{v.label}</option>)}</select>
        <div className="ed-sizes"><Feet label="Width" value={r.w} min={3} onChange={(v) => size("w", v)} /><Feet label="Depth" value={r.h} min={3} onChange={(v) => size("h", v)} /></div>
        <p className="note">{number(r.w * r.h)} sq ft</p>
        <div className="ed-actions"><button type="button" onClick={() => act((s) => splitRoom(s, id)?.story || s)}>Split</button><button type="button" onClick={() => act((s) => refurnish(s, id))}>Furnish</button><button type="button" className="is-danger" disabled={!canDelete} onClick={() => act((s) => remove(s, selection))}>Delete</button></div>
      </section>
    );
  }
  if (kind === "opening") {
    const o = [...story.doors, ...story.windows].find((q) => q.id === id);
    if (!o) return null;
    const window = story.windows.includes(o), set = (change) => act((s) => settle({ ...s, doors: s.doors.map((q) => (q.id === id ? { ...q, ...change } : q)), windows: s.windows.map((q) => (q.id === id ? { ...q, ...change } : q)) }));
    return (
      <section className="ed-inspector" aria-label="Selected opening">
        <strong>{window ? "Window" : o.isGarageDoor ? "Garage door" : o.isFrontDoor ? "Front door" : o.glass ? "Patio door" : o.open ? "Wide opening" : "Door"}</strong>
        <div className="ed-sizes"><Feet label="Width" value={o.width} min={1.5} max={18} onChange={(width) => set({ width })} />{window && <Feet label="Height" value={o.height} max={7} onChange={(height) => set({ height, sillHeight: Math.min(o.sillHeight, 8.4 - height) })} />}{window && <Feet label="Sill" value={o.sillHeight} min={0.3} max={6} onChange={(sillHeight) => set({ sillHeight: Math.min(sillHeight, 8.4 - o.height) })} />}</div>
        <div className="ed-actions">
          {!window && !o.isGarageDoor && !o.isFrontDoor && (o.isExterior ? <button type="button" onClick={() => act((s) => ({ ...s, doors: s.doors.map((q) => ({ ...q, isFrontDoor: q.id === id, glass: q.id === id ? false : q.glass })) }))}>Make front door</button> : <button type="button" onClick={() => set(o.open ? { open: false, width: 2.8, height: 6.9 } : { open: true, width: 6, height: 7.4 })}>{o.open ? "Add a door" : "Make it open"}</button>)}
          <button type="button" className="is-danger" onClick={() => act((s) => remove(s, selection))}>Delete</button>
        </div>
      </section>
    );
  }
  const it = story.placed_items.find((q) => q.id === id);
  if (!it) return null;
  const set = (fn) => act((s) => ({ ...s, placed_items: s.placed_items.map((q) => (q.id === id ? fn(q) : q)) }), it.type === "note" ? "name" : undefined);
  return (
    <section className="ed-inspector" aria-label="Selected item">
      {it.type === "note" ? <input className="text-input" aria-label="Note" autoFocus value={it.text || ""} placeholder="Write a note" maxLength={60} onChange={(e) => set((q) => ({ ...q, text: e.target.value }))} /> : <strong>{CATALOG[itemType(it)]?.label || it.label || "Item"}</strong>}
      {it.type !== "note" && <div className="ed-sizes"><Feet label="Width" value={it.w} max={30} onChange={(w) => set((q) => ({ ...q, w }))} /><Feet label="Depth" value={it.h} max={30} onChange={(h) => set((q) => ({ ...q, h }))} /></div>}
      <div className="ed-actions">
        {it.type !== "note" && <button type="button" onClick={() => set(turnItem)}>Turn</button>}
        {it.type !== "note" && <button type="button" onClick={() => act((s) => ({ ...s, placed_items: [...s.placed_items, { ...it, id: `${it.id}-${Date.now().toString(36)}`, x: it.x + 1, y: it.y + 1 }] }))}>Copy</button>}
        <button type="button" className="is-danger" onClick={() => act((s) => remove(s, selection))}>Delete</button>
      </div>
    </section>
  );
}

/** The drawing you edit. Coordinates are plan feet, with the street at the bottom. */
function Board({ story, below, selection, select, tool, setTool, commit, flash, zoom, setZoom }) {
  const svg = useRef(null), drag = useRef(null), latest = useRef(null), [draft, showDraft] = useState(null), [ghost, setGhost] = useState(null), [size, setSize] = useState({ w: 800, h: 600 });
  // Kept in a ref as well, because a quick drop can arrive before React has drawn the last move.
  const setDraft = (d) => { latest.current = d; showDraft(d); };
  const shown = draft?.story || story, depth = story.depth, Y = useCallback((y) => depth - y, [depth]);
  useEffect(() => { const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); watch.observe(svg.current); return () => watch.disconnect(); }, []);

  const pad = 8, fit = Math.min(size.w / (story.width + pad * 2), size.h / (depth + pad * 2)) || 1, k = fit * zoom.z, view = { w: size.w / k, h: size.h / k };
  const box = { x: story.width / 2 + zoom.x - view.w / 2, y: depth / 2 + zoom.y - view.h / 2 };
  const s = Math.max(1, Math.max(story.width, depth * 1.35) / 62) / Math.max(1, Math.sqrt(zoom.z));
  const toPlan = (e) => { const b = svg.current.getBoundingClientRect(); return { x: box.x + (e.clientX - b.left) / k, y: depth - (box.y + (e.clientY - b.top) / k) }; };

  useEffect(() => {
    const el = svg.current;
    const wheel = (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 40 && !e.deltaX) setZoom((q) => ({ ...q, z: Math.min(6, Math.max(0.5, q.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)))) })); else setZoom((q) => ({ ...q, x: q.x + e.deltaX / k, y: q.y + e.deltaY / k })); };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, [k, setZoom]);

  const begin = (e, what) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = toPlan(e);
    if (tool) {
      if (tool.add === "opening") { const o = openingAt(story, tool.type, p.x, p.y); if (!o) { flash(OPENINGS[tool.type].outside ? "Pick a clear spot on an outside wall." : "Pick a clear spot on a wall."); return; } const r = addOpening(story, o); commit(r.story); select({ kind: "opening", id: r.id }); }
      else { const r = addItem(story, tool.type, p.x, p.y); commit(r.story); select({ kind: "item", id: r.id }); }
      if (!e.shiftKey) { setTool(null); setGhost(null); }
      return;
    }
    svg.current.setPointerCapture(e.pointerId);
    drag.current = { ...what, from: p, screen: [e.clientX, e.clientY], zoom, moved: false };
    if (what.kind !== "pan" && what.kind !== "wall") select({ kind: what.kind, id: what.id });
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) { if (tool) { const p = toPlan(e); setGhost(tool.add === "opening" ? { o: openingAt(story, tool.type, p.x, p.y) } : { it: { ...CATALOG[tool.type], type: tool.type, h: CATALOG[tool.type].d, x: p.x - CATALOG[tool.type].w / 2, y: p.y - CATALOG[tool.type].d / 2, face: "top" } }); } return; }
    if (!d.moved && Math.hypot(e.clientX - d.screen[0], e.clientY - d.screen[1]) < 4) return;
    d.moved = true;
    if (d.kind === "pan") { setZoom({ ...d.zoom, x: d.zoom.x - (e.clientX - d.screen[0]) / k, y: d.zoom.y - (e.clientY - d.screen[1]) / k }); return; }
    const p = toPlan(e), dx = p.x - d.from.x, dy = p.y - d.from.y;
    const next = d.kind === "room" ? moveRoom(story, d.id, dx, dy) : d.kind === "wall" ? moveWall(story, d.id, d.side, d.side === "left" || d.side === "right" ? dx : dy) : d.kind === "opening" ? moveOpening(story, d.id, p.x, p.y) : moveItem(story, d.id, dx, dy);
    setDraft({ story: next, bad: d.kind === "room" && overlapping(next.rooms) });
  };
  const end = () => {
    const d = drag.current, draft = latest.current; drag.current = null;
    if (!d) return;
    if (d.kind === "pan" && !d.moved) select(null);
    if (draft) {
      if (draft.bad) flash("That spot overlaps another room, so it went back.");
      else if (d.kind === "room") { let next = settle(draft.story); next = ensureDoor(next, d.id); commit(next); }
      else commit(d.kind === "wall" ? settle(draft.story) : draft.story);
      setDraft(null);
    }
  };

  const room = selection?.kind === "room" && shown.rooms.find((r) => r.id === selection.id);
  const opening = selection?.kind === "opening" && [...shown.doors, ...shown.windows.map((w) => ({ ...w, type: "window" }))].find((o) => o.id === selection.id);
  const item = selection?.kind === "item" && shown.placed_items.find((i) => i.id === selection.id);
  const grab = 14 / k, edge = (side) => side === "left" || side === "right" ? { x1: side === "left" ? room.x : room.x + room.w, x2: side === "left" ? room.x : room.x + room.w, y1: Y(room.y + 0.6), y2: Y(room.y + room.h - 0.6) } : { x1: room.x + 0.6, x2: room.x + room.w - 0.6, y1: Y(side === "top" ? room.y : room.y + room.h), y2: Y(side === "top" ? room.y : room.y + room.h) };
  const wide = 18 / k;
  const x0 = Math.min(...shown.rooms.map((r) => r.x)), x1 = Math.max(...shown.rooms.map((r) => r.x + r.w)), y0 = Math.min(...shown.rooms.map((r) => r.y)), y1 = Math.max(...shown.rooms.map((r) => r.y + r.h));

  return (
    <svg ref={svg} className={`plan ed-board ${tool ? "is-adding" : ""}`} viewBox={`${box.x} ${box.y} ${view.w} ${view.h}`} role="application" aria-label="Floor plan. Drag rooms, walls, doors and furniture to change them."
      onPointerDown={(e) => begin(e, { kind: "pan" })} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { drag.current = null; setDraft(null); }} onPointerLeave={() => setGhost(null)}>
      <defs><pattern id="ed-grid" width="5" height="5" patternUnits="userSpaceOnUse" y={depth % 5}><path d="M5 0H0V5" className="ed-grid" strokeWidth={1 / k} /></pattern></defs>
      <rect x={box.x} y={box.y} width={view.w} height={view.h} fill="url(#ed-grid)" />
      {below && below.rooms.map((r) => <rect key={r.id} x={r.x} y={Y(r.y + r.h)} width={r.w} height={r.h} className="ed-below" />)}
      {shown.rooms.map((r) => <rect key={r.id} x={r.x} y={Y(r.y + r.h)} width={r.w} height={r.h} className={`plan-room ed-room ${r.type === "garage" ? "is-service" : ""}`} data-on={selection?.id === r.id || undefined} data-bad={(draft?.bad && selection?.id === r.id) || undefined} onPointerDown={(e) => begin(e, { kind: "room", id: r.id })} />)}
      {shown.placed_items.map((it) => <g key={it.id} className="ed-item" onPointerDown={(e) => begin(e, { kind: "item", id: it.id })}><Furniture it={it} Y={Y} /><rect x={it.x} y={Y(it.y + it.h)} width={it.w} height={it.h} fill="transparent" /></g>)}
      <g pointerEvents="none">{shown.rooms.filter((r) => r.type === "stair").map((r) => <Stairs key={r.id} r={r} Y={Y} />)}<Walls rooms={shown.rooms} Y={Y} /></g>
      {[...shown.doors, ...shown.windows.map((w) => ({ ...w, type: "window" }))].map((o) => <g key={o.id} className="ed-opening" onPointerDown={(e) => begin(e, { kind: "opening", id: o.id })}><Opening o={o} Y={Y} wide={Math.max(wide, 1)} /></g>)}
      {shown.rooms.map((r) => <RoomLabel key={r.id} r={r} Y={Y} scale={s} size={selection?.id !== r.id} />)}
      <Dimensions width={x1 - x0} depth={y1 - y0} x={x0} top={Y(y1)} street={depth} s={s} />
      {room && (
        <g className="ed-selected">
          <rect x={room.x} y={Y(room.y + room.h)} width={room.w} height={room.h} strokeWidth={2 / k} data-bad={draft?.bad || undefined} pointerEvents="none" />
          {!tool && SIDES.map((side) => <g key={side} className={`ed-wall is-${side}`} onPointerDown={(e) => begin(e, { kind: "wall", id: room.id, side })}><line {...edge(side)} strokeWidth={grab} className="plan-hit" /><rect {...(() => { const q = edge(side), cx = (q.x1 + q.x2) / 2, cy = (q.y1 + q.y2) / 2, v = side === "left" || side === "right", a = 22 / k, b = 7 / k; return { x: cx - (v ? b : a) / 2, y: cy - (v ? a : b) / 2, width: v ? b : a, height: v ? a : b, rx: b / 2 }; })()} strokeWidth={1.5 / k} /></g>)}
          <g className="ed-tag" pointerEvents="none"><text x={room.x + room.w / 2} y={Y(room.y) - 9 / k} fontSize={12 / k}>{feet(room.w)}</text><text x={room.x + 9 / k} y={Y(room.y + room.h / 2)} fontSize={12 / k} transform={`rotate(-90 ${room.x + 11 / k} ${Y(room.y + room.h / 2)})`}>{feet(room.h)}</text></g>
        </g>
      )}
      {opening && <g className="ed-selected" pointerEvents="none"><rect {...(alongX(opening) ? { x: opening.x - opening.width / 2, y: Y(opening.y) - 0.7, width: opening.width, height: 1.4 } : { x: opening.x - 0.7, y: Y(opening.y) - opening.width / 2, width: 1.4, height: opening.width })} rx={0.25} strokeWidth={2 / k} /></g>}
      {item && <g className="ed-selected" pointerEvents="none"><rect x={item.x - 0.15} y={Y(item.y + item.h) - 0.15} width={item.w + 0.3} height={item.h + 0.3} rx={0.25} strokeWidth={2 / k} /></g>}
      {ghost?.o && <g className="ed-ghost" pointerEvents="none"><Opening o={ghost.o} Y={Y} /></g>}
      {ghost?.it && <g className="ed-ghost" pointerEvents="none"><Furniture it={ghost.it} Y={Y} /></g>}
    </svg>
  );
}

function Cost({ stories, params, saveParams }) {
  const { sqft, commercial, range } = priceBuild(stories, params), budget = params.budget?.max || 0, verdict = commercial ? judgeWideRange(budget, range) : judgeBudget(budget, range);
  return (
    <section className="ed-cost" aria-label="Estimate">
      <div><p className="note">{number(sqft)} sq ft</p><p className="ed-price" aria-live="polite">{dollars(range.low)} <span>to</span> {dollars(range.high)}</p>{budget > 0 && <p data-tone={verdict.tone} className="verdict">{verdict.label}</p>}</div>
      <Slider label="Budget" value={budget || range.mid} min={100000} max={commercial ? 3000000 : 900000} step={5000} format={dollars} onChange={(v) => saveParams({ budget: { min: v, max: v } })} />
    </section>
  );
}

export default function Editor() {
  const { stories, save, saved, params, saveParams } = useSavedPlan(), { projectName } = useProject(), navigate = useNavigate();
  const [floor, setFloor] = useState(0), [selection, select] = useState(null), [tool, setTool] = useState(null), [zoom, setZoom] = useState({ z: 1, x: 0, y: 0 }), [message, setMessage] = useState(null);
  const past = useRef([]), future = useRef([]), last = useRef(null), [, redraw] = useState(0);
  const level = Math.min(floor, (stories?.length || 1) - 1), story = stories?.[level];
  const flash = useCallback((text) => setMessage({ text, at: Date.now() }), []);
  useEffect(() => { if (!message) return undefined; const t = setTimeout(() => setMessage(null), 3200); return () => clearTimeout(t); }, [message]);

  /** Every change goes through here, so every change can be undone. Typing counts as one change. */
  const apply = useCallback((next, group) => { if (!(group && last.current === group)) { past.current = [...past.current.slice(-59), stories]; } last.current = group || null; future.current = []; save(next); }, [stories, save]);
  const commit = useCallback((next, group) => { if (next === story) return; const all = stories.map((s, i) => (i === level ? next : s)); apply(group ? all : reframe(all), group); }, [stories, story, level, apply]);
  const act = useCallback((fn, group) => commit(fn(story), group && `${group}:${selection?.id}`), [commit, story, selection]);
  const step = useCallback((from, to) => { if (!from.current.length) return; to.current = [...to.current, stories]; const next = from.current[from.current.length - 1]; from.current = from.current.slice(0, -1); last.current = null; save(next); redraw((v) => v + 1); }, [stories, save]);
  const undo = useCallback(() => step(past, future), [step]), redo = useCallback(() => step(future, past), [step]);

  useEffect(() => {
    if (!story) return undefined;
    const key = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); (e.shiftKey ? redo : undo)(); return; }
      if (e.key === "Escape") { setTool(null); select(null); return; }
      if (!selection || e.metaKey || e.ctrlKey) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (selection.kind === "room" && story.rooms.length < 2) return; act((s) => remove(s, selection)); select(null); return; }
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (by && selection.kind === "item") { e.preventDefault(); act((s) => ({ ...s, placed_items: s.placed_items.map((q) => (q.id === selection.id ? { ...q, x: q.x + by[0] * 0.25, y: q.y + by[1] * 0.25 } : q)) }), "nudge"); }
      if (e.key.toLowerCase() === "r" && selection.kind === "item") act((s) => ({ ...s, placed_items: s.placed_items.map((q) => (q.id === selection.id ? turnItem(q) : q)) }));
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [story, selection, act, undo, redo]);

  const model = useDeferredValue(useMemo(() => ({ stories }), [stories])), problems = useMemo(() => (stories ? checks(stories) : []), [stories]);
  if (!stories) return <div className="empty"><h2>No floor plan yet</h2><p>Start from a budget, then change anything you like.</p><button type="button" className="primary" onClick={() => navigate("/plan")}>New plan</button></div>;

  const grow = () => { const next = addFloor(stories); if (!next) { flash("Stairs need a living room or hall of at least 11 by 11 ft with space behind it."); return; } apply(next); setFloor(next.length - 1); select(null); };
  const lot = params.lot ? { ...params.lot, front: SETBACKS.front, fits: story.width <= params.lot.width - SETBACKS.side * 2 + 0.1 && story.depth <= params.lot.depth - SETBACKS.front - SETBACKS.rear + 0.1 } : undefined;

  return (
    <div className="editor">
      <Palette tool={tool} setTool={(t) => { setTool(t); if (t) select(null); }} onRoom={(type) => { const r = addRoom(story, type); commit(r.story); select({ kind: "room", id: r.id }); }} onNote={() => { const id = `note-${Date.now().toString(36)}`; commit({ ...story, placed_items: [...story.placed_items, { id, type: "note", text: "", x: story.width / 2 - 3, y: story.depth / 2 - 0.7, w: 6, h: 1.4 }] }); select({ kind: "item", id }); }} />
      <div className="ed-stage">
        <div className="ed-tools">
          <div>
            <button type="button" className="quiet" aria-label="Undo" title="Undo" disabled={!past.current.length} onClick={undo}><Icon d={ICONS.undo} /></button>
            <button type="button" className="quiet" aria-label="Redo" title="Redo" disabled={!future.current.length} onClick={redo}><Icon d={ICONS.redo} /></button>
          </div>
          <div className="ed-floors">
            {stories.length > 1 && <Segmented hideLabel label="Floor" value={level} onChange={(f) => { setFloor(f); select(null); }} options={stories.map((_, i) => ({ value: i, label: `Floor ${i + 1}` }))} />}
            {stories.length === 1 && !params.commercial && <button type="button" className="quiet" onClick={grow}>Add a floor</button>}
            {level > 0 && <button type="button" className="quiet" onClick={() => { apply(stories.slice(0, -1)); setFloor(0); select(null); }}>Remove floor</button>}
          </div>
          <div><span className="note" role="status">{saved ? "Saved" : "Saving"}</span><button type="button" className="quiet" onClick={() => saveDxf(stories, projectName)}>Export DXF</button></div>
        </div>
        <Board story={story} below={stories[level - 1]} selection={selection} select={select} tool={tool} setTool={setTool} commit={commit} flash={flash} zoom={zoom} setZoom={setZoom} />
        <div className="ed-zoom"><button type="button" aria-label="Zoom out" onClick={() => setZoom((q) => ({ ...q, z: Math.max(0.5, q.z / 1.3) }))}><Icon d={ICONS.minus} /></button><button type="button" aria-label="Fit plan" onClick={() => setZoom({ z: 1, x: 0, y: 0 })}><Icon d={ICONS.fit} /></button><button type="button" aria-label="Zoom in" onClick={() => setZoom((q) => ({ ...q, z: Math.min(6, q.z * 1.3) }))}><Icon d={ICONS.plus} /></button></div>
        {(message || tool) && <p key={message?.at || "tool"} className="ed-message" role="status">{message?.text || (tool.add === "opening" ? "Click a wall to place it." : "Click the plan to place it.")}</p>}
      </div>
      <aside className="ed-side" aria-label="Model and estimate">
        <div className="ed-model"><Suspense fallback={null}><HouseScene plan={model} lot={lot} roof={false} level={level} view="above" detail={false} label="3D view of your plan. Drag to turn it." /></Suspense><button type="button" className="ed-walk" onClick={() => navigate("/preview3d", { state: { walk: true } })}>Walk inside</button></div>
        <div className="ed-panel">
          <Inspector key={selection?.id} story={story} selection={selection} act={act} canDelete={story.rooms.length > 1} />
          <Cost stories={stories} params={params} saveParams={saveParams} />
          {problems.length > 0 && <section className="ed-checks" aria-label="Things to check"><h3>To check</h3><ul>{problems.slice(0, 5).map((p, i) => <li key={i}><button type="button" onClick={() => { setFloor(p.level); if (p.id) select({ kind: "room", id: p.id }); }}>{p.text}</button></li>)}</ul></section>}
        </div>
      </aside>
    </div>
  );
}
