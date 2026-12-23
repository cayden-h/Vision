/** Finds a way on foot between two points on one floor, around walls and furniture. */
const CELL = 0.5;

const gap = (r, x, y) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
const clear = (rects, x, y, need) => !rects.some((r) => gap(r, x, y) < (r.soft ? need * 0.7 : need));

/** Points to walk through, or null when there is no way. Only `rooms` can be crossed, so the route stays indoors. */
export function findRoute(rects, rooms, from, to, need = 0.72) {
  const x0 = Math.min(...rooms.map((r) => r.x)), y0 = Math.min(...rooms.map((r) => r.y)), nx = Math.ceil((Math.max(...rooms.map((r) => r.x + r.w)) - x0) / CELL) + 1, ny = Math.ceil((Math.max(...rooms.map((r) => r.y + r.h)) - y0) / CELL) + 1;
  const open = new Uint8Array(nx * ny), point = (i) => ({ x: x0 + (i % nx) * CELL, y: y0 + Math.floor(i / nx) * CELL });
  for (let i = 0; i < open.length; i++) { const p = point(i); open[i] = rooms.some((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) && clear(rects, p.x, p.y, need) ? 1 : 0; }
  const nearest = (q) => { let best = -1, d = 4; for (let i = 0; i < open.length; i++) { if (!open[i]) continue; const p = point(i), e = Math.hypot(p.x - q.x, p.y - q.y); if (e < d) { d = e; best = i; } } return best; };
  const a = nearest(from), b = nearest(to); if (a < 0 || b < 0) return null;
  // Search outward from the goal, then step downhill from the start.
  const cost = new Float32Array(nx * ny).fill(Infinity); let edge = [b]; cost[b] = 0;
  const near = (i) => { const x = i % nx, y = Math.floor(i / nx), out = []; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny || !open[Y * nx + X]) continue; if (dx && dy && !(open[y * nx + X] && open[Y * nx + x])) continue; out.push([Y * nx + X, dx && dy ? 1.414 : 1]); } return out; };
  while (edge.length && cost[a] === Infinity) { const next = new Set(); edge.forEach((i) => near(i).forEach(([j, c]) => { if (cost[i] + c < cost[j] - 1e-3) { cost[j] = cost[i] + c; next.add(j); } })); edge = [...next]; }
  if (cost[a] === Infinity) return null;
  const path = [a]; for (let i = a; i !== b && path.length < 2000;) { i = near(i).reduce((m, [j]) => (cost[j] < cost[m] ? j : m), i); path.push(i); }
  // Drop points that can be cut in a straight line, so the walk does not zigzag.
  const pts = path.map(point), out = [pts[0]];
  const straight = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.25); for (let i = 1; i < n; i++) if (!clear(rects, p.x + ((q.x - p.x) * i) / n, p.y + ((q.y - p.y) * i) / n, need * 0.97)) return false; return true; };
  for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !straight(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}

const WORTH = { entry: 1, living: 1, dining: 1, kitchen: 1, office: 1, bedroom: 1, bathroom: 1, laundry: 0, closet: 0, hallway: 0, stair: 0, garage: 0 };
/** Rooms to visit on one floor, always going to the closest one left. */
export function tourStops(level) {
  const left = level.rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === "shop" || (WORTH[r.type] && r.w * r.h > 30)), out = [];
  const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2], first = left.findIndex(({ r }) => r.type === "entry" || r.type === "living");
  let now = left.splice(Math.max(0, first), 1)[0];
  while (now) { out.push(now.i); const [x, y] = mid(now.r); left.sort((a, b) => Math.hypot(mid(a.r)[0] - x, mid(a.r)[1] - y) - Math.hypot(mid(b.r)[0] - x, mid(b.r)[1] - y)); now = left.shift(); }
  return out;
}
