/** Works out walls and openings from room rectangles. Shared by the 3D model, the editor and walking. */
import { interiorOpenings } from "../planner/planGenerator";

const E = 0.02;
export const roomAt = (rooms, x, y) => rooms.find((r) => x > r.x + E && x < r.x + r.w - E && y > r.y + E && y < r.y + r.h - E) || null;
const unique = (values) => [...new Set(values.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

/**
 * Straight wall pieces between room corners.
 * axis "h" runs along x at y = at; axis "v" runs along y at x = at.
 * `low` and `high` are the rooms on the smaller and larger coordinate side (null means outdoors).
 */
export function wallPieces(rooms) {
  const xs = unique(rooms.flatMap((r) => [r.x, r.x + r.w])), ys = unique(rooms.flatMap((r) => [r.y, r.y + r.h]));
  const out = [];
  const scan = (axis, lines, stops, look) => lines.forEach((at) => {
    let last = null;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (b - a < E * 3) continue;
      const mid = (a + b) / 2, low = look(mid, at - 0.06), high = look(mid, at + 0.06);
      if (low === high) { last = null; continue; }
      if (last && last.low === low && last.high === high && Math.abs(last.b - a) < E) last.b = b;
      else out.push((last = { axis, at, a, b, low, high, exterior: !low || !high }));
    }
  });
  scan("h", ys, xs, (m, c) => roomAt(rooms, m, c));
  scan("v", xs, ys, (m, c) => roomAt(rooms, c, m));
  return out;
}

export const alongX = (o) => o.side === "top" || o.side === "bottom";

/** Fills in what older plans leave out: door kinds, heights, and doors between rooms. */
export function normaliseStory(story) {
  const rooms = (story.rooms || []).filter((r) => r.w > 0.5 && r.h > 0.5);
  let doors = (story.doors || []).filter((d) => d.width > 0);
  if (!doors.some((d) => d.isExterior === false)) doors = [...doors, ...interiorOpenings(rooms)];
  doors = doors.map((d) => {
    const exterior = d.isExterior !== false;
    const near = exterior && rooms.find((r) => (alongX(d) ? d.x > r.x && d.x < r.x + r.w && (Math.abs(d.y - r.y) < 0.6 || Math.abs(d.y - r.y - r.h) < 0.6) : d.y > r.y && d.y < r.y + r.h && (Math.abs(d.x - r.x) < 0.6 || Math.abs(d.x - r.x - r.w) < 0.6)));
    const garage = d.isGarageDoor || (exterior && d.width >= 7 && near?.type === "garage");
    return { ...d, isExterior: exterior, isGarageDoor: !!garage, glass: exterior && !garage && d.width >= 5, height: d.height && d.height !== 7 ? d.height : garage ? 7.5 : 6.9 };
  });
  if (!doors.some((d) => d.isFrontDoor)) {
    const front = doors.find((d) => d.isExterior && !d.isGarageDoor && !d.glass);
    if (front) front.isFrontDoor = true;
  }
  const windows = (story.windows || []).map((w) => {
    const height = w.height || 4.5;
    return { ...w, height, sillHeight: w.sillHeight ?? Math.max(1, 7 - height) };
  });
  return { ...story, rooms, doors, windows, wallHeight: story.wallHeight || 9 };
}

/** Openings that fall on a wall piece, as spans along it. */
export function openingsOn(piece, openings) {
  return openings
    .filter((o) => alongX(o) === (piece.axis === "h") && Math.abs((piece.axis === "h" ? o.y : o.x) - piece.at) < 0.6)
    .map((o) => { const c = piece.axis === "h" ? o.x : o.y; return { o, a: Math.max(piece.a, c - o.width / 2), b: Math.min(piece.b, c + o.width / 2) }; })
    .filter((s) => s.b - s.a > 0.05)
    .sort((p, q) => p.a - q.a);
}

/**
 * Largest rectangles that fit in a set of rooms, leaving out anything under `above`.
 * Their roofs overlap into proper hips and valleys.
 */
export function maximalRects(rooms, above = []) {
  if (!rooms.length) return [];
  const all = [...rooms, ...above];
  const xs = unique(all.flatMap((r) => [r.x, r.x + r.w])), ys = unique(all.flatMap((r) => [r.y, r.y + r.h]));
  const full = xs.slice(1).map((x, i) => ys.slice(1).map((y, j) => {
    const mx = (xs[i] + x) / 2, my = (ys[j] + y) / 2;
    return !!roomAt(rooms, mx, my) && !roomAt(above, mx, my);
  }));
  const rects = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    let limit = ys.length - 1;
    for (let i2 = i; i2 < xs.length - 1; i2++) {
      let j2 = j;
      while (j2 < limit && full[i2][j2]) j2++;
      limit = j2;
      if (limit <= j) break;
      rects.push({ x: xs[i], y: ys[j], w: xs[i2 + 1] - xs[i], h: ys[limit] - ys[j] });
    }
  }
  const holds = (a, b) => a.x <= b.x + E && a.y <= b.y + E && a.x + a.w >= b.x + b.w - E && a.y + a.h >= b.y + b.h - E;
  return rects.filter((r, i) => !rects.some((q, k) => k !== i && holds(q, r) && (!holds(r, q) || k < i)));
}

export function bounds(stories) {
  const all = stories.flatMap((s) => s.rooms);
  const x0 = Math.min(...all.map((r) => r.x)), x1 = Math.max(...all.map((r) => r.x + r.w));
  const y0 = Math.min(...all.map((r) => r.y)), y1 = Math.max(...all.map((r) => r.y + r.h));
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0 };
}
