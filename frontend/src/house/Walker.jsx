import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { findRoute, tourStops } from "./route";
import { blockers, FLOOR_GAP, slide, stairProgress, stairRun } from "./buildHouse";

const EYE = 5.4, RADIUS = 0.62, SPEED = 7.5;
const KEYS = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", KeyD: "r", ArrowLeft: "tl", ArrowRight: "tr", KeyQ: "tl", KeyE: "tr" };
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));

/** Open floor nearest a point, so you never start inside a sofa. */
function clearSpot(rects, room, x, y) {
  let best = null;
  for (let i = 0; i < 400; i++) {
    const px = room.x + 1 + ((i % 20) / 19) * (room.w - 2), py = room.y + 1 + (Math.floor(i / 20) / 19) * (room.h - 2);
    const room2 = Math.min(...rects.map((r) => Math.hypot(Math.max(r.x - px, 0, px - r.x - r.w), Math.max(r.y - py, 0, py - r.y - r.h))));
    const score = Math.min(room2, 2.5) * 3 - Math.hypot(px - x, py - y) * 0.35;
    if (!best || score > best.score) best = { x: px, y: py, score };
  }
  return best;
}

/** The longest clear view from a spot, so every room opens on something worth seeing. */
function bestView(rects, x, y) {
  let best = { yaw: 0, d: -1 };
  for (let i = 0; i < 24; i++) {
    const yaw = (i / 24) * Math.PI * 2, dx = -Math.sin(yaw), dy = Math.cos(yaw); let d = 0;
    for (const off of [-0.35, 0, 0.35]) { const a = yaw + off, ax = -Math.sin(a), ay = Math.cos(a); let t = 0; while (t < 26 && !rects.some((r) => !r.soft && x + ax * t > r.x && x + ax * t < r.x + r.w && y + ay * t > r.y && y + ay * t < r.y + r.h)) t += 0.5; d += t; }
    if (d > best.d) best = { yaw, d, dx, dy };
  }
  return best.yaw;
}

/** Where a photographer would stand: back against one side, with the furniture and a window in frame. */
function photoSpot(level, rects, room) {
  const inside = (o, pad) => o.x > room.x - pad && o.x < room.x + room.w + pad && o.y > room.y - pad && o.y < room.y + room.h + pad;
  const things = (level.placed_items || []).map((i) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2, tall: /rack|bookcase|wardrobe|fridge/.test(i.type), value: Math.min(30, i.w * i.h) })).filter((o) => inside(o, 0));
  if (!things.length) return null;
  things.push(...(level.windows || []).filter((o) => inside(o, 0.6)).map((o) => ({ x: o.x, y: o.y, value: 9 })));
  let best = null;
  for (let i = 0; i < 100; i++) {
    const px = room.w > 11 ? 2 : 1.3, py = room.h > 11 ? 2 : 1.3, x = room.x + px + ((i % 10) / 9) * (room.w - px * 2), y = room.y + py + (Math.floor(i / 10) / 9) * (room.h - py * 2);
    const near = Math.min(...rects.map((r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)) + (r.soft ? 0 : 1.2)));
    if (near < 0.9 || (near < 2.1 && rects.some((r) => !r.soft && Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)) < 0.9))) continue;
    for (let k = 0; k < 24; k++) {
      const yaw = (k / 24) * Math.PI * 2, fx = -Math.sin(yaw), fy = Math.cos(yaw); let score = -8 * Math.max(0, 2.4 - near);
      for (const t of things) { const dx = t.x - x, dy = t.y - y, d = Math.hypot(dx, dy), c = (dx * fx + dy * fy) / (d || 1); if (t.tall && c > 0.5 && d < 11) score -= 40; else if (c > 0.72) score += t.value * c * Math.min(1, d / 7); else if (d < 3) score -= 2; }
      if (!best || score > best.score) best = { x, y, yaw, score };
    }
  }
  return best;
}

/**
 * First-person movement. Drag to look, W A S D or arrow keys to move, or tap the floor to walk there.
 * `pad` holds the on-screen buttons being pressed. `tour` walks through every room by itself, and stops when you take over.
 * `site` is a real street: { start, keep(x, y, radius), ghost }. `keep` stops you at other homes and the edge of the area. `ghost` means the home is hidden.
 * Position is kept in plan feet, so the small map can use it directly.
 */
export default function Walker({ house, state, jump, onMove, pad, tour, onTourEnd, site }) {
  const { camera, gl, scene } = useThree();
  const ghost = !!site?.ghost, rects = useMemo(() => (ghost ? house.levels.map(() => []) : blockers(house)), [house, ghost]);
  const me = useRef(null), keys = useRef({}), goal = useRef(null), said = useRef(0), guide = useRef(null), ended = useRef(onTourEnd);
  ended.current = onTourEnd;

  const stand = (level, roomIndex) => {
    const l = house.levels[level], room = l.rooms[roomIndex] || l.rooms.find((r) => r.type === "living") || l.rooms[0];
    if (room.type === "stair") {
      // At the foot looking up, or at the top looking down.
      const lower = Math.max(0, l.rooms.includes(room) && level > 0 && level === house.levels.length - 1 ? level - 1 : level), base = house.levels[lower].rooms.find((r) => r.type === "stair" && Math.hypot(r.x - room.x, r.y - room.y) < 2) || room;
      const run = stairRun(base, house.levels[lower]), top = lower < level, low = run.up ? 0.7 : run.len - 0.7, high = run.len - low, s0 = top ? high : low, toHigh = (high > low) !== top;
      return { x: run.vertical ? base.x + base.w / 2 : base.x + s0, y: run.vertical ? base.y + s0 : base.y + base.h / 2, level, yaw: run.vertical ? (toHigh ? 0 : Math.PI) : toHigh ? -Math.PI / 2 : Math.PI / 2, pitch: top ? -0.62 : 0.12 };
    }
    const shot = photoSpot(l, rects[level], room);
    if (shot) return { x: shot.x, y: shot.y, level, yaw: shot.yaw };
    const s = clearSpot(rects[level], room, room.x + room.w / 2, room.y + room.h / 2);
    return { x: s.x, y: s.y, level, yaw: bestView(rects[level], s.x, s.y) };
  };
  if (!me.current) { const s = site?.start || stand(0, -1); me.current = { ...s, pitch: -0.04, lookYaw: s.yaw, lookPitch: -0.04, vx: 0, vy: 0, h: 0, enter: 0, from: camera.position.clone(), fromQ: camera.quaternion.clone(), bob: 0 }; }

  // The house changed under us, for example a wall moved. Step out of anything we are now inside.
  useEffect(() => { const m = me.current; m.level = Math.min(m.level, house.levels.length - 1); [m.x, m.y] = slide(rects[m.level], m.x, m.y, RADIUS); }, [rects, house]);
  useEffect(() => {
    if (!jump) return;
    const m = me.current, s = jump.room != null ? stand(jump.level, jump.room) : { x: jump.x, y: jump.y, level: jump.level, yaw: jump.yaw ?? m.yaw };
    Object.assign(m, s, { from: camera.position.clone(), fromQ: camera.quaternion.clone(), enter: 0, pitch: s.pitch ?? -0.04, lookPitch: s.pitch ?? -0.04, lookYaw: s.yaw, vx: 0, vy: 0 }); goal.current = null;
  }, [jump]); // eslint-disable-line react-hooks/exhaustive-deps

  // The tour: walk to a room, look around it, go on to the next. Floors after the first start with a jump.
  useEffect(() => { guide.current = tour ? { stops: house.levels.flatMap((l, level) => tourStops(l).map((room) => ({ level, room }))), n: -1, path: null, wait: 0 } : null; goal.current = null; }, [tour, house]);
  const takeOver = () => { if (guide.current) { guide.current = null; ended.current?.(); } };

  useEffect(() => {
    camera.fov = 68; camera.near = 0.12; camera.updateProjectionMatrix();
    const el = gl.domElement; let drag = null;
    const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || "");
    const down = (e) => { if (KEYS[e.code] && !typing(e) && !e.metaKey && !e.ctrlKey) { keys.current[KEYS[e.code]] = true; goal.current = null; takeOver(); e.preventDefault(); } if (e.key === "Shift") keys.current.run = true; };
    const up = (e) => { if (KEYS[e.code]) keys.current[KEYS[e.code]] = false; if (e.key === "Shift") keys.current.run = false; };
    const clear = () => { keys.current = {}; };
    const press = (e) => { takeOver(); drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing"; };
    const move = (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); const m = me.current; m.yaw += dx * 0.0042; m.pitch = Math.max(-1.1, Math.min(1.1, m.pitch + dy * 0.0036)); };
    const release = (e) => {
      el.style.cursor = "grab";
      if (drag && drag.moved < 6) {
        const b = el.getBoundingClientRect(), ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera);
        const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh && !h.object.material.transparent && h.distance > 0.5);
        if (hit) { const [x, y] = house.toPlan(hit.point.x, hit.point.z); goal.current = { x, y, left: site ? 20 : 6 }; }
      }
      drag = null;
    };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", clear);
    el.addEventListener("pointerdown", press); el.addEventListener("pointermove", move); el.addEventListener("pointerup", release); el.addEventListener("pointercancel", release);
    el.style.cursor = "grab"; el.style.touchAction = "none";
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", clear); el.removeEventListener("pointerdown", press); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", release); el.removeEventListener("pointercancel", release); el.style.cursor = ""; };
  }, [camera, gl, scene, house]);

  useFrame((_, delta) => {
    const m = me.current, held = pad?.current || {}, k = { ...keys.current, ...Object.fromEntries(Object.entries(held).filter(([, on]) => on)) }, dt = Math.min(delta, 0.05), g0 = guide.current;
    if (g0 && Object.values(held).some(Boolean)) takeOver();
    let walk = null;
    if (guide.current && m.enter >= 1) {
      const g = guide.current; g.wait -= dt;
      if (!g.path && g.wait <= 0) {
        g.n += 1; const stop = g.stops[g.n];
        if (!stop) takeOver();
        else {
          const spot = stand(stop.level, stop.room), way = stop.level === m.level ? findRoute(rects[m.level], house.levels[m.level].rooms, m, spot) : null;
          if (way) Object.assign(g, { path: [...way.slice(1), { x: spot.x, y: spot.y }], spot, stuck: 0 });
          else { Object.assign(m, spot, { from: camera.position.clone(), fromQ: camera.quaternion.clone(), enter: 0, lookYaw: spot.yaw, pitch: -0.05, lookPitch: -0.05, vx: 0, vy: 0 }); Object.assign(g, { spot, wait: 4.4, turn: spot.yaw }); }
        }
      }
      if (guide.current && g.path) {
        const next = g.path[0], dx = next.x - m.x, dy = next.y - m.y, d = Math.hypot(dx, dy); g.stuck += dt;
        if (d < (g.path.length > 1 ? 0.7 : 0.35) || g.stuck > 9) { g.path.shift(); g.stuck = 0; if (!g.path.length) Object.assign(g, { path: null, wait: 4.4, turn: g.spot.yaw }); }
        else { walk = [dx / d, dy / d]; const turn = Math.atan2(-dx, dy) - m.yaw; m.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 2.6); m.pitch += (-0.05 - m.pitch) * Math.min(1, dt * 2); }
      } else if (guide.current && g.spot) { const aim = g.turn + Math.sin((4.4 - g.wait) * 1.1) * 0.32, turn = aim - m.yaw; m.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 1.9); }
    }
    if (k.tl) m.yaw += 1.9 * dt; if (k.tr) m.yaw -= 1.9 * dt;
    m.lookYaw = ease(m.lookYaw, m.yaw, 16, dt); m.lookPitch = ease(m.lookPitch, m.pitch, 16, dt);
    // Yaw 0 looks away from the street. Forward in plan feet:
    const fx = -Math.sin(m.lookYaw), fy = Math.cos(m.lookYaw);
    let wx = 0, wy = 0;
    const f = (k.f ? 1 : 0) - (k.b ? 1 : 0), s = (k.r ? 1 : 0) - (k.l ? 1 : 0);
    if (f || s) { wx = fx * f + fy * s; wy = fy * f - fx * s; const n = Math.hypot(wx, wy); wx /= n; wy /= n; }
    else if (walk) { [wx, wy] = [walk[0] * 0.62, walk[1] * 0.62]; }
    else if (goal.current) { const g = goal.current, dx = g.x - m.x, dy = g.y - m.y, d = Math.hypot(dx, dy); g.left -= dt; if (d < 0.7 || g.left < 0) goal.current = null; else { const n = Math.min(1, d / 2) / d; wx = dx * n; wy = dy * n; } }
    const speed = SPEED * (k.run ? 1.8 : 1);
    m.vx = ease(m.vx, wx * speed, 9, dt); m.vy = ease(m.vy, wy * speed, 9, dt);
    const px = m.x, py = m.y;
    const stairs = house.levels.slice(0, -1).flatMap((l, i) => l.rooms.filter((r) => r.type === "stair").map((r) => ({ i, r, run: stairRun(r, l) })));
    const on = stairs.find(({ i, r }) => (m.level === i || m.level === i + 1) && m.x > r.x && m.x < r.x + r.w && m.y > r.y && m.y < r.y + r.h);
    let floor = house.levels[m.level].base;
    if (on) { const t = stairProgress(on.run, m.x, m.y), lower = house.levels[on.i]; floor = lower.base + t * (lower.height + FLOOR_GAP); m.level = t > 0.5 ? on.i + 1 : on.i; }
    const slow = on ? 0.6 : 1;
    [m.x, m.y] = slide(rects[m.level], m.x + m.vx * dt * slow, m.y + m.vy * dt * slow, RADIUS);
    const b = house.box; if (site) [m.x, m.y] = site.keep(m.x, m.y, RADIUS + 0.4); else { m.x = Math.max(b.x0 - 60, Math.min(b.x1 + 60, m.x)); m.y = Math.max(b.y0 - 60, Math.min(b.y1 + 50, m.y)); }
    if (goal.current && Math.hypot(m.x - px, m.y - py) < 0.004 && m.enter >= 1) goal.current.left -= dt * 6;
    if (ghost || (!on && m.level === 0 && !house.levels[0].rooms.some((r) => m.x > r.x - 0.4 && m.x < r.x + r.w + 0.4 && m.y > r.y - 0.4 && m.y < r.y + r.h + 0.4))) floor = house.ground;
    m.h = ease(m.h, floor, 10, dt);
    m.bob += Math.hypot(m.x - px, m.y - py) * 1.6;

    const [sx, sz] = house.toScene(m.x, m.y), to = new THREE.Vector3(sx, m.h + EYE + Math.sin(m.bob) * 0.035, sz);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(m.lookPitch, m.lookYaw, 0, "YXZ"));
    if (m.enter < 1) { m.enter = Math.min(1, m.enter + dt / 1.1); const e = m.enter < 0.5 ? 4 * m.enter ** 3 : 1 - (-2 * m.enter + 2) ** 3 / 2; camera.position.lerpVectors(m.from, to, e); camera.quaternion.slerpQuaternions(m.fromQ, q, e); m.h = floor; }
    else { camera.position.copy(to); camera.quaternion.copy(q); }
    m.indoors = !ghost && (!!on || house.levels[m.level].rooms.some((r) => m.x > r.x && m.x < r.x + r.w && m.y > r.y && m.y < r.y + r.h));
    [m.sx, m.sz] = [sx, sz]; state.current = m;
    said.current += dt;
    if (said.current > 0.08) { said.current = 0; onMove?.({ x: m.x, y: m.y, level: m.level, yaw: m.lookYaw }); }
  });
  return null;
}
