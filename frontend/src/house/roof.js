/** Roof shapes over one rectangle, drawn along local x with the ridge in the middle. */
import * as THREE from "three";

const WOOD = "oakWood";

function beam(p, a, b, w, h) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
  if (len < 0.4) return;
  const g = new THREE.BoxGeometry(w, h, len);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
  p.add(WOOD, g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2));
}

/**
 * @param skin   Parts for the covering, or null
 * @param frame  Parts for rafters, or null
 * @param L, S   length and span between walls
 * @param ends   [{ over, hip }, { over, hip }] at -x and +x
 * @param sides  [over, over] at -z and +z
 */
function pitched({ skin, trim, frame }, { L, S, ends, sides, pitch, y }) {
  const heel = 0.5, e = y + heel;
  const x0 = -L / 2 - ends[0].over, x1 = L / 2 + ends[1].over, z0 = -S / 2 - sides[0], z1 = S / 2 + sides[1];
  const zm = (z0 + z1) / 2, half = (z1 - z0) / 2, top = e + pitch * half, slope = Math.hypot(1, pitch);
  const room = (x1 - x0) / 2;
  const h0 = ends[0].hip ? Math.min(half, room) : 0, h1 = ends[1].hip ? Math.min(half, room) : 0;
  const r0 = x0 + h0, r1 = x1 - h1;
  if (skin) {
    const up = half * slope;
    skin.face("roofing", [[x0, e, z1], [x1, e, z1], [r1, top, zm], [r0, top, zm]], [[x0, 0], [x1, 0], [r1, up], [r0, up]]);
    skin.face("roofing", [[x1, e, z0], [x0, e, z0], [r0, top, zm], [r1, top, zm]], [[-x1, 0], [-x0, 0], [-r0, up], [-r1, up]]);
    if (h0) skin.face("roofing", [[x0, e, z0], [x0, e, z1], [r0, top, zm]], [[z0, 0], [z1, 0], [zm, up]]);
    if (h1) skin.face("roofing", [[x1, e, z1], [x1, e, z0], [r1, top, zm]], [[-z1, 0], [-z0, 0], [-zm, up]]);
    // Ridge and hip caps hide the seams between faces.
    const cap = (a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), n = d.length(); if (n < 0.5) return; const g = new THREE.CylinderGeometry(0.17, 0.17, n, 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); skin.add("roofing", g.translate((A.x + B.x) / 2, (A.y + B.y) / 2 - 0.05, (A.z + B.z) / 2)); };
    cap([r0, top, zm], [r1, top, zm]);
    if (h0) { cap([x0, e, z0], [r0, top, zm]); cap([x0, e, z1], [r0, top, zm]); }
    if (h1) { cap([x1, e, z0], [r1, top, zm]); cap([x1, e, z1], [r1, top, zm]); }
    // Gable ends: wall up to the roof, plus boards along the slope.
    [[0, h0, x0, -1], [1, h1, x1, 1]].forEach(([i, hip, edge, dir]) => {
      if (hip) return;
      const wx = dir * (L / 2) + (ends[i].over ? dir * 0.25 : 0), a = -S / 2 - (sides[0] ? 0.25 : 0), b = S / 2 + (sides[1] ? 0.25 : 0);
      const at = (z) => top - Math.abs(z - zm) * pitch - 0.06;
      const pts = [[wx, y, a], [wx, y, b], [wx, at(b), b], [wx, at(zm), zm], [wx, at(a), a]];
      skin.face("cladding", dir < 0 ? pts : pts.reverse());
      if (!ends[i].over) return;
      for (const z of [z0, z1]) { const q = [[edge, e - 0.5, z], [edge, top - 0.5, zm], [edge, top + 0.03, zm], [edge, e + 0.03, z]]; trim.face("trim", (z === z0) === dir < 0 ? q.reverse() : q); trim.face("trim", ((z === z0) === dir < 0 ? q : [...q].reverse()).map(([x, yy, zz]) => [x - dir * 0.14, yy, zz])); }
    });
  }
  if (trim) {
    trim.box("trim", x1 - x0, 0.5, 0.12, (x0 + x1) / 2, e - 0.48, z1 - 0.05); trim.box("trim", x1 - x0, 0.5, 0.12, (x0 + x1) / 2, e - 0.48, z0 + 0.05);
    if (h0) trim.box("trim", 0.12, 0.5, z1 - z0 - 0.2, x0 + 0.05, e - 0.48, zm);
    if (h1) trim.box("trim", 0.12, 0.5, z1 - z0 - 0.2, x1 - 0.05, e - 0.48, zm);
    trim.box("trim", x1 - x0 - 0.1, 0.05, z1 - z0 - 0.1, (x0 + x1) / 2, e - 0.44, zm);
  }
  if (frame) {
    for (let x = x0 + 0.1; x <= x1 - 0.05; x += 2) {
      const run = Math.min(half, h0 ? x - x0 : half, h1 ? x1 - x : half);
      beam(frame, [x, e - 0.3, z1], [x, e - 0.3 + run * pitch, z1 - run], 0.13, 0.55); beam(frame, [x, e - 0.3, z0], [x, e - 0.3 + run * pitch, z0 + run], 0.13, 0.55);
      frame.box(WOOD, 0.13, 0.5, z1 - z0, x, y, zm);
    }
    for (let z = z0 + 0.1; z <= z1; z += 2) { const run = half - Math.abs(z - zm); if (h0) beam(frame, [x0, e - 0.3, z], [x0 + run, e - 0.3 + run * pitch, z], 0.13, 0.55); if (h1) beam(frame, [x1, e - 0.3, z], [x1 - run, e - 0.3 + run * pitch, z], 0.13, 0.55); }
    beam(frame, [r0, top - 0.35, zm], [r1, top - 0.35, zm], 0.14, 0.7);
  }
}

/**
 * Roof over a rectangle of plan feet. `open` marks sides that meet a taller wall instead of open air.
 */
export function addRoof(target, rect, { shape, pitch, y, toScene, open = {} }) {
  const [cx, cz] = toScene(rect.x + rect.w / 2, rect.y + rect.h / 2);
  const over = shape === "gable" ? 1.2 : 1.6;
  const o = { left: open.left ? 0 : over, right: open.right ? 0 : over, front: open.front ? 0 : over, back: open.back ? 0 : over };
  if (shape === "flat") {
    const w = rect.w + o.left + o.right, d = rect.h + o.front + o.back, x = cx + (o.right - o.left) / 2, z = cz + (o.front - o.back) / 2;
    target.skin?.box("roofing", w - 0.5, 0.12, d - 0.5, x, y + 0.98, z);
    target.trim?.box("trim", w, 0.95, d, x, y + 0.06, z);
    if (target.frame) for (let i = 0; i <= w; i += 1.6) target.frame.box(WOOD, 0.13, 0.85, d, x - w / 2 + i, y, z);
    return;
  }
  const alongX = rect.w >= rect.h, hip = shape === "hip", end = (side) => ({ over: o[side], hip: hip && !open[side] });
  const spec = { pitch, y, ...(alongX
    ? { L: rect.w, S: rect.h, ends: [end("left"), end("right")], sides: [o.back, o.front] }
    : { L: rect.h, S: rect.w, ends: [end("front"), end("back")], sides: [o.left, o.right] }) };
  // Turn every target the same way, then draw once.
  const list = [...new Set([target.skin, target.trim, target.frame].filter(Boolean))];
  const nest = (i) => (i === list.length ? pitched(target, spec) : list[i].at(cx, 0, cz, alongX ? 0 : Math.PI / 2, () => nest(i + 1)));
  nest(0);
}
