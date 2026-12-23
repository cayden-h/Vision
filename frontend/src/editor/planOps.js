/** Changes to a floor plan. Every function returns a new story and leaves the old one alone. Units are feet. */
import { alongX, maximalRects, normaliseStory, wallPieces } from "../house/walls";
import { CATALOG, furnish, furnishRoom, itemType } from "../house/furniture";
import { interiorOpenings } from "../planner/planGenerator";

export const GRID = 0.5;
export const MIN_ROOM = 3;
const E = 0.02;
export const snap = (v, step = GRID) => Math.round(v / step) * step;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let n = 0;
export const newId = (kind) => `${kind}-${Date.now().toString(36)}${(n++).toString(36)}`;

export const ROOM_TYPES = {
  living: { label: "Living room", w: 16, h: 14 }, kitchen: { label: "Kitchen", w: 13, h: 12 }, dining: { label: "Dining room", w: 12, h: 11 },
  bedroom: { label: "Bedroom", w: 12, h: 12 }, bathroom: { label: "Bathroom", w: 9, h: 6 }, closet: { label: "Closet", w: 6, h: 6 },
  office: { label: "Office", w: 11, h: 11 }, laundry: { label: "Laundry", w: 7, h: 7 }, hallway: { label: "Hall", w: 10, h: 4 },
  entry: { label: "Entry", w: 7, h: 8 }, garage: { label: "Garage", w: 21, h: 21 }, stair: { label: "Stairs", w: 4, h: 13 },
};
/** Rooms that join their neighbours with a wide opening instead of a door. */
const SHARED = new Set(["living", "dining", "kitchen", "entry", "hallway"]);

const right = (r) => r.x + r.w, back = (r) => r.y + r.h;
const centreIn = (it, r) => it.x + it.w / 2 > r.x && it.x + it.w / 2 < right(r) && it.y + it.h / 2 > r.y && it.y + it.h / 2 < back(r);
const overlapOf = (a, b) => Math.min(Math.min(right(a), right(b)) - Math.max(a.x, b.x), Math.min(back(a), back(b)) - Math.max(a.y, b.y));
export const overlapping = (rooms) => rooms.some((a, i) => rooms.slice(i + 1).some((b) => overlapOf(a, b) > 0.05));
export const roomOf = (story, it) => story.rooms.find((r) => centreIn(it, r));
export const itemsIn = (story, room) => story.placed_items.filter((it) => centreIn(it, room));

/** Joins wall lines that are almost, but not quite, lined up. Otherwise they draw as one wall with a sliver behind it. */
export function weld(story) {
  const joiner = (values) => {
    const sorted = [...new Set(values)].sort((a, b) => a - b), groups = [];
    sorted.forEach((v) => { const g = groups[groups.length - 1]; if (g && v - g[0] < 0.4) g.push(v); else groups.push([v]); });
    const map = new Map(), lines = groups.map((g, i) => { const to = i === 0 ? g[0] : i === groups.length - 1 ? g[g.length - 1] : (g[0] + g[g.length - 1]) / 2; g.forEach((v) => map.set(v, to)); return { g, to }; });
    return { edge: (v) => map.get(v), near: (v) => lines.find(({ g }) => v > g[0] - 0.05 && v < g[g.length - 1] + 0.05)?.to ?? v };
  };
  const xs = joiner(story.rooms.flatMap((r) => [r.x, right(r)])), ys = joiner(story.rooms.flatMap((r) => [r.y, back(r)]));
  const rooms = story.rooms.map((r) => { const x = xs.edge(r.x), y = ys.edge(r.y); return { ...r, x, y, w: xs.edge(right(r)) - x, h: ys.edge(back(r)) - y }; });
  const open = (o) => (alongX(o) ? { ...o, y: ys.near(o.y) } : { ...o, x: xs.near(o.x) });
  return { ...story, rooms, doors: story.doors.map(open), windows: story.windows.map(open) };
}

/** Makes any saved or generated plan ready to edit and to draw in 3D. */
/** Floors that have rooms on them, or null when nothing is drawn yet. */
export function drawnFloors(stories, first) {
  const list = (stories?.length ? stories : first ? [first] : []).filter((s) => s?.rooms?.some((r) => (r.w ?? r.width) > 0.5 && (r.h ?? r.depth) > 0.5));
  return list.length ? list : null;
}

export function openPlan(stories, { furniture = true, style } = {}) {
  return reframe(stories.map((raw, i) => {
    const plain = normaliseStory({ ...raw, rooms: (raw.rooms || []).map((r) => ({ ...r })) }), s = raw.furnished ? plain : weld(plain);
    const withIds = (list, kind) => list.map((o) => ({ ...o, id: o.id || newId(kind) }));
    const items = (raw.placed_items || raw.placedItems || []).filter((it) => !it.isRoom && !["door", "window", "stair"].includes(it.type));
    const story = { ...s, id: raw.id || `floor-${i + 1}`, style: style || (raw.style === "Simple" ? "Ranch" : raw.style || "Ranch"), rooms: withIds(s.rooms, "room"), doors: withIds(s.doors, "door"), windows: withIds(s.windows, "window"), placed_items: withIds(items, "item") };
    if (!items.length && furniture && !raw.furnished) story.placed_items = furnish(story);
    story.furnished = true;
    return story;
  }));
}

export const livingArea = (stories) => Math.round(stories.flatMap((s) => s.rooms).filter((r) => r.type !== "garage" || r.kind === "shop").reduce((n, r) => n + r.w * r.h, 0));

/** Keeps every floor lined up when the plan grows past the left or street edge. */
export function reframe(stories) {
  const rooms = stories.flatMap((s) => s.rooms), dx = -Math.min(...rooms.map((r) => r.x)), dy = -Math.min(...rooms.map((r) => r.y));
  const width = Math.max(...rooms.map(right)) + dx, depth = Math.max(...rooms.map(back)) + dy;
  const move = (o) => ({ ...o, x: o.x + dx, y: o.y + dy });
  return stories.map((s) => ({ ...s, rooms: s.rooms.map(move), doors: s.doors.map(move), windows: s.windows.map(move), placed_items: s.placed_items.map(move), width, depth, stories: stories.length, totalSF: Math.round(s.rooms.reduce((a, r) => a + r.w * r.h, 0)) }));
}

const spot = (o) => (alongX(o) ? { at: o.y, c: o.x } : { at: o.x, c: o.y });
const pieceSide = (p) => (p.axis === "h" ? (p.high ? "top" : "bottom") : p.high ? "left" : "right");

/** Puts an opening on a wall piece, kept clear of the corners. Null when it cannot fit. */
function onPiece(o, p, c) {
  const room = p.b - p.a - 0.6;
  if (room < 1.4) return null;
  const width = Math.min(o.width, room), at = clamp(c, p.a + 0.3 + width / 2, p.b - 0.3 - width / 2);
  const side = p.exterior ? pieceSide(p) : alongX(o) === (p.axis === "h") ? o.side : pieceSide(p);
  return { ...o, width, side, isExterior: p.exterior, ...(p.axis === "h" ? { x: at, y: p.at } : { x: p.at, y: at }) };
}

/** After walls move, keeps doors and windows on a wall and drops any whose wall is gone. */
export function settle(loose) {
  const story = weld(loose);
  const pieces = wallPieces(story.rooms);
  const fit = (o, window) => {
    const { at, c } = spot(o), axis = alongX(o) ? "h" : "v";
    const near = pieces.filter((p) => p.axis === axis && Math.abs(p.at - at) < 0.3 && c > p.a - 0.5 && c < p.b + 0.5 && (!window || p.exterior));
    near.sort((p, q) => (q.exterior === o.isExterior) - (p.exterior === o.isExterior) || Math.max(p.a - c, c - p.b) - Math.max(q.a - c, c - q.b));
    const p = near[0];
    if (!p || (!window && o.isGarageDoor && !p.exterior)) return null;
    const out = onPiece(o, p, c);
    if (out && !p.exterior) { delete out.isFrontDoor; out.glass = false; } else if (out) out.open = false;
    return out;
  };
  return ({ ...story, doors: story.doors.map((d) => fit(d, false)).filter(Boolean), windows: story.windows.map((w) => fit(w, true)).filter(Boolean) });
}

/** Gives a room a way in when it has none. */
export function ensureDoor(story, roomId) {
  const room = story.rooms.find((r) => r.id === roomId);
  if (!room || hasDoor(story, room)) return story;
  const wanted = interiorOpenings(story.rooms).filter((d) => touches(room, d));
  if (wanted.length) return clearDoorways({ ...story, doors: [...story.doors, ...wanted.map((d) => ({ ...d, id: newId("door"), height: 6.9 }))] }, wanted);
  const wall = wallPieces(story.rooms).filter((p) => p.low && p.high && (p.low === room || p.high === room)).sort((a, b) => b.b - b.a - a.b + a.a)[0];
  const door = wall && onPiece({ id: newId("door"), type: "door", width: 2.8, height: 6.9, isExterior: false, side: pieceSide(wall) }, wall, (wall.a + wall.b) / 2);
  return door ? clearDoorways({ ...story, doors: [...story.doors, door] }, [door]) : story;
}
/** Takes away furniture that would stand in front of a new door. */
function clearDoorways(story, doors) {
  const zones = doors.map((d) => (alongX(d) ? { x: d.x - d.width / 2, y: d.y - 2, w: d.width, h: 4 } : { x: d.x - 2, y: d.y - d.width / 2, w: 4, h: d.width }));
  return { ...story, placed_items: story.placed_items.filter((it) => it.type === "note" || CATALOG[itemType(it)]?.flat || !zones.some((z) => overlapOf(it, z) > 0.05)) };
}
const touches = (r, o) => (alongX(o) ? o.x > r.x - E && o.x < right(r) + E && (Math.abs(o.y - r.y) < 0.3 || Math.abs(o.y - back(r)) < 0.3) : o.y > r.y - E && o.y < back(r) + E && (Math.abs(o.x - r.x) < 0.3 || Math.abs(o.x - right(r)) < 0.3));
const hasDoor = (story, r) => story.doors.some((d) => touches(r, d));

/** Moves a whole room with its furniture and outside openings, pulling toward edges it nearly lines up with. */
export function moveRoom(story, id, dx, dy) {
  const room = story.rooms.find((r) => r.id === id), others = story.rooms.filter((r) => r.id !== id);
  let x = snap(room.x + dx), y = snap(room.y + dy);
  const pull = (v, size, edges) => { let best = null; edges.forEach((e) => [e - v, e - v - size].forEach((d) => { if (Math.abs(d) < 0.9 && (!best || Math.abs(d) < Math.abs(best.d))) best = { d }; })); return best ? v + best.d : v; };
  x = pull(x, room.w, others.flatMap((r) => [r.x, right(r)])); y = pull(y, room.h, others.flatMap((r) => [r.y, back(r)]));
  const mx = x - room.x, my = y - room.y, shift = (o) => ({ ...o, x: o.x + mx, y: o.y + my });
  const mine = new Set(itemsIn(story, room).map((i) => i.id));
  const carried = (o) => o.isExterior !== false && touches(room, o);
  return { ...story, rooms: story.rooms.map((r) => (r === room ? shift(r) : r)), placed_items: story.placed_items.map((i) => (mine.has(i.id) ? shift(i) : i)), doors: story.doors.map((d) => (carried(d) ? shift(d) : d)), windows: story.windows.map((w) => (carried(w) ? shift(w) : w)) };
}

/** Every room edge that has to move together so no gap or overlap appears. */
export function linkedEdges(story, id, side) {
  const vertical = side === "left" || side === "right", from = story.rooms.find((r) => r.id === id);
  const at = side === "left" ? from.x : side === "right" ? right(from) : side === "top" ? from.y : back(from);
  const span = (r) => (vertical ? [r.y, back(r)] : [r.x, right(r)]);
  const picked = new Map([[id, side]]);
  let [a, b] = span(from);
  for (let grew = true; grew;) {
    grew = false;
    story.rooms.forEach((r) => {
      if (picked.has(r.id)) return;
      const edge = vertical ? (Math.abs(r.x - at) < 0.06 ? "left" : Math.abs(right(r) - at) < 0.06 ? "right" : null) : Math.abs(r.y - at) < 0.06 ? "top" : Math.abs(back(r) - at) < 0.06 ? "bottom" : null;
      const [p, q] = span(r);
      if (!edge || Math.min(b, q) - Math.max(a, p) < 0.06) return;
      picked.set(r.id, edge); a = Math.min(a, p); b = Math.max(b, q); grew = true;
    });
  }
  return { picked, vertical, at, a, b };
}

function shiftEdge(story, link, d) {
  const { picked, vertical, at, a, b } = link;
  const rooms = story.rooms.map((r) => { const e = picked.get(r.id); if (!e) return r; if (e === "left") return { ...r, x: r.x + d, w: r.w - d }; if (e === "right") return { ...r, w: r.w + d }; if (e === "top") return { ...r, y: r.y + d, h: r.h - d }; return { ...r, h: r.h + d }; });
  const carry = (o) => { const s = spot(o); return alongX(o) !== vertical && Math.abs(s.at - at) < 0.3 && s.c > a - E && s.c < b + E ? { ...o, ...(vertical ? { x: o.x + d } : { y: o.y + d }) } : o; };
  return { ...story, rooms, doors: story.doors.map(carry), windows: story.windows.map(carry) };
}
const valid = (story, ids) => story.rooms.every((r) => !ids.has(r.id) || (r.w >= Math.min(MIN_ROOM, 2.5) - E && r.h >= 2.5 - E)) && !overlapping(story.rooms);

/** Drags a wall. Rooms on both sides follow, and it stops before anything gets too small or overlaps. */
export function moveWall(story, id, side, distance) {
  const link = linkedEdges(story, id, side), ids = new Set(link.picked.keys());
  const target = snap(link.at + distance) - link.at;
  // Try the full move, then the last valid half-foot before it.
  for (let d = target; Math.abs(d) > 0.01; d -= Math.sign(d) * Math.min(GRID, Math.abs(d))) { const next = shiftEdge(story, link, d); if (valid(next, ids)) return keepInside(next, story, ids); }
  return story;
}

/** Slides furniture back into its room after a wall moves past it. */
function keepInside(next, before, ids) {
  const pad = 0.3;
  const placed_items = next.placed_items.map((it) => {
    const old = roomOf(before, it);
    if (!old || !ids.has(old.id)) return it;
    const r = next.rooms.find((q) => q.id === old.id);
    // A piece against a wall stays against that wall.
    let x = it.x, y = it.y;
    if (Math.abs(right(old) - right(it)) < 0.6 && right(old) !== right(r)) x += right(r) - right(old); else if (Math.abs(it.x - old.x) < 0.6) x += r.x - old.x;
    if (Math.abs(back(old) - back(it)) < 0.6 && back(old) !== back(r)) y += back(r) - back(old); else if (Math.abs(it.y - old.y) < 0.6) y += r.y - old.y;
    return { ...it, x: clamp(x, r.x + pad, Math.max(r.x + pad, right(r) - pad - it.w)), y: clamp(y, r.y + pad, Math.max(r.y + pad, back(r) - pad - it.h)) };
  }).filter((it) => { const r = roomOf(next, it); return !r || (it.w <= r.w && it.h <= r.h); });
  return { ...next, placed_items };
}

/** Closest place on any wall to a point. */
export function nearestWall(story, x, y, { exterior = false, reach = 4 } = {}) {
  let best = null;
  wallPieces(story.rooms).forEach((p) => {
    if (exterior && !p.exterior) return;
    const c = p.axis === "h" ? x : y, off = Math.abs((p.axis === "h" ? y : x) - p.at), past = Math.max(p.a - c, 0, c - p.b), d = off + past;
    if (d < reach && (!best || d < best.d)) best = { p, c, d };
  });
  return best;
}
const clashes = (story, o) => [...story.doors, ...story.windows].some((q) => q.id !== o.id && alongX(q) === alongX(o) && Math.abs(spot(q).at - spot(o).at) < 0.3 && Math.abs(spot(q).c - spot(o).c) < (q.width + o.width) / 2 + 0.2);

export const OPENINGS = {
  door: { label: "Door", make: () => ({ type: "door", width: 2.8, height: 6.9 }) },
  opening: { label: "Wide opening", make: () => ({ type: "door", width: 6, height: 7.4, open: true }), inside: true },
  patio: { label: "Patio door", make: () => ({ type: "door", width: 6, height: 6.9, glass: true }), outside: true },
  garage: { label: "Garage door", make: () => ({ type: "door", width: 9, height: 7.5, isGarageDoor: true }), outside: true },
  window: { label: "Window", make: () => ({ type: "window", width: 4, height: 4.5, sillHeight: 2.5 }), outside: true },
};
export function openingAt(story, kind, x, y) {
  const spec = OPENINGS[kind], hit = nearestWall(story, x, y, { exterior: spec.outside });
  if (!hit || (spec.inside && hit.p.exterior)) return null;
  const o = onPiece({ id: "new", side: pieceSide(hit.p), ...spec.make() }, hit.p, snap(hit.c, 0.25));
  return o && !clashes(story, o) ? o : null;
}
export function addOpening(story, o) { const it = { ...o, id: newId(o.type) }; return { story: o.type === "window" ? { ...story, windows: [...story.windows, it] } : { ...story, doors: [...story.doors, it] }, id: it.id }; }
export function moveOpening(story, id, x, y) {
  const list = story.windows.some((w) => w.id === id) ? "windows" : "doors", o = story[list].find((q) => q.id === id);
  const hit = nearestWall(story, x, y, { exterior: list === "windows" || o.isGarageDoor || o.isFrontDoor || o.glass, reach: 100 });
  const next = hit && onPiece(o, hit.p, snap(hit.c, 0.25));
  if (!next || clashes(story, next)) return story;
  if (o.open && next.isExterior) return story;
  return { ...story, [list]: story[list].map((q) => (q.id === id ? next : q)) };
}

export function moveItem(story, id, dx, dy) {
  const it = story.placed_items.find((q) => q.id === id);
  let x = snap(it.x + dx, 0.25), y = snap(it.y + dy, 0.25);
  const r = roomOf(story, { ...it, x, y });
  if (r) { const pad = 0.3, near = 0.9; if (Math.abs(x - r.x - pad) < near) x = r.x + pad; else if (Math.abs(right(r) - pad - x - it.w) < near) x = right(r) - pad - it.w; if (Math.abs(y - r.y - pad) < near) y = r.y + pad; else if (Math.abs(back(r) - pad - y - it.h) < near) y = back(r) - pad - it.h; }
  return { ...story, placed_items: story.placed_items.map((q) => (q.id === id ? { ...q, x, y } : q)) };
}
const NEXT = { bottom: "left", left: "top", top: "right", right: "bottom" };
export const turnItem = (it) => ({ ...it, x: it.x + (it.w - it.h) / 2, y: it.y + (it.h - it.w) / 2, w: it.h, h: it.w, face: NEXT[it.face || "bottom"] });
export function addItem(story, type, x, y) {
  const c = CATALOG[type], it = { id: newId("item"), type, w: c.w, h: c.d, face: "top", x: x - c.w / 2, y: y - c.d / 2 };
  return { story: moveItem({ ...story, placed_items: type === "rug" ? [it, ...story.placed_items] : [...story.placed_items, it] }, it.id, 0, 0), id: it.id };
}

/** Finds the first place beside the plan where a new room touches it and does not overlap. */
export function addRoom(story, type, size = {}) {
  const t = ROOM_TYPES[type], w = size.w || t.w, h = size.h || t.h, tries = [];
  story.rooms.forEach((r) => { tries.push([r.x, back(r)], [right(r) - w, back(r)], [right(r), r.y], [right(r), back(r) - h], [r.x - w, r.y], [r.x - w, back(r) - h]); });
  const maxD = story.depth, ok = tries.map(([x, y]) => ({ x, y, w, h })).filter((q) => q.y > -0.01 && !story.rooms.some((r) => overlapOf(q, r) > 0.05));
  ok.sort((a, b) => Math.max(0, back(a) - maxD) + Math.max(0, right(a) - story.width) + Math.max(0, -a.x) - (Math.max(0, back(b) - maxD) + Math.max(0, right(b) - story.width) + Math.max(0, -b.x)));
  const count = story.rooms.filter((r) => r.type === type).length, room = { id: newId("room"), type, label: size.label || (count && ["bedroom", "bathroom"].includes(type) ? `${t.label} ${count + 1}` : t.label), ...ok[0] };
  let next = ensureDoor(settle({ ...story, rooms: [...story.rooms, room] }), room.id);
  next = addWindowTo(next, room);
  return { story: { ...next, placed_items: [...next.placed_items, ...furnishRoom(room, next)] }, id: room.id };
}
function addWindowTo(story, room, all = false) {
  if (["hallway", "closet", "stair", "garage"].includes(room.type)) return story;
  const small = room.type === "bathroom", walls = wallPieces(story.rooms).filter((q) => q.exterior && (q.low || q.high).id === room.id && q.b - q.a >= 4).sort((a, b) => b.b - b.a - a.b + a.a);
  const windows = walls.slice(0, all && !small ? 3 : 1).flatMap((p) => {
    // Long walls get a pair, so an upper floor does not look blank from the street.
    const spots = all && !small && p.b - p.a > 15 ? [0.28, 0.72] : [0.5];
    return spots.map((t) => onPiece({ id: newId("window"), type: "window", width: small ? 2 : 4, height: small ? 2 : 4.5, sillHeight: small ? 5 : 2.5, side: pieceSide(p) }, p, p.a + (p.b - p.a) * t)).filter(Boolean);
  });
  return { ...story, windows: [...story.windows, ...windows] };
}

/** Cuts a room in two across its longer side. */
export function splitRoom(story, id) {
  const r = story.rooms.find((q) => q.id === id), wide = r.w >= r.h, size = wide ? r.w : r.h;
  if (size < 6) return null;
  const cut = snap(size / 2), a = { ...r, ...(wide ? { w: cut } : { h: cut }) }, b = { ...r, id: newId("room"), label: `${r.label} 2`, suite: undefined, ...(wide ? { x: r.x + cut, w: r.w - cut } : { y: r.y + cut, h: r.h - cut }) };
  let next = settle({ ...story, rooms: story.rooms.flatMap((q) => (q.id === id ? [a, b] : [q])), placed_items: story.placed_items.filter((i) => !centreIn(i, r)) });
  next = ensureDoor(ensureDoor(next, a.id), b.id);
  if (!next.doors.some((d) => d.isExterior === false && touches(a, d) && touches(b, d)) && [a, b].some((q) => !hasDoor(next, q))) next = ensureDoor(next, b.id);
  return { story: { ...next, placed_items: [...next.placed_items, ...furnishRoom(a, next), ...furnishRoom(b, next)] }, id: b.id };
}

export function remove(story, { kind, id }) {
  if (kind === "item") return { ...story, placed_items: story.placed_items.filter((i) => i.id !== id) };
  if (kind === "opening") return { ...story, doors: story.doors.filter((d) => d.id !== id), windows: story.windows.filter((w) => w.id !== id) };
  if (story.rooms.length < 2) return story;
  const r = story.rooms.find((q) => q.id === id);
  return settle({ ...story, rooms: story.rooms.filter((q) => q !== r), placed_items: story.placed_items.filter((i) => !centreIn(i, r)) });
}
export function refurnish(story, id) {
  const r = story.rooms.find((q) => q.id === id);
  return { ...story, placed_items: [...story.placed_items.filter((i) => !centreIn(i, r)), ...furnishRoom(r, story)] };
}

/** Adds a second floor over the living rooms, with stairs, or a plain copy when no stair fits. */
export function addFloor(stories) {
  const below = stories[stories.length - 1];
  let ground = below, stair = below.rooms.find((r) => r.type === "stair");
  if (!stair) {
    // Take a strip from the largest room that can spare it.
    const host = [...below.rooms].filter((r) => ["living", "hallway", "entry", "dining", "office"].includes(r.type) && ((r.w >= 11 && r.h >= 11) )).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (!host) return null;
    stair = { id: newId("room"), type: "stair", label: "Stairs", x: right(host) - 4, y: host.y, w: 4, h: host.h };
    const rest = { ...host, w: host.w - 4 };
    ground = settle({ ...below, rooms: below.rooms.flatMap((r) => (r === host ? [rest, stair] : [r])), placed_items: below.placed_items.filter((i) => !centreIn(i, host)) });
    ground = { ...ground, doors: [...ground.doors.filter((d) => !(d.isExterior === false && touches(stair, d))), { id: newId("door"), type: "door", side: "left", x: stair.x, y: stair.y + 1.9, width: 3, height: 7.4, isExterior: false, open: true }], windows: ground.windows.filter((w) => !touches(stair, w)) };
    ground = { ...ground, placed_items: [...ground.placed_items, ...furnishRoom(rest, ground)] };
  }
  // Stairs arrive at the back, so a hall crosses there with a room on each side.
  const box = maximalRects(ground.rooms.filter((r) => r.type !== "garage")).filter((r) => r.x <= stair.x + E && right(r) >= right(stair) - E && r.y <= stair.y + E && back(r) >= back(stair) - E).sort((a, b) => b.w * b.h - a.w * a.h)[0] || { x: 0, y: 0, w: below.width, h: below.depth };
  const rooms = [{ ...stair, id: newId("room") }], add = (type, label, x, y, w, h) => w > 2.9 && h > 2.9 && rooms.push({ id: newId("room"), type, label, x, y, w, h });
  const hallY = back(stair), hallH = Math.min(4, back(box) - hallY);
  if (hallH < 3) return null;
  const before = stair.x - box.x, after = right(box) - right(stair);
  if (stair.y - box.y > 2.9) add("office", "Loft", stair.x, box.y, stair.w, stair.y - box.y);
  if (before > 2.9) add("bedroom", "Bedroom", box.x, box.y, before, hallY - box.y);
  if (after > 2.9) add("bedroom", "Bedroom", right(stair), box.y, after, hallY - box.y);
  add("hallway", "Hall", box.x, hallY, box.w, hallH);
  const rear = back(box) - hallY - hallH;
  if (rear > 6) { const bath = Math.min(10, box.w * 0.35); add("bedroom", "Bedroom", box.x, hallY + hallH, box.w - bath, rear); add("bathroom", "Bathroom", right(box) - bath, hallY + hallH, bath, rear); }
  const slack = { x: box.x, w: before };
  if (before > 0 && before <= 2.9 && slack.w) rooms.push({ id: newId("room"), type: "closet", label: "Closet", x: box.x, y: box.y, w: before, h: hallY - box.y });
  if (after > 0 && after <= 2.9) rooms.push({ id: newId("room"), type: "closet", label: "Closet", x: right(stair), y: box.y, w: after, h: hallY - box.y });
  ["bedroom", "bathroom"].forEach((type) => { let count = stories.flatMap((s) => s.rooms).filter((r) => r.type === type).length; rooms.filter((r) => r.type === type).forEach((r) => { count += 1; r.label = type === "bedroom" ? `Bedroom ${count}` : `Bath ${count}`; }); });
  let top = { id: `floor-${stories.length + 1}`, style: below.style, finishes: below.finishes, wallHeight: 9, rooms, doors: interiorOpenings(rooms).filter((d) => !touches(stair, d)).map((d) => ({ ...d, id: newId("door"), height: 6.9 })), windows: [], placed_items: [], furnished: true };
  top.doors.push({ id: newId("door"), type: "door", side: "bottom", x: stair.x + stair.w / 2, y: hallY, width: 3, height: 7.4, isExterior: false, open: true });
  rooms.forEach((r) => { top = addWindowTo(top, r, true); });
  top.placed_items = furnish(top);
  return reframe([...stories.slice(0, -1), ground, top]);
}

/** Simple layout checks. These are not a building code review. */
export function checks(stories) {
  const out = [];
  stories.forEach((s, level) => {
    const say = (text, r) => out.push({ text, level, id: r.id });
    const pieces = wallPieces(s.rooms);
    s.rooms.forEach((r) => {
      const short = Math.min(r.w, r.h), glass = [...s.windows, ...s.doors.filter((d) => d.isExterior)].some((o) => touches(r, o));
      if (r.type === "bedroom" && (r.w * r.h < 70 || short < 7)) say(`${r.label} is too small. Aim for at least 70 sq ft and 7 ft on each side.`, r);
      if (r.type === "bedroom" && !glass) say(pieces.some((p) => p.exterior && (p.low || p.high) === r) ? `${r.label} needs a window.` : `${r.label} has no outside wall for a window.`, r);
      if (r.type === "hallway" && short < 3) say(`${r.label} is under 3 ft wide.`, r);
      if (!hasDoor(s, r)) say(`${r.label} has no door.`, r);
    });
    if (level > 0) {
      const under = stories[level - 1].rooms;
      s.rooms.forEach((r) => { const area = under.reduce((n, q) => { const w = Math.min(right(r), right(q)) - Math.max(r.x, q.x), h = Math.min(back(r), back(q)) - Math.max(r.y, q.y); return n + (w > 0 && h > 0 ? w * h : 0); }, 0); if (area < r.w * r.h * 0.9) say(`${r.label} hangs past the floor below.`, r); });
    }
  });
  if (!stories[0].doors.some((d) => d.isFrontDoor)) out.push({ text: "The home has no front door.", level: 0 });
  return out;
}

/** A DXF drawing of one or more floors, readable by CAD programs. */
export function toDxf(stories) {
  const lines = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "2", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
  const f = (v) => v.toFixed(3), line = (layer, x1, y1, x2, y2) => lines.push("0", "LINE", "8", layer, "10", f(x1), "20", f(y1), "30", "0", "11", f(x2), "21", f(y2), "31", "0");
  const text = (x, y, h, t) => lines.push("0", "TEXT", "8", "LABELS", "10", f(x), "20", f(y), "30", "0", "40", f(h), "1", t.replace(/[^\x20-\x7e]/g, ""));
  let shift = 0;
  stories.forEach((s, i) => {
    const box = (layer, r) => { const x = r.x + shift; line(layer, x, r.y, x + r.w, r.y); line(layer, x + r.w, r.y, x + r.w, r.y + r.h); line(layer, x + r.w, r.y + r.h, x, r.y + r.h); line(layer, x, r.y + r.h, x, r.y); };
    wallPieces(s.rooms).forEach((p) => { const layer = p.exterior ? "WALLS_OUTSIDE" : "WALLS_INSIDE", t = 0.25; [p.at - t, p.at + t].forEach((c) => (p.axis === "h" ? line(layer, p.a + shift, c, p.b + shift, c) : line(layer, c + shift, p.a, c + shift, p.b))); });
    [["DOORS", s.doors], ["WINDOWS", s.windows]].forEach(([layer, list]) => list.forEach((o) => box(layer, alongX(o) ? { x: o.x - o.width / 2, y: o.y - 0.25, w: o.width, h: 0.5 } : { x: o.x - 0.25, y: o.y - o.width / 2, w: 0.5, h: o.width })));
    s.placed_items.forEach((it) => box("FURNITURE", it));
    s.rooms.forEach((r) => text(r.x + shift + 0.6, r.y + r.h / 2, 0.7, `${r.label} ${r.w.toFixed(1)} x ${r.h.toFixed(1)} ft`));
    text(shift, -3, 1.2, `Floor ${i + 1}`); shift += s.width + 15;
  });
  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n");
}
export { itemType };
