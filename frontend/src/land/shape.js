/**
 * Land geometry in feet. A point is [x, z]: x to the right and z toward the viewer, as in the 3D scene.
 * A place starts as longitude and latitude, becomes feet around its centre (x east, z south),
 * and is then turned so the chosen lot faces its street along +z. That is the "lot frame".
 */
import { bounds as storyBounds, normaliseStory } from "../house/walls";

export const SET = { front: 25, side: 5 };

/** Longitude and latitude to feet around a centre. */
export function projector(lon, lat) {
  const f = (lat * Math.PI) / 180, ky = (111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f)) * 3.28084, kx = (111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f)) * 3.28084;
  return { feet: ([x, y]) => [(x - lon) * kx, (lat - y) * ky], degrees: ([x, z]) => [lon + x / kx, lat - z / ky], kx, ky };
}

export const open = (ring) => { const [a, b] = [ring[0], ring[ring.length - 1]]; return ring.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01 ? ring.slice(0, -1) : ring; };
export const area = (ring) => ring.reduce((n, [x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; return n + x * q - p * z; }, 0) / 2;
export const centre = (ring) => { const a = area(ring) * 6; if (Math.abs(a) < 1e-6) return ring[0]; let x = 0, z = 0; ring.forEach(([p, q], i) => { const [r, s] = ring[(i + 1) % ring.length], c = p * s - r * q; x += (p + r) * c; z += (q + s) * c; }); return [x / a, z / a]; };
export function inside(ring, x, z) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit; }
  return hit;
}
/** Closest point on a segment: { d, x, z }. */
export function toSegment(x, z, [a, b], [c, d]) {
  const ux = c - a, uz = d - b, t = Math.max(0, Math.min(1, ((x - a) * ux + (z - b) * uz) / (ux * ux + uz * uz || 1))), px = a + ux * t, pz = b + uz * t;
  return { d: Math.hypot(x - px, z - pz), x: px, z: pz };
}
export function toPath(x, z, path) { let best = { d: Infinity }; for (let i = 0; i < path.length - 1; i++) { const s = toSegment(x, z, path[i], path[i + 1]); if (s.d < best.d) best = { ...s, i }; } return best; }
export const bounds = (pts) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
export const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };

/** "322 JEANETTE DR, SAN ANTONIO, TX 78216" to "322 Jeanette Dr". */
export const shortAddress = (text) => { const s = (text || "").split(",")[0].trim().toLowerCase(); return s ? s.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : "No address"; };
/** The street’s own name, without a number, direction or type. */
const streetWord = (text) => (text || "").split(",")[0].toUpperCase().split(/\s+/).filter((w) => !/^\d+$/.test(w) && !/^[NSEW]$/.test(w))[0] || "";
/** Some records give the paved width as 0 or 1 when it is not known. */
export const paved = (width) => (width >= 14 && width <= 120 ? width : 28);

/** The street a lot faces and which of its edges are the front. */
function frontOf(ring, address, streets) {
  const turn = Math.sign(area(ring)) || 1, word = streetWord(address), found = new Map();
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 3) return;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, out = [((b[1] - a[1]) / len) * turn, (-(b[0] - a[0]) / len) * turn];
    streets.forEach((s) => {
      const near = toPath(mx, mz, s.path), reach = near.d - s.width / 2; if (reach > 45 || near.d < 1) return;
      const facing = ((near.x - mx) * out[0] + (near.z - mz) * out[1]) / near.d; if (facing < 0.75) return;
      const key = s.name || "Street", f = found.get(key) || { name: key, edges: [], len: 0, nx: 0, nz: 0, gap: Infinity };
      if (!f.edges.includes(i)) { f.edges.push(i); f.len += len; f.nx += out[0] * len; f.nz += out[1] * len; } f.gap = Math.min(f.gap, Math.max(0, reach)); found.set(key, f);
    });
  });
  const all = [...found.values()], named = all.filter((f) => word && f.name.toUpperCase().includes(word));
  // On a corner of Elm Dr and Elm Ct, the address says which one is the front.
  const kind = typeOf(address), exact = kind ? named.filter((f) => typeOf(f.name) === kind) : [];
  return (exact.length ? exact : named.length ? named : all).sort((p, q) => q.len - p.len)[0] || null;
}

/** Short courts the street map leaves out. Their lots ring an open space, so the road runs from the nearest street into it. */
export function missingCourts(parcels, streets) {
  const groups = new Map(), same = (name) => streets.some((s) => s.name && streetWord(s.name) === streetWord(name) && typeOf(s.name) === typeOf(name));
  parcels.forEach((p) => { const name = p.address.split(",")[0].trim().replace(/^\d+\s+/, "").toUpperCase(); if (/^\d/.test(p.address.trim()) && ["CT", "CIR", "PL", "CV", "LN"].includes(typeOf(name))) groups.set(name, [...(groups.get(name) || []), centre(p.ring)]); });
  return [...groups].flatMap(([name, lots]) => {
    if (lots.length < 3 || same(name)) return [];
    const n = lots.length, c = [lots.reduce((t, q) => t + q[0], 0) / n, lots.reduce((t, q) => t + q[1], 0) / n], house = parcels.filter((p) => /^[1-9]/.test(p.address.trim())), taken = ([x, z]) => house.some((p) => inside(p.ring, x, z)); // Some counties file the pavement as a lot with no number.
    if (taken(c) || lots.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) > 260)) return [];
    // The way in is the shortest straight line to a street that crosses no lot.
    const ways = streets.flatMap((s) => s.path.slice(1).flatMap((b, i) => { const a = s.path[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); return Array.from({ length: k + 1 }, (_, j) => [a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); })).map((q) => ({ q, d: Math.hypot(q[0] - c[0], q[1] - c[1]) })).filter((w) => w.d < 420).sort((a, b) => a.d - b.d);
    if (!ways.length || ways[0].d < 50) return [];
    const way = ways.find(({ q, d }) => { for (let t = 0; t <= d; t += 5) if (taken([c[0] + ((q[0] - c[0]) * t) / d, c[1] + ((q[1] - c[1]) * t) / d])) return false; return true; });
    return way ? [{ name, width: 28, path: [way.q, c] }] : [];
  });
}

/** Everything about a place in feet around its centre. */
export function inFeet(place) {
  const { feet } = projector(place.lon, place.lat);
  const parcels = place.parcels.map((p) => ({ ...p, ring: open(p.ring.map(feet)) })).filter((p) => p.ring.length > 2), streets = place.streets.map((s) => ({ ...s, width: paved(s.width), path: s.path.map(feet) })).filter((s) => s.path.length > 1);
  return {
    parcels,
    buildings: place.buildings.map((b) => ({ ...b, ring: open(b.ring.map(feet)) })).filter((b) => b.ring.length > 2 && Math.abs(area(b.ring)) > 60),
    streets: [...streets, ...missingCourts(parcels, streets)],
    walks: (place.walks || []).map((w) => ({ ...w, path: w.path.map(feet) })),
  };
}

/** Turns a whole place so the chosen lot faces +z, with the middle of its front line at [0, 0]. */
export function lotFrame(place, id) {
  const world = inFeet(place), parcel = world.parcels.find((p) => p.id === id); if (!parcel) return null;
  const front = frontOf(parcel.ring, parcel.address, world.streets);
  let n = front ? [front.nx, front.nz] : [0, 1]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l];
  const c = n[1], s = -n[0], spin = ([x, z]) => [c * x + s * z, -s * x + c * z], turned = parcel.ring.map(spin);
  const edges = front?.edges.length ? front.edges : [turned.map((p, i) => [p[1] + turned[(i + 1) % turned.length][1], i]).sort((a, b) => b[0] - a[0])[0][1]];
  const ends = edges.flatMap((i) => [turned[i], turned[(i + 1) % turned.length]]), fb = bounds(ends), ox = (fb.x0 + fb.x1) / 2, oz = ends.reduce((t, p) => t + p[1], 0) / ends.length;
  const move = (p) => { const [x, z] = spin(p); return [x - ox, z - oz]; }, all = (list, key) => list.map((o) => ({ ...o, [key]: o[key].map(move) }));
  const ring = parcel.ring.map(move), b = bounds(ring);
  return {
    lot: { ...parcel, ring, front: edges, street: front?.name || null, streetGap: front?.gap ?? 10, area: Math.abs(area(ring)), width: Math.round(b.x1 - b.x0), depth: Math.round(b.z1 - b.z0) },
    parcels: all(world.parcels, "ring"), buildings: all(world.buildings, "ring"), streets: all(world.streets, "path"), walks: all(world.walks, "path"),
    move, back: ([x, z]) => { const p = x + ox, q = z + oz; return [c * p - s * q, s * p + c * q]; },
    /** Direction of true north in the lot frame. */
    north: spin([0, -1]),
  };
}

/** A plain lot of a chosen size on a straight street, for people without an address yet. */
export function blankPlace(width, depth) {
  const { degrees } = projector(-98.49, 29.45), d = (list) => list.map(degrees);
  return { id: "own", own: true, lon: -98.49, lat: 29.45, reach: 420, parcels: [{ id: 1, address: "", living: 0, sqft: width * depth, ring: d([[-width / 2, -depth], [width / 2, -depth], [width / 2, 0], [-width / 2, 0]]) }], buildings: [], streets: [{ name: "Street", width: 28, path: d([[-900, 26], [900, 26]]) }], walks: [] };
}

/** A point of the home, in its own feet, after it is moved and turned on the lot. */
export const placed = ([x, z], at) => { const t = (at.turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [at.x + c * x + s * z, at.z - s * x + c * z]; };
export const unplaced = ([x, z], at) => { const t = (at.turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), p = x - at.x, q = z - at.z; return [c * p - s * q, s * p + c * q]; };

/** Corners of the ground floor, in the home’s own feet, with points along long walls. */
export function footprintOf(rooms, box) {
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  return rooms.flatMap((r) => { const xs = [r.x, r.x + r.w / 2, r.x + r.w], ys = [r.y, r.y + r.h / 2, r.y + r.h]; return xs.flatMap((x) => ys.map((y) => [x - cx, cy - y])); });
}

const angle = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
/** Which way an outside door looks, in degrees from the +z side of the home, and where it is. */
function doorOf(rooms, d, box) {
  const at = [d.x - (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 - d.y], hit = (x, y) => rooms.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  return { at, turn: d.side === "top" || d.side === "bottom" ? (hit(d.x, d.y + 1) ? 0 : 180) : hit(d.x + 1, d.y) ? -90 : 90 };
}
/** The front of the home: the side its front door is on. Takes a story after normaliseStory. */
export function frontOfHome(story, box) {
  const door = story.doors.find((d) => d.isFrontDoor) || story.doors.find((d) => d.isGarageDoor), garage = story.doors.find((d) => d.isGarageDoor);
  return { ...(door ? doorOf(story.rooms, door, box) : { at: [0, 0], turn: 0 }), garage: garage ? doorOf(story.rooms, garage, box).at : null };
}
/** What the front door looks at: { street, ahead }. `ahead` is true when it faces the lot’s own street. */
export function doorView(scene, at, front) {
  const turn = angle(at.turn + front.turn), [x, z] = placed(front.at, at), t = (turn * Math.PI) / 180, dx = Math.sin(t), dz = Math.cos(t);
  if (Math.abs(turn) <= 45) return { street: scene.lot.street, ahead: true };
  for (let d = 4; d < 110; d += 3) { const s = scene.streets.find((q) => toPath(x + dx * d, z + dz * d, q.path).d < q.width / 2); if (s) return { street: s.name || null, ahead: !!s.name && s.name === scene.lot.street }; }
  return { street: null, ahead: false };
}

/** How far the home breaks each rule, in feet. All zero means it fits. */
export function checkSpot(lot, points, at, set = SET) {
  const short = { out: 0, front: 0, side: 0 }, gaps = { front: Infinity, side: Infinity };
  points.forEach((p) => {
    const [x, z] = placed(p, at), within = inside(lot.ring, x, z);
    lot.ring.forEach((a, i) => {
      const { d } = toSegment(x, z, a, lot.ring[(i + 1) % lot.ring.length]), kind = lot.front.includes(i) ? "front" : "side";
      if (within) { gaps[kind] = Math.min(gaps[kind], d); short[kind] = Math.max(short[kind], set[kind] - d); }
    });
    if (!within) short.out = Math.max(short.out, 0.2, Math.min(...lot.ring.map((a, i) => toSegment(x, z, a, lot.ring[(i + 1) % lot.ring.length]).d)));
  });
  const ok = short.out < 0.1 && short.front < 0.1 && short.side < 0.1;
  return { ok, short, gaps };
}

/** The outer corners of a set of points. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const out = []; list.forEach((q) => { while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); }); return out.slice(0, -1); };
  return [...half(p), ...half([...p].reverse())];
}

/** Best legal spot, close to the wanted distance from the street. The front door faces the street unless the home only fits another way. */
export function bestSpot(lot, points, wanted = SET.front, front = { at: [0, 0], turn: 0, garage: null }, scene = null, set = SET) {
  if (!points.length) return { x: 0, z: -set.front, turn: 0 };
  const b = bounds(lot.ring), ahead = (360 - front.turn) % 360, off = (turn) => Math.abs(angle(turn + front.turn)); let best = null;
  const tryAt = (at, extra) => { const { ok, short } = checkSpot(lot, points, at, set), cost = (short.out * 3 + short.front + short.side) * 100 + extra + (ok ? 0 : 5000); if (!best || cost < best.cost) best = { ...at, ok, cost }; };
  // Facing the street first, then a little off it, then sideways, and backwards last.
  for (const group of [[0], [-5, 5, -10, 10, -15, 15], [90, -90], [180]]) {
   for (const by of group) {
    const turn = (ahead + by + 360) % 360, p = bounds(points.map((q) => placed(q, { x: 0, z: 0, turn }))), side = Math.abs(by) === 90, lean = Math.sign(by);
    // Sideways, the home leans away from its door to leave room for a drive. A door that looks at a second street is best, then a garage close to the road.
    const penalty = Math.abs(by) * 4 + (side && scene && !doorView(scene, { x: -(p.x0 + p.x1) / 2, z: -set.front - p.z1, turn }, front).street ? 60 : 0) - (side && front.garage ? placed(front.garage, { x: 0, z: 0, turn })[1] : 0);
    for (let z = -Math.max(set.front, wanted) - p.z1, n = 0; n < 40 && z + p.z0 > b.z0 - 30; z -= 4, n++) for (let x = b.x0 - p.x0; x <= b.x1 - p.x1 + 0.1 || x === b.x0 - p.x0; x += 3) tryAt({ x, z, turn }, penalty + n * 4 + (side ? (x + (p.x0 + p.x1) / 2) * lean * 0.5 : Math.abs(x + (p.x0 + p.x1) / 2) * 0.25));
    if (side) continue; const mid = { x: (b.x0 + b.x1 - p.x0 - p.x1) / 2, z: -Math.max(set.front, wanted) - p.z1, turn }; tryAt(mid, penalty); tryAt({ ...mid, z: -set.front - p.z1 }, penalty + 3);
   }
   if (best?.ok) break;
  }
  // Curved and corner lots: look all over the lot at every angle, with the outer corners only, which is enough to find a fit.
  if (!best.ok) {
    const edge = hull(points);
    for (let step = 0; step < 360; step += 15) for (let z = b.z0; z <= b.z1; z += 3) for (let x = b.x0; x <= b.x1; x += 3) { if (!inside(lot.ring, x, z)) continue; const turn = (ahead + step) % 360, at = { x, z, turn }, { short } = checkSpot(lot, edge, at, set); if ((short.out * 3 + short.front + short.side) * 100 < best.cost - 5000 || short.out + short.front + short.side < 0.1) tryAt(at, 400 + off(turn) * 2 + Math.abs(x) * 0.25 - z * 0.5); }
  }
  return { x: Math.round(best.x * 2) / 2, z: Math.floor(best.z * 2) / 2, turn: best.turn };
}

/** The home’s outline, its front, and the best spot for it on a lot. */
export function homeOn(scene, stories, facts = streetFacts(scene)) {
  const box = storyBounds(stories), points = footprintOf(stories[0].rooms, box), front = frontOfHome(normaliseStory(stories[0]), box);
  return { box, points, front, facts, suggested: bestSpot(scene.lot, points, facts.setback || SET.front, front, scene) };
}

/** What stands on a lot today. */
export const onLot = (ring, buildings) => buildings.filter((b) => { const [x, z] = centre(b.ring); return inside(ring, x, z); });

/** How the home compares with the others on its street. */
export function streetFacts(scene) {
  const word = streetWord(scene.lot.address) || (scene.lot.street || "").split(" ")[0], same = scene.parcels.filter((p) => p.id !== scene.lot.id && word && streetWord(p.address) === word), paths = scene.streets.filter((s) => word && (s.name || "").toUpperCase().includes(word));
  const living = same.map((p) => p.living).filter((n) => n > 300), years = same.map((p) => Number(p.year)).filter((y) => y > 1800), gaps = [];
  // The nearest wall of each main building to the curb, less the strip between the curb and the lot line.
  if (paths.length) same.forEach((p) => { const main = onLot(p.ring, scene.buildings).sort((a, b) => Math.abs(area(b.ring)) - Math.abs(area(a.ring)))[0]; if (!main) return; const d = Math.min(...main.ring.flatMap(([x, z]) => paths.map((s) => toPath(x, z, s.path).d - s.width / 2))) - scene.lot.streetGap; if (d > 2 && d < 120) gaps.push(d); });
  return { homes: living.length, living: median(living), smallest: Math.min(...living), largest: Math.max(...living), year: Math.round(median(years)), setback: gaps.length > 2 ? Math.round(median(gaps)) : null };
}

/** The shorter and longer side of the tightest box around a lot. */
export function lotSize(ring) {
  let best = null;
  ring.forEach(([x, z], i) => { const [u, v] = ring[(i + 1) % ring.length], l = Math.hypot(u - x, v - z); if (l < 8) return; const c = (u - x) / l, s = (v - z) / l, b = bounds(ring.map(([p, q]) => [c * p + s * q, c * q - s * p])), w = b.x1 - b.x0, d = b.z1 - b.z0; if (!best || w * d < best[0] * best[1]) best = [Math.min(w, d), Math.max(w, d)]; });
  return best || [0, 0];
}

/** The number and first word of a street, which survive different spellings of the rest. */
export const addressKey = (text) => { const n = /^\s*(\d+)/.exec(text || "")?.[1]; return n ? `${n} ${streetWord(text)}` : null; };
/** The street type, so “Court” and “Drive” with the same name are told apart. */
const TYPES = { COURT: "CT", DRIVE: "DR", STREET: "ST", AVENUE: "AVE", ROAD: "RD", LANE: "LN", CIRCLE: "CIR", BOULEVARD: "BLVD", PLACE: "PL", TRAIL: "TRL" }, typeOf = (text) => { const w = (text || "").split(",")[0].trim().toUpperCase().split(/\s+/).pop(); return TYPES[w] || w; };
/** The lot for a searched address or a clicked point. */
export function lotAt(place, lon, lat, address) {
  const key = addressKey(address), same = key ? place.parcels.filter((p) => addressKey(p.address) === key) : [], hit = same.find((p) => typeOf(p.address) === typeOf(address)) || same[0] || place.parcels.find((p) => inside(p.ring, lon, lat)); if (hit) return hit.id;
  const { feet } = projector(lon, lat); return [...place.parcels].sort((a, b) => { const d = (p) => { const r = p.ring.map(feet); return toPath(0, 0, [...r, r[0]]).d; }; return d(a) - d(b); })[0].id;
}

/** Likely lots where a county has none on public record: from the curb to behind each building, and halfway to the next one. */
export function drawnLots(place, address) {
  const { feet, degrees } = projector(place.lon, place.lat), streets = place.streets.map((s) => ({ ...s, width: paved(s.width), path: s.path.map(feet) })).filter((s) => s.path.length > 1 && s.name);
  if (!streets.length) return [];
  const facing = (x, z) => { const s = streets.map((q) => ({ q, near: toPath(x, z, q.path) })).sort((a, b) => a.near.d - b.near.d)[0], [a, b] = s.q.path.slice(s.near.i, s.near.i + 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], side = Math.sign((x - s.near.x) * -u[1] + (z - s.near.z) * u[0]) || 1; return { street: s.q, d: s.near.d, u, n: [-u[1] * side, u[0] * side], from: [s.near.x, s.near.z] }; };
  const flat = (f, [x, z]) => [(x - f.from[0]) * f.u[0] + (z - f.from[1]) * f.u[1], (x - f.from[0]) * f.n[0] + (z - f.from[1]) * f.n[1]];
  const homes = place.buildings.map((b) => ({ id: b.id, ring: open(b.ring.map(feet)) })).filter((b) => b.ring.length > 2 && Math.abs(area(b.ring)) > 600);
  const make = (id, f, x0, x1, back, text) => { const front = f.street.width / 2 + 10, at = ([a, b]) => degrees([f.from[0] + f.u[0] * a + f.n[0] * b, f.from[1] + f.u[1] * a + f.n[1] * b]); return { id, address: text || f.street.name, living: 0, code: null, year: null, land: 0, value: 0, ring: [[x0, front], [x1, front], [x1, back], [x0, back]].map(at) }; };
  const lots = homes.map((h) => {
    const f = facing(...centre(h.ring)), b = bounds(h.ring.map((p) => flat(f, p))); if (f.d > 260 || b.z0 < f.street.width / 2) return null;
    let left = 20, right = 20;
    homes.forEach((o) => { if (o === h) return; const q = bounds(o.ring.map((p) => flat(f, p))); if (q.z1 < b.z0 - 25 || q.z0 > b.z1 + 25) return; if (q.x1 <= b.x0 + 2) left = Math.min(left, Math.max(2, (b.x0 - q.x1) / 2)); if (q.x0 >= b.x1 - 2) right = Math.min(right, Math.max(2, (q.x0 - b.x1) / 2)); });
    return make(h.id, f, b.x0 - left, b.x1 + right, b.z1 + 35);
  }).filter(Boolean);
  // The searched point: name its lot, or draw a plain one where nothing stands.
  const on = lots.find((l) => inside(l.ring, place.lon, place.lat));
  if (on) { if (address) on.address = address; } else { const f = facing(0, 0); if (f.d < 400) lots.push(make("point", f, -35, 35, f.street.width / 2 + 130, address)); }
  return lots;
}
