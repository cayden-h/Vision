/**
 * Builds the 3D street around a lot from public outlines.
 * Real: where each building, lot line and street is, building heights, and roof colours read from the aerial photo.
 * Drawn by us: wall materials, windows, doors, garages, drives, sidewalks and fences, because no public record holds them.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Parts } from "../house/geometry";
import { addRoof } from "../house/roof";
import { maximalRects, roomAt } from "../house/walls";
import { random } from "../house/garden";
import { area, bounds, centre, inside, onLot, toPath } from "./shape";

const FEET = 3.28084;
const WALLS = [["brick", "#ffffff"], ["brick", "#e3cdb9"], ["brick", "#b9a79b"], ["brick", "#d9c2ae"], ["siding", "#e9e4d8"], ["siding", "#b9bfae"], ["siding", "#a9b4bb"], ["siding", "#d6c8ae"], ["stucco", "#dcd5c6"], ["stucco", "#cdbca2"]];
const DOORS = ["#7c3b2c", "#2f4a43", "#2d3a4a", "#5b3d29", "#26282a"], ROOFS = ["#5c5a57", "#6f675e", "#4b4a4a", "#7a6a5a"];
const linear = (c) => (Array.isArray(c) ? new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(c));

/** Gathers shapes from many buildings, each with its own colours, into one mesh per material. */
class Painter {
  constructor() { this.lists = new Map(); }
  /** `look` maps a shape’s material name to [material, colour]. */
  add(parts, look = {}) {
    parts.merge().forEach(({ material, geometry }) => {
      const [name, colour] = look[material] || [material, "#ffffff"], c = linear(colour), n = geometry.attributes.position.count, data = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { data[i * 3] = c.r; data[i * 3 + 1] = c.g; data[i * 3 + 2] = c.b; }
      geometry.setAttribute("color", new THREE.BufferAttribute(data, 3)); this.lists.set(name, [...(this.lists.get(name) || []), geometry]);
    });
  }
  merge() { return [...this.lists].map(([material, list]) => { const geometry = mergeGeometries(list); list.forEach((g) => g.dispose()); return { material, geometry }; }); }
}

/** An outline as boxes in its own square frame, turned so the street side is y = 0. */
export function squareUp(ring, toward) {
  // Walls vote for the direction the building follows, longer walls counting more.
  let sx = 0, sy = 0; ring.forEach(([x, z], i) => { const [p, q] = ring[(i + 1) % ring.length], l = Math.hypot(p - x, q - z), a = Math.atan2(q - z, p - x) * 4; sx += Math.cos(a) * l; sy += Math.sin(a) * l; });
  const base = Math.atan2(sy, sx) / 4, [mx, mz] = centre(ring), want = Math.atan2(toward[0] - mx, toward[1] - mz);
  let turn = -base, best = -2; for (let k = 0; k < 4; k++) { const t = -base + (k * Math.PI) / 2, f = Math.cos(t - want); if (f > best) { best = f; turn = t; } }
  const c = Math.cos(turn), s = Math.sin(turn), local = ring.map(([x, z]) => [c * (x - mx) - s * (z - mz), -(s * (x - mx) + c * (z - mz))]);
  const snap = (values) => { const out = []; [...values].sort((a, b) => a - b).forEach((v) => { const g = out[out.length - 1]; if (g && v - g.at(-1) < 2.6) g.push(v); else out.push([v]); }); return out.map((g) => g.reduce((a, b) => a + b, 0) / g.length); };
  const xs = snap(local.map((p) => p[0])), ys = snap(local.map((p) => p[1])); let cells = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) if (inside(local, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) cells.push({ x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] });
  const real = Math.abs(area(ring)), got = cells.reduce((n, r) => n + r.w * r.h, 0);
  if (!cells.length || Math.abs(got - real) > real * 0.22) { const b = bounds(local), k = Math.sqrt(real / ((b.x1 - b.x0) * (b.z1 - b.z0))); cells = [{ x: b.x0 * k, y: b.z0 * k, w: (b.x1 - b.x0) * k, h: (b.z1 - b.z0) * k }]; }
  return { turn, x: mx, z: mz, cells };
}

/** Outside walls of a set of boxes: axis "h" runs along x at y = at. `out` is the open side, -1 or 1. */
export function outline(cells) {
  const near = (v) => Math.round(v * 100) / 100, xs = [...new Set(cells.flatMap((r) => [near(r.x), near(r.x + r.w)]))].sort((a, b) => a - b), ys = [...new Set(cells.flatMap((r) => [near(r.y), near(r.y + r.h)]))].sort((a, b) => a - b), walls = [];
  const scan = (axis, lines, stops, full) => lines.forEach((at) => { let last = null; for (let i = 0; i < stops.length - 1; i++) { const m = (stops[i] + stops[i + 1]) / 2, low = full(m, at - 0.1), high = full(m, at + 0.1), out = low === high ? 0 : low ? 1 : -1; if (out && last?.out === out && last.b === stops[i]) last.b = stops[i + 1]; else if (out) walls.push((last = { axis, at, a: stops[i], b: stops[i + 1], out })); else last = null; } });
  scan("h", ys, xs, (m, c) => !!roomAt(cells, m, c)); scan("v", xs, ys, (m, c) => !!roomAt(cells, c, m));
  return walls;
}

function windowOn(p, x, y, w, h) {
  p.box("trim", w + 0.7, h + 0.7, 0.1, x, y - 0.35, 0.3); p.box("trim", w + 1, 0.16, 0.3, x, y - 0.45, 0.36); p.box("pane", w, h, 0.06, x, y, 0.34);
  p.box("trim", w, 0.12, 0.05, x, y + h / 2 - 0.06, 0.39); if (w > 2.6) for (let i = 1, n = Math.round(w / 2.4); i < n; i++) p.box("trim", 0.12, h, 0.05, x - w / 2 + (w / n) * i, y, 0.39);
}

/** One neighbour. Returns where its garage door is, so a drive can reach it. */
function addHouse(paint, b, { toward, living, colour, seed }) {
  const { turn, x, z, cells } = squareUp(b.ring, toward), rnd = random(seed), size = Math.abs(area(b.ring)), shed = size < 420, big = size > 7000 || (b.use && b.use !== "Residential" && size > 3500);
  const high = b.height ? b.height * FEET : 0, floors = shed ? 1 : big ? Math.max(1, Math.round(high / 13)) : high > 20 || (living > size * 1.22 && high > 14) || (!high && living > size * 1.3) ? 2 : 1;
  const wall = shed ? 7.5 : big ? Math.max(12, high * 0.92) : floors === 2 ? 18.4 : 8.8, pitch = shed ? 0.3 : 0.34 + rnd() * 0.16, shape = big ? "flat" : shed || rnd() < 0.3 ? "gable" : "hip";
  const p = new Parts(), [kind, tint] = WALLS[Math.floor(rnd() * WALLS.length)], toScene = (a, c) => [a, -c]; let garage = null;
  p.at(x, 0, z, turn, () => {
    maximalRects(cells).filter((r) => Math.min(r.w, r.h) > 5 || cells.length < 3).forEach((r) => addRoof({ skin: p, trim: p }, r, { shape, pitch, y: wall, toScene }));
    const walls = outline(cells), front = walls.filter((q) => q.axis === "h" && q.out === -1).sort((q, r) => (r.b - r.a) - (q.b - q.a)), port = !shed && !big ? front.filter((q) => q.b - q.a >= 18).sort((q, r) => q.at - r.at)[0] || front.find((q) => q.b - q.a >= 11) : null;
    const doorWall = front.find((q) => q !== port && q.b - q.a > 7) || port;
    walls.forEach((q) => {
      const len = q.b - q.a, mid = (q.a + q.b) / 2, [wx, wz] = q.axis === "h" ? toScene(mid, q.at) : toScene(q.at, mid), face = q.axis === "h" ? (q.out < 0 ? 0 : Math.PI) : q.out > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.at(wx, 0, wz, face, () => {
        const grow = q.axis === "h" ? 0.5 : -0.5; p.box("cladding", len + grow, wall + 0.6, 0.5, 0, -0.1, 0); p.box("foundation", len + grow + 0.1, 0.55, 0.6, 0, -0.1, 0);
        // Local +x follows the wall for the street side and runs against it for the back.
        const taken = []; let left = -len / 2 + 1.2;
        if (q === port) {
          const w = Math.min(16, len > 19 ? 16 : 9), side = rnd() < 0.5 ? -1 : 1, gx = len - w < 6 ? 0 : side * (len / 2 - w / 2 - 1.6); taken.push([gx - w / 2 - 1, gx + w / 2 + 1]);
          p.box("trim", w + 1, 7.6, 0.1, gx, 0, 0.3); p.box("garage", w, 7, 0.1, gx, 0.05, 0.36); for (let r = 1; r < 4; r++) p.box("trim", w, 0.05, 0.02, gx, r * 1.75, 0.42);
          const c = Math.cos(turn), s = Math.sin(turn), at = [wx + gx, wz + 0.3]; garage = { x: x + c * at[0] + s * at[1], z: z - s * at[0] + c * at[1], w, turn };
        }
        if (q === doorWall) {
          let dx = q === port ? (taken[0][0] + taken[0][1] > 0 ? taken[0][0] - 3 : taken[0][1] + 3) : (rnd() - 0.5) * (len - 7); dx = Math.max(-len / 2 + 2.4, Math.min(len / 2 - 2.4, dx));
          if (!taken.some(([m, n]) => dx > m - 1 && dx < n + 1)) { p.box("trim", 4, 7.5, 0.1, dx, 0.3, 0.3); p.box("door", 3, 6.8, 0.1, dx, 0.35, 0.36); p.box("concrete", 6, 0.35, 4, dx, 0, 2.2); taken.push([dx - 2.4, dx + 2.4]); if (rnd() < 0.55) { p.box("trim", 7.5, 0.6, 5.2, dx, 7.9, 2.7); for (const e of [-1, 1]) p.box("trim", 0.45, 7.9, 0.45, dx + e * 3.3, 0, 4.9); } }
        }
        if (shed && len < 9) return;
        const w = big ? 5 : q.axis === "h" ? 3 + Math.floor(rnd() * 3) : 3, gap = big ? 11 : q.axis === "h" ? 10 : 14, h = big ? 5 : 4.4; left += w / 2;
        for (let f = 0; f < floors; f++) for (let k = 0, n = Math.max(1, Math.floor((len - 3) / gap)); k < n; k++) { const wxx = n === 1 ? 0 : -len / 2 + (len / n) * (k + 0.5); if (len < w + 2.5 || (f === 0 && taken.some(([m, e]) => wxx + w / 2 + 0.8 > m && wxx - w / 2 - 0.8 < e))) continue; windowOn(p, wxx, (big ? 3.5 : 2.6) + f * (big ? 13 : 9.6), w, h); }
      });
    });
  });
  const roof = colour ? linear(colour) : linear(ROOFS[Math.floor(rnd() * ROOFS.length)]), light = Math.max(roof.r, roof.g, roof.b);
  // Photos show roofs in full sun, so bring them back to the colour of the material itself.
  if (colour) roof.multiplyScalar(Math.min(0.62, 0.42 / light));
  const metal = colour && light > 0.45;
  paint.add(p, { cladding: [shed ? "siding" : big ? "stucco" : kind, tint], roofing: [metal || big ? "metalRoof" : "shingleRoof", `#${roof.getHexString()}`], trim: ["trim", kind === "brick" ? "#efe9dd" : "#f7f5f0"], garage: ["trim", "#e9e4da"], door: ["trim", DOORS[Math.floor(rnd() * DOORS.length)]], pane: ["pane", "#ffffff"], concrete: ["concrete", "#ffffff"], foundation: ["concrete", "#b9b4aa"] });
  return garage;
}

/** Points along a path every `step` feet, with the direction to the side. */
function along(path, step) {
  const out = [];
  for (let i = 0; i < path.length - 1; i++) { const [a, b] = path[i], [c, d] = path[i + 1], l = Math.hypot(c - a, d - b); if (l < 0.5) continue; const n = Math.max(1, Math.round(l / step)); for (let k = 0; k <= (i === path.length - 2 ? n : n - 1); k++) out.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n, -(d - b) / l, (c - a) / l]); }
  // Corners share one side direction, so the edges of the road meet.
  return out.map((p, i) => { const q = out[Math.max(0, i - 1)], nx = p[2] + q[2], nz = p[3] + q[3], l = Math.hypot(nx, nz) || 1, k = Math.min(1.6, 2 / l); return [p[0], p[1], (nx / l) * k, (nz / l) * k]; });
}
const flat = (p, material, a, b, c, d, y) => p.face(material, [a, b, c, d].map(([x, z]) => [x, y, z]));

function addRoads(paint, scene) {
  const p = new Parts(), onRoad = (x, z, skip, more) => scene.streets.some((s) => s !== skip && s.name !== skip?.name && toPath(x, z, s.path).d < s.width / 2 + more);
  scene.streets.forEach((s) => {
    const pts = along(s.path, 8), h = s.width / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x, z, nx, nz] = pts[i], [u, v, mx, mz] = pts[i + 1];
      flat(p, "asphalt", [x + nx * h, z + nz * h], [u + mx * h, v + mz * h], [u - mx * h, v - mz * h], [x - nx * h, z - nz * h], 0.05);
      for (const e of [-1, 1]) {
        const a = [x + nx * h * e, z + nz * h * e], b = [u + mx * h * e, v + mz * h * e], cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (onRoad(cx, cz, s, 2)) continue;
        p.at(cx, 0, cz, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => { p.box("concrete", l + 0.05, 0.42, 0.55, 0, 0, 0); p.box("concrete", l + 0.05, 0.09, 1.6, 0, 0, -e * 0.9); });
      }
    }
  });
  // A sidewalk where the strip between the curb and the lots is wide enough for one.
  scene.parcels.forEach((q) => q.ring.forEach((a, i) => {
    const b = q.ring[(i + 1) % q.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 12) return;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = scene.streets.map((r) => ({ r, n: toPath(m[0], m[1], r.path) })).sort((c, d) => c.n.d - c.r.width / 2 - (d.n.d - d.r.width / 2))[0]; if (!s) return;
    const gap = s.n.d - s.r.width / 2, nx = (s.n.x - m[0]) / s.n.d, nz = (s.n.z - m[1]) / s.n.d, facing = Math.abs(((b[0] - a[0]) * nx + (b[1] - a[1]) * nz) / l); if (gap < 7 || gap > 26 || facing > 0.35) return;
    p.at(m[0] + nx * 3, 0, m[1] + nz * 3, -Math.atan2(b[1] - a[1], b[0] - a[0]), () => { p.box("concrete", l + 0.4, 0.14, 4, 0, 0, 0); for (let k = 5; k < l; k += 5) p.box("joint", 0.08, 0.02, 4, -l / 2 + k, 0.135, 0); });
  }));
  paint.add(p, { asphalt: ["asphalt", "#ffffff"], concrete: ["concrete", "#ffffff"], joint: ["concrete", "#8f8b84"] });
}

/** A drive from a garage door straight out to the nearest curb. */
export function driveTo(scene, g, wide = g.w + 1.5) {
  const dx = Math.sin(g.turn), dz = Math.cos(g.turn), sx = Math.cos(g.turn), sz = -Math.sin(g.turn); let reach = 0;
  for (let t = 2; t < 130; t += 1) { const x = g.x + dx * t, z = g.z + dz * t; if (scene.streets.some((s) => toPath(x, z, s.path).d < s.width / 2 + 0.3)) { reach = t; break; } }
  if (!reach) return null;
  const h = wide / 2, at = (o, t) => [g.x + sx * o + dx * t, g.z + sz * o + dz * t];
  return [at(-h, 0), at(-h - 0.5, reach - 3), at(-h - 3, reach), at(h + 3, reach), at(h + 0.5, reach - 3), at(h, 0)];
}

const seedOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/**
 * The whole street as merged meshes. `skip` holds ids of buildings to leave out, such as the one being replaced.
 * `colours` maps building ids to roof colours from the photo.
 */
export function buildStreet(scene, { skip = new Set(), colours = new Map(), fenced = true } = {}) {
  const homes = new Painter(), ground = new Painter(), solid = [], shown = scene.buildings.filter((b) => !skip.has(b.id)), drives = new Parts(), nearest = (x, z, name) => { const list = scene.streets.filter((s) => name && s.name && name.toUpperCase().includes(s.name.split(" ")[0])); return (list.length ? list : scene.streets).map((s) => toPath(x, z, s.path)).sort((a, b) => a.d - b.d)[0]; };
  addRoads(ground, scene);
  shown.forEach((b) => {
    const c = centre(b.ring), home = scene.parcels.find((p) => inside(p.ring, ...c)), n = nearest(...c, home?.address), first = home && onLot(home.ring, shown).every((o) => Math.abs(area(o.ring)) <= Math.abs(area(b.ring)));
    const garage = addHouse(homes, b, { toward: n ? [n.x, n.z] : [c[0], c[1] + 50], living: first ? home.living : 0, colour: colours.get(b.id), seed: seedOf(b.id) }); solid.push(b.ring);
    if (garage && first) { const d = driveTo(scene, garage); if (d) drives.face("concrete", d.map(([x, z]) => [x, 0.09, z])); }
  });
  ground.add(drives, { concrete: ["concrete", "#ffffff"] });
  // Back yard fences along shared lot lines, set back from the street, each drawn once.
  const fence = new Parts(), done = new Set();
  scene.parcels.filter((p) => { const a = Math.abs(area(p.ring)); return a > 3000 && a < 45000 && (p.living > 0 || p.id === scene.lot.id); }).forEach((p) => p.ring.forEach((a, i) => {
    const b = p.ring[(i + 1) % p.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 8); if (n < 1) return;
    const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, key = `${Math.round(x / 5)},${Math.round(z / 5)}`;
      if ([-1, 0, 1].some((q) => [-1, 0, 1].some((r) => done.has(`${Math.round(x / 5) + q},${Math.round(z / 5) + r}`))) && !done.has(`${key}#${p.id}`)) continue;
      if (scene.streets.some((s) => toPath(x, z, s.path).d < s.width / 2 + (s.name === scene.lot.street ? 62 : 48)) || shown.some((o) => inside(o.ring, x, z))) continue;
      if (!fenced && toPath(x, z, [...scene.lot.ring, scene.lot.ring[0]]).d < 3) continue;
      done.add(key); for (const q of [-1, 0, 1]) for (const r of [-1, 0, 1]) done.add(`${Math.round(x / 5) + q},${Math.round(z / 5) + r}#${p.id}`);
      fence.at(x, 0, z, turn, () => { fence.box("wood", l / n - 0.06, 5.7, 0.09, 0, 0.12, 0); fence.box("wood", l / n, 0.3, 0.16, 0, 1.1, 0.1); fence.box("wood", l / n, 0.3, 0.16, 0, 4.7, 0.1); fence.box("wood", 0.32, 6.1, 0.32, l / n / 2, 0, 0.1); });
    }
  }));
  homes.add(fence, { wood: ["fence", "#b39a7c"] });
  return { homes: homes.merge(), ground: ground.merge(), solid };
}

/** Pushes a walker out of any outline it is inside or touching. */
export function pushOut(rings, x, z, radius) {
  for (const r of rings) {
    if (x < r.x0 - radius || x > r.x1 + radius || z < r.z0 - radius || z > r.z1 + radius) continue;
    let best = { d: Infinity }; r.ring.forEach((a, i) => { const [c, d] = r.ring[(i + 1) % r.ring.length], ux = c - a[0], uz = d - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))), px = a[0] + ux * t, pz = a[1] + uz * t, q = Math.hypot(x - px, z - pz); if (q < best.d) best = { d: q, px, pz }; });
    const within = inside(r.ring, x, z); if (!within && best.d >= radius) continue;
    const l = best.d || 1, k = ((within ? -1 : 1) * radius) / l; x = best.px + (x - best.px) * k; z = best.pz + (z - best.pz) * k;
  }
  return [x, z];
}

/** Direction to the sun in San Antonio in spring, for an hour of the day. x is east, y up, z south. */
export function sunAt(hour, lat = 29.45) {
  const f = (lat * Math.PI) / 180, h = ((hour - 13.6) * 15 * Math.PI) / 180, up = Math.cos(f) * Math.cos(h);
  return [-Math.sin(h), up, Math.sin(f) * Math.cos(h)];
}
