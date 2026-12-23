/**
 * Turns a plan into a house. Scene units are feet: x to the right, y up, and +z toward the street.
 * Plan y = 0 is the street side, so scene z = centre - plan y.
 */
import { Parts } from "./geometry";
import { addFurniture, itemType, CATALOG } from "./furniture";
import { addDecor } from "./decor";
import { addRoof } from "./roof";
import { bounds, maximalRects, normaliseStory, openingsOn, roomAt, wallPieces } from "./walls";

const HALF = 0.25; // half a wall, one skin on each side of the room line
export const FLOOR_GAP = 1; // floor structure between stories
const GROUND = -0.65;
const PRIVATE = new Set(["bedroom", "bathroom", "closet", "laundry", "office"]);
const TILED = new Set(["bathroom", "laundry"]);
const isShop = (r) => r?.type === "garage" || r?.kind === "shop";

export const wallHeightOf = (story) => (story.rooms.some((r) => r.kind === "shop") ? 15 : story.wallHeight || 9);

export function prepare(plan) {
  const stories = (plan.stories?.length ? plan.stories : [plan]).map(normaliseStory).filter((s) => s.rooms.length);
  const box = bounds(stories);
  let base = 0;
  const levels = stories.map((s) => { const height = wallHeightOf(s), l = { ...s, base, height, pieces: wallPieces(s.rooms) }; base += height + FLOOR_GAP; return l; });
  return { levels, box, toScene: (x, y) => [x - box.cx, box.cy - y], toPlan: (x, z) => [x + box.cx, box.cy - z] };
}

/** Scene turn that points local +z out of the wall on its low or high side. */
const outward = (piece, toHigh) => (piece.axis === "h" ? (toHigh ? Math.PI : 0) : toHigh ? Math.PI / 2 : -Math.PI / 2);

function casing(p, material, w, h, y, z, { sill = false, wide = 0.32 } = {}) {
  p.box(material, wide, h + (sill ? 0 : wide), 0.08, -w / 2 - wide / 2, y, z); p.box(material, wide, h + (sill ? 0 : wide), 0.08, w / 2 + wide / 2, y, z);
  p.box(material, sill ? w + wide * 2 : w, wide, 0.08, 0, y + h, z);
  if (sill) { p.box(material, w + wide * 2 + 0.2, 0.12, 0.3, 0, y - 0.12, z + Math.sign(z) * 0.08); p.box(material, w + wide * 2, 0.26, 0.07, 0, y - 0.38, z); }
}

function addWindow({ trim, inside }, w, h, y, plain) {
  const f = 0.16, d = 0.24;
  // Frame, one middle rail, and an upright for every 3 ft.
  for (const s of [-1, 1]) trim.box("frame", f, h, d, s * (w / 2 - f / 2), y, 0);
  trim.box("frame", w, f, d, 0, y, 0); trim.box("frame", w, f, d, 0, y + h - f, 0);
  const n = Math.max(1, Math.round(w / 2.7));
  for (let i = 1; i < n; i++) trim.box("frame", 0.12, h, 0.18, -w / 2 + (w / n) * i, y, 0);
  if (!plain && h > 3) trim.box("frame", w, 0.1, 0.16, 0, y + h * 0.5, 0);
  trim.box("glass", w - f, h - f, 0.03, 0, y + f / 2, 0);
  casing(trim, "trim", w, h, y, HALF + 0.03, { sill: true }); casing(inside, "white", w, h, y, -HALF - 0.03, { sill: true, wide: 0.26 });
}

function addPanelDoor(p, w, h, material) {
  // Hinge at x = 0, leaf along +x.
  p.box(material, w, h, 0.13, w / 2, 0.03, 0, 0.01);
  for (const s of [-1, 1]) {
    for (const [y, ph] of [[0.7, h * 0.36], [h * 0.36 + 1.15, h - h * 0.36 - 1.75]]) for (const c of w > 2.2 ? [0.29, 0.71] : [0.5]) p.box(material, w * (w > 2.2 ? 0.32 : 0.62), ph, 0.03, w * c, y, s * 0.07, 0.012);
    p.tube("brass", 0.09, 0.05, w - 0.25, 3.05, s * 0.09, { axis: "z", sides: 14 }); p.ball("brass", 0.095, w - 0.25, 3.05, s * 0.2);
  }
}

function addStory(g, level, index, levels, toScene) {
  const { rooms, doors, windows, pieces, base, height } = level;
  const upper = levels[index + 1], below = levels[index - 1];
  const place = (parts, x, y, turn, fn) => { const [sx, sz] = toScene(x, y); parts.at(sx, base, sz, turn, fn); };
  const slab = (parts, material, r, y, h, grow = 0) => { const [sx, sz] = toScene(r.x + r.w / 2, r.y + r.h / 2); parts.box(material, r.w + grow * 2, h, r.h + grow * 2, sx, base + y, sz); };
  const stairAbove = (r) => r.type === "stair";

  rooms.forEach((r) => {
    if (index === 0) slab(g.foundation, "foundation", r, GROUND - 0.6, 0.6 - GROUND - 0.12, 0.2);
    if (index > 0 && stairAbove(r) && roomAt(below.rooms, r.x + r.w / 2, r.y + r.h / 2)?.type === "stair") return;
    slab(g.floors, isShop(r) ? "garageFloor" : TILED.has(r.type) ? "tile" : "floor", r, -0.12, 0.12);
  });
  rooms.forEach((r) => {
    if (upper && r.type === "stair") return;
    slab(index === levels.length - 1 ? g.topCeiling : g.ceilings, "ceiling", r, height, 0.1);
  });

  const all = [...doors, ...windows.map((w) => ({ ...w, isWindow: true }))];
  pieces.forEach((piece) => {
    const { axis, at, a, b, low, high, exterior } = piece;
    const spans = openingsOn(piece, all);
    const mid = (a + b) / 2, tall = upper && roomAt(upper.rooms, axis === "h" ? mid : at + (low ? -0.3 : 0.3), axis === "h" ? at + (low ? -0.3 : 0.3) : mid);
    /** Box along the wall. s0..s1 along it, o0..o1 across it. */
    const block = (parts, material, s0, s1, o0, o1, y0, y1) => {
      if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
      const [x, z] = axis === "h" ? toScene((s0 + s1) / 2, at + (o0 + o1) / 2) : toScene(at + (o0 + o1) / 2, (s0 + s1) / 2);
      parts.box(material, axis === "h" ? s1 - s0 : o1 - o0, y1 - y0, axis === "h" ? o1 - o0 : s1 - s0, x, base + y0, z);
    };
    /** Fills the wall around its openings. */
    const around = (s0, s1, y1, fn) => {
      let s = s0;
      spans.forEach(({ o, a: p, b: q }) => {
        const bottom = o.isWindow ? o.sillHeight : 0, top = Math.min(y1, bottom + o.height);
        fn(s, p, 0, y1); fn(p, q, 0, bottom); fn(p, q, top, y1); s = Math.max(s, q);
      });
      fn(s, s1, 0, y1);
    };

    [[low, -HALF, 0], [high, 0, HALF]].forEach(([room, o0, o1]) => {
      if (room) {
        const material = isShop(room) ? "drywall" : "paint";
        around(a, b, height, (s0, s1, y0, y1) => block(g.inner, material, s0, s1, o0, o1, y0, y1));
        // An upper stairwell has no floor of its own, so it gets no baseboard either.
        const overStairs = index > 0 && stairAbove(room) && roomAt(below.rooms, room.x + room.w / 2, room.y + room.h / 2)?.type === "stair";
        if (!isShop(room) && !overStairs) {
          let s = a; const [b0, b1] = o0 < 0 ? [-HALF - 0.05, -HALF] : [HALF, HALF + 0.05];
          [...spans.filter((q) => !q.o.isWindow), { a: b, b }].forEach((q) => { block(g.trimIn, "white", s, q.a - (q.a === b ? 0 : 0.3), b0, b1, 0, 0.45); s = q.b + 0.3; });
        }
        return;
      }
      // Outer skin. Only the walls that run along x fill the outside corners, so nothing overlaps.
      const out = o0 < 0 ? -0.1 : 0.1, extend = (end, dir) => {
        const beyond = (o) => (axis === "h" ? roomAt(rooms, end + dir * 0.1, at + o) : roomAt(rooms, at + o, end + dir * 0.1));
        return !beyond(out) && !beyond(-out);
      };
      const c0 = extend(a, -1), c1 = extend(b, 1), s0 = a - (axis === "h" && c0 ? HALF : 0), s1 = b + (axis === "h" && c1 ? HALF : 0);
      around(s0, s1, tall ? height + FLOOR_GAP : height + 0.1, (p, q, y0, y1) => block(g.outer, "cladding", p, q, o0, o1, y0, y1));
      if (index === 0) block(g.foundation, "foundation", s0, s1, o0 * 1.1, o1 * 1.1, GROUND - 0.6, -0.02);
      const topY = tall ? height + FLOOR_GAP : height + 0.1, e0 = o0 < 0 ? -HALF - 0.05 : HALF, e1 = o0 < 0 ? -HALF : HALF + 0.05;
      if (c0) block(g.trimOut, "trim", s0 - (axis === "h" ? 0.05 : HALF), s0 + 0.35, e0, e1, 0, topY);
      if (c1) block(g.trimOut, "trim", s1 - 0.35, s1 + (axis === "h" ? 0.05 : HALF), e0, e1, 0, topY);
      if (index > 0) block(g.trimOut, "trim", s0, s1, e0, e1, -0.5, 0);
    });

    // Studs, plates and headers.
    around(a, b, height, (s0, s1, y0, y1) => {
      if (s1 - s0 < 0.05 || y1 - y0 < 0.05) return;
      block(g.framing, "oakWood", s0, s1, -0.15, 0.15, y0, Math.min(y1, y0 + 0.13)); block(g.framing, "oakWood", s0, s1, -0.15, 0.15, Math.max(y0, y1 - 0.13), y1);
      for (let s = s0 + 0.07; s < s1; s += 1.33) block(g.framing, "oakWood", s - 0.06, s + 0.06, -0.15, 0.15, y0, y1);
      block(g.framing, "oakWood", s1 - 0.12, s1, -0.15, 0.15, y0, y1);
    });
    if (exterior) around(a, b, height, (s0, s1, y0, y1) => block(g.insulation, "insulation", s0, s1, low ? -0.14 : 0.02, low ? -0.02 : 0.14, y0, y1));

    spans.forEach(({ o, a: s0, b: s1 }) => {
      const c = (s0 + s1) / 2, w = s1 - s0, x = axis === "h" ? c : at, y = axis === "h" ? at : c;
      if (o.isWindow) { place(g.trimOut, x, y, outward(piece, !high), () => g.trimIn && place(g.trimIn, x, y, outward(piece, !high), () => addWindow({ trim: g.trimOut, inside: g.trimIn }, w, o.height, o.sillHeight, level.style === "Modern"))); return; }
      if (exterior) {
        const turn = outward(piece, !high);
        place(g.trimOut, x, y, turn, (p) => { casing(p, "trim", w, o.height, 0, HALF + 0.03, { wide: 0.36 }); for (const s of [-1, 1]) p.box("trim", 0.05, o.height, 0.5, s * (w / 2 - 0.025), 0, 0); p.box("trim", w, 0.05, 0.5, 0, o.height - 0.05, 0); p.box("concrete", w, 0.06, 0.6, 0, 0, 0.05); });
        place(g.trimIn, x, y, turn, (p) => !isShop(low || high) && casing(p, "white", w, o.height, 0, -HALF - 0.03, { wide: 0.28 }));
        const [sx, sz] = toScene(x, y);
        g.exits.push({ x: sx, y: base, z: sz, turn, w, h: o.height, planX: x, planY: y, level: index, kind: o.isGarageDoor ? "garage" : o.glass ? "glass" : "door", front: !!o.isFrontDoor });
        return;
      }
      const turn = outward(piece, true), wide = o.open || w > 3.6;
      place(g.trimIn, x, y, turn, (p) => {
        casing(p, "white", w, o.height, 0, HALF + 0.03, { wide: 0.28 }); casing(p, "white", w, o.height, 0, -HALF - 0.03, { wide: 0.28 });
        for (const s of [-1, 1]) p.box("white", 0.05, o.height, 0.5, s * (w / 2 - 0.025), 0, 0); p.box("white", w, 0.05, 0.5, 0, o.height - 0.05, 0);
        if (wide) return;
        // Doors rest open inside the smaller, private room, hinged at the end nearest a corner.
        const toHigh = PRIVATE.has(high.type) && !(PRIVATE.has(low.type) && high.type === "bedroom");
        const room = toHigh ? high : low, start = axis === "h" ? room.x : room.y, len = axis === "h" ? room.w : room.h;
        const nearStart = c - start < start + len - c;
        // Turned to face the high side, local +x points to the start of a wall along x and to the end of a wall along y.
        const end = (nearStart === (axis === "h") ? 1 : -1) * (w / 2 - 0.06), dirZ = toHigh ? 1 : -1;
        const swing = 1.45, leaf = w - 0.12;
        p.at(end, 0, dirZ * 0.12, end > 0 ? Math.PI + dirZ * swing : -dirZ * swing, () => addPanelDoor(p, leaf, o.height - 0.08, "white"));
      });
    });
  });

  // Stairs climb from the end nearest their doorway on this floor.
  if (upper) rooms.filter((r) => r.type === "stair").forEach((r) => {
    addStairs(g, stairRun(r, level), base, height + FLOOR_GAP, toScene);
    // Closes the edges of the floor between the two stories, all around the stairwell.
    const [cx, cz] = toScene(r.x + r.w / 2, r.y + r.h / 2), y = base + height - 0.01, tall = FLOOR_GAP;
    for (const e of [-1, 1]) { g.inner.box("paint", r.w, tall, HALF, cx, y, cz + e * (r.h / 2 - HALF / 2)); g.inner.box("paint", HALF, tall, r.h, cx + e * (r.w / 2 - HALF / 2), y, cz); }
  });

  (level.placed_items || []).forEach((it) => {
    if (it.isRoom) return;
    g.furniture.at(0, base, 0, 0, () => addFurniture(g.furniture, it, rooms, toScene));
  });
}

/** Where a stair starts and which way it climbs, in plan feet. */
export function stairRun(r, level) {
  const vertical = r.h >= r.w, len = vertical ? r.h : r.w;
  const door = level.doors.find((d) => !d.isExterior && d.x >= r.x - 0.6 && d.x <= r.x + r.w + 0.6 && d.y >= r.y - 0.6 && d.y <= r.y + r.h + 0.6);
  const along = door ? (vertical ? door.y - r.y : door.x - r.x) : 0;
  return { r, vertical, len, up: along <= len / 2 };
}
/** 0 at the bottom step and 1 at the top, for a point in plan feet. */
export function stairProgress({ r, vertical, len, up }, x, y) {
  const t = Math.min(1, Math.max(0, ((vertical ? y - r.y : x - r.x) - 0.4) / (len - 0.8)));
  return up ? t : 1 - t;
}
function addStairs(g, run, base, rise, toScene) {
  const { r, vertical, len, up } = run, n = Math.round(rise / 0.62), step = (len - 0.6) / n, width = (vertical ? r.w : r.h) - 0.6;
  for (let i = 0; i < n; i++) {
    const s = 0.3 + step * (i + 0.5), at = up ? s : len - s, [x, z] = vertical ? toScene(r.x + r.w / 2, r.y + at) : toScene(r.x + at, r.y + r.h / 2);
    const h = (rise / n) * (i + 1), body = Math.min(h - 0.1, 1.3);
    g.trimIn.box("white", vertical ? width : step, body, vertical ? step : width, x, base + h - 0.1 - body, z);
    g.trimIn.box("floor", vertical ? width : step + 0.1, 0.1, vertical ? step + 0.1 : width, x, base + h - 0.1, z);
  }
}

function addPorch(g, exit, levels, finishes) {
  if (exit.level !== 0) return;
  const p = g.porch, open = (depth) => !roomAt(levels[0].rooms, ...exit.outside(depth));
  p.at(exit.x, 0, exit.z, exit.turn, () => {
    if (exit.kind === "garage") return;
    if (exit.kind === "glass") {
      p.box("concrete", exit.w + 9, 0.5, 11, 0, GROUND, 5.75); 
      p.at(1.5, GROUND + 0.5, 6.4, 0, () => { p.box("oakWood", 5.4, 0.13, 2.8, 0, 2.35, 0, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("oakWood", 0.2, 2.35, 0.2, a * 2.4, 0, b * 1.1); for (const x of [-1.3, 1.3]) for (const s of [-1, 1]) { p.box("cushion", 1.6, 0.2, 1.5, x, 1.4, s * 2.3, 0.06); p.box("black", 1.6, 1.3, 0.08, x, 1.6, s * 3.05); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("black", 0.07, 1.4, 0.07, x + a * 0.72, 0, s * 2.3 + b * 0.68); } });
      return;
    }
    const w = exit.front ? 8 : 4.5, d = exit.front ? 5.5 : 3.5;
    p.box("concrete", w, 0.5, d, 0, GROUND + 0.05, d / 2 + 0.25); p.box("concrete", w * 0.7, 0.28, 1.2, 0, GROUND, d + 0.8);
    p.box("rugDark", 2.6, 0.06, 1.5, 0, GROUND + 0.55, 1.4);
    if (!exit.front || !open(3)) return;
    const h = levels[0].height, y = h - 0.55;
    for (const s of [-1, 1]) { p.box("trim", 0.5, y - GROUND - 0.55, 0.5, s * (w / 2 - 0.45), GROUND + 0.55, d - 0.25); p.box("trim", 0.75, 0.3, 0.75, s * (w / 2 - 0.45), GROUND + 0.55, d - 0.25); p.box("trim", 0.75, 0.25, 0.75, s * (w / 2 - 0.45), y - 0.25, d - 0.25); }
    if (finishes.roofShape === "flat") { p.box("trim", w + 0.8, 0.6, d + 0.8, 0, y, d / 2 + 0.2); p.box("roofing", w + 0.5, 0.05, d + 0.5, 0, y + 0.6, d / 2 + 0.2); }
    else {
      const rise = Math.max(1.5, finishes.pitch * (w / 2 + 0.6)), ww = w / 2 + 0.6, z1 = d + 0.6, z0 = -3.5, up = Math.hypot(ww, rise), Y = y + 0.55;
      p.box("trim", w, 0.55, 0.35, 0, y, d - 0.25); for (const s of [-1, 1]) p.box("trim", 0.35, 0.55, d, s * (w / 2 - 0.45), y, d / 2);
      p.box("trim", w + 1.1, 0.06, d + 0.4, 0, y + 0.5, d / 2 + 0.25);
      p.face("roofing", [[ww, Y, z1], [ww, Y, z0], [0, Y + rise, z0], [0, Y + rise, z1]], [[0, 0], [z1 - z0, 0], [z1 - z0, up], [0, up]]);
      p.face("roofing", [[-ww, Y, z0], [-ww, Y, z1], [0, Y + rise, z1], [0, Y + rise, z0]], [[0, 0], [z1 - z0, 0], [z1 - z0, up], [0, up]]);
      p.face("cladding", [[-ww + 0.2, Y, z1 - 0.5], [ww - 0.2, Y, z1 - 0.5], [0, Y + rise - 0.1, z1 - 0.5]]);
      for (const s of [-1, 1]) { const q = [[s * ww, Y - 0.4, z1], [0, Y + rise - 0.4, z1], [0, Y + rise + 0.03, z1], [s * ww, Y + 0.03, z1]]; p.face("trim", s < 0 ? q : q.reverse()); }
    }
    p.at(w / 2 - 1.6, 0, 0.3, 0, () => { p.box("black", 0.35, 0.12, 0.4, 0, 6.6, 0.1); p.box("lamp", 0.28, 0.6, 0.28, 0, 6, 0.15); });
  });
}

/** Builds every part of the house, grouped so stages and cutaways can show or hide them. */
export function buildHouse(plan, finishes) {
  const { levels, box, toScene, toPlan } = prepare(plan);
  const NAMES = ["foundation", "floors", "ceilings", "topCeiling", "framing", "insulation", "inner", "outer", "trimIn", "trimOut", "furniture"];
  const exits = [], models = [];
  const perLevel = levels.map((level, i) => {
    const g = Object.fromEntries(NAMES.map((n) => [n, new Parts()])); g.exits = exits;
    addStory(g, level, i, levels, toScene);
    addDecor(level, i, { levels, toScene }, { ceiling: i === levels.length - 1 ? g.topCeiling : g.ceilings, furniture: g.furniture });
    models.push({ furniture: g.furniture.models, ceiling: [...g.ceilings.models, ...g.topCeiling.models] });
    return Object.fromEntries(NAMES.map((n) => [n, g[n].merge()]));
  });
  exits.forEach((e) => { e.outside = (d) => { const [x, y] = [e.x + Math.sin(e.turn) * d, e.z + Math.cos(e.turn) * d]; return toPlan(x, y); }; });

  const roof = new Parts(), roofFrame = new Parts(), roofTrim = new Parts(), lower = { roof: new Parts(), frame: new Parts(), trim: new Parts() }, porch = new Parts();
  levels.forEach((level, i) => {
    const above = levels[i + 1]?.rooms || [], top = i === levels.length - 1;
    const target = top ? { skin: roof, trim: roofTrim, frame: roofFrame } : { skin: lower.roof, trim: lower.trim, frame: lower.frame };
    maximalRects(level.rooms, above).forEach((r) => {
      if (!top && Math.min(r.w, r.h) < 1) return;
      const touch = (x, y) => !!roomAt(above, x, y), mx = r.x + r.w / 2, my = r.y + r.h / 2;
      addRoof(target, r, { shape: finishes.roofShape, pitch: finishes.pitch, y: level.base + level.height, toScene, open: { left: touch(r.x - 0.3, my), right: touch(r.x + r.w + 0.3, my), front: touch(mx, r.y - 0.3), back: touch(mx, r.y + r.h + 0.3) } });
    });
  });
  exits.forEach((e) => addPorch({ porch }, e, levels, finishes));

  const top = levels[levels.length - 1];
  return {
    levels, box, toScene, toPlan, exits, perLevel, models, height: top.base + top.height,
    roof: roof.merge(), roofTrim: roofTrim.merge(), roofFrame: roofFrame.merge(),
    lowerRoof: lower.roof.merge(), lowerTrim: lower.trim.merge(), lowerFrame: lower.frame.merge(), porch: porch.merge(),
    ground: GROUND,
  };
}

export function disposeHouse(house) {
  const all = [...house.perLevel.flatMap((l) => Object.values(l).flat()), ...["roof", "roofTrim", "roofFrame", "lowerRoof", "lowerTrim", "lowerFrame", "porch"].flatMap((k) => house[k])];
  all.forEach((m) => m.geometry.dispose());
}

// ── Walking ──────────────────────────────────────────────────────────────────

/** Walls and furniture a person cannot walk through, as plan rectangles for each story. */
export function blockers(house) {
  return house.levels.map((level) => {
    const out = [];
    level.pieces.forEach((p) => {
      let s = p.a - HALF;
      const add = (a, b) => b - a > 0.05 && out.push(p.axis === "h" ? { x: a, y: p.at - HALF, w: b - a, h: HALF * 2 } : { x: p.at - HALF, y: a, w: HALF * 2, h: b - a });
      openingsOn(p, level.doors.filter((d) => !d.isGarageDoor)).forEach((q) => { add(s, q.a); s = q.b; });
      add(s, p.b + HALF);
    });
    (level.placed_items || []).forEach((it) => { const c = CATALOG[itemType(it)]; if (!it.isRoom && !["door", "window", "stair", "note"].includes(it.type) && !c?.flat && !["lamp", "wardrobe"].includes(itemType(it))) out.push({ x: it.x, y: it.y, w: it.w, h: it.h, soft: true }); });
    return out;
  });
}

/** Moves a circle through plan space, sliding along anything it touches. */
export function slide(rects, x, y, radius) {
  for (let pass = 0; pass < 3; pass++) rects.forEach((r) => {
    const rad = r.soft ? radius * 0.6 : radius, nx = Math.min(r.x + r.w, Math.max(r.x, x)), ny = Math.min(r.y + r.h, Math.max(r.y, y)), dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy);
    if (d >= rad) return;
    if (d > 1e-4) { x = nx + (dx / d) * rad; y = ny + (dy / d) * rad; return; }
    const out = [[x - r.x + rad, -1, 0], [r.x + r.w - x + rad, 1, 0], [y - r.y + rad, 0, -1], [r.y + r.h - y + rad, 0, 1]].sort((a, b) => a[0] - b[0])[0];
    x += out[1] * out[0]; y += out[2] * out[0];
  });
  return [x, y];
}
