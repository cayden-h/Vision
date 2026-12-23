/** The real street around the home. The home stays at the middle of the scene, and the street is moved to suit. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { Parts } from "../house/geometry";
import { textured } from "../house/finishes";
import { gardenKit, random } from "../house/garden";
import { Beds, Copies, Lawn } from "../house/Yard";
import { buildStreet, driveTo, pushOut } from "./street";
import { bounds, inside, placed, SET, shortAddress, toPath, unplaced } from "./shape";

let kit;
/** One material per surface, tinted by the colour each building carries. */
function streetKit() {
  if (kit) return kit;
  const tint = { vertexColors: true }, under = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
  kit = {
    siding: textured("siding", "#ffffff", tint), brick: textured("brick", "#ffffff", tint), stucco: textured("stucco", "#ffffff", tint),
    shingleRoof: textured("shingle", "#ffffff", { ...tint, side: THREE.DoubleSide }), metalRoof: textured("metal", "#ffffff", { ...tint, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }),
    trim: new THREE.MeshStandardMaterial({ ...tint, roughness: 0.5 }), pane: new THREE.MeshStandardMaterial({ color: "#1b2126", roughness: 0.06, metalness: 0.2, envMapIntensity: 1.4 }),
    concrete: textured("concrete", "#d5d1c8", { ...tint, ...under(2) }), asphalt: textured("asphalt", "#6a6c6e", { ...tint, roughness: 0.95, ...under(1) }), fence: textured("wood", "#ffffff", { ...tint, roughness: 0.9 }),
  };
  return kit;
}
const Meshes = ({ list, cast }) => list.map((m) => <mesh key={m.material} geometry={m.geometry} material={streetKit()[m.material]} castShadow={cast} receiveShadow raycast={() => null} />);

/** A flat ribbon along a closed outline, or dashes. */
function ribbon(ring, wide, dash = 0) {
  const p = new Parts();
  ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], l = Math.hypot(u - x, v - z); if (l < 0.3) return;
    const n = dash ? Math.max(1, Math.round(l / (dash * 1.8))) : 1, len = dash ? Math.min(dash, l) : l + wide;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; p.at(x + (u - x) * t, 0, z + (v - z) * t, -Math.atan2(v - z, u - x), () => p.box("line", len, 0.08, wide)); }
  });
  return p.merge()[0]?.geometry || new THREE.BufferGeometry();
}
/** The part of a lot a home may cover, found by moving each edge in. */
export function buildable(lot, set = SET) {
  const turn = Math.sign(lot.ring.reduce((n, [x, z], i) => { const [p, q] = lot.ring[(i + 1) % lot.ring.length]; return n + x * q - p * z; }, 0)) || 1, n = lot.ring.length;
  const lines = lot.ring.map(([x, z], i) => { const [u, v] = lot.ring[(i + 1) % n], l = Math.hypot(u - x, v - z) || 1, d = lot.front.includes(i) ? set.front : set.side, nx = (-(v - z) / l) * turn, nz = ((u - x) / l) * turn; return { x: x + nx * d, z: z + nz * d, ux: (u - x) / l, uz: (v - z) / l }; });
  const out = lines.map((b, i) => { const a = lines[(i + n - 1) % n], c = a.ux * b.uz - a.uz * b.ux; if (Math.abs(c) < 0.02) return [b.x, b.z]; const t = ((b.x - a.x) * b.uz - (b.z - a.z) * b.ux) / c; return [a.x + a.ux * t, a.z + a.uz * t]; });
  return out.every(([x, z]) => inside(lot.ring, x, z)) ? out : null;
}

function PhotoGround({ url, scene, reach }) {
  const [map, setMap] = useState(null), invalidate = useThree((s) => s.invalidate);
  useEffect(() => { let live = true; const l = new THREE.TextureLoader(); l.setCrossOrigin("anonymous"); l.load(url, (t) => { if (!live) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; setMap(t); invalidate(); }, undefined, () => {}); return () => { live = false; }; }, [url, invalidate]);
  useEffect(() => () => map?.dispose(), [map]);
  const geometry = useMemo(() => { const g = new THREE.BufferGeometry(), c = [[-reach, -reach], [-reach, reach], [reach, reach], [reach, -reach]].map(scene.move); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [c[i][0], 0.03, c[i][1]]), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [[0, 1], [0, 0], [1, 0], [1, 1]][i]), 2)); g.computeVertexNormals(); return g; }, [scene, reach]);
  return map && <mesh geometry={geometry} receiveShadow raycast={() => null}><meshStandardMaterial map={map} roughness={1} color="#c9c9c9" /></mesh>;
}

/** Drives and paths that belong to the new home. They follow it as it moves. */
function Paving({ house, scene, at, materials }) {
  const list = useMemo(() => {
    const p = new Parts(), y = 0.1, t = (at.turn * Math.PI) / 180, first = house.exits.filter((e) => e.level === 0);
    first.filter((e) => e.kind === "garage").forEach((e) => {
      const [x, z] = placed([e.x, e.z], at), turn = e.turn + t, straight = driveTo(scene, { x, z, turn, w: e.w });
      if (straight) { p.face("concrete", straight.map(([a, b]) => [a, y, b])); return; }
      // The garage faces away from the street, so the drive comes out and then runs along the home.
      const side = Math.sign(x - at.x) || 1, dx = Math.sin(turn), dz = Math.cos(turn); let room = 0; while (room < 26 && inside(scene.lot.ring, x + dx * room, z + dz * room)) room += 0.5;
      // The drive keeps to the lot, even when that makes it tight.
      const out = Math.max(5, Math.min(13, room - 6)), ex = x + dx * out, ez = z + dz * out, wide = Math.max(12, e.w + 1);
      p.at((x + ex) / 2, 0, (z + ez) / 2, turn, () => p.box("concrete", wide, y, out * 2)); const far = Math.abs(dx) > 0.7 ? ex : ex + side * (wide / 2 + 6), end = scene.lot.streetGap;
      p.box("concrete", Math.min(12, Math.max(9, room - 1)), y - 0.01, Math.max(1, end - ez + 6), far, 0, (end + ez - 6) / 2);
    });
    const door = first.find((e) => e.front);
    if (door) { const turn = door.turn + t, path = driveTo(scene, { x: placed([door.x, door.z], at)[0] + Math.sin(turn) * 5, z: placed([door.x, door.z], at)[1] + Math.cos(turn) * 5, turn, w: 0 }, 3.6); if (path) { p.face("concrete", [path[0], path[1], path[4], path[5]].map(([a, b]) => [a, y - 0.02, b])); } }
    return p.merge();
  }, [house, scene, at.x, at.z, at.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => list.forEach((m) => m.geometry.dispose()), [list]);
  return list.map((m) => <mesh key={m.material} geometry={m.geometry} material={materials.concrete} receiveShadow raycast={() => null} />);
}

/** Trees where the photo shows them. Those in the way of the home are left out. */
function Trees({ trees, scene, near }) {
  const plants = gardenKit(), sets = useMemo(() => {
    const close = [[], []], mid = [[], []], far = [];
    // Each tree has its own seed, so cutting one leaves the others as they were.
    trees.forEach(([x, z, r, n = 0]) => { const rnd = random(77 + n * 131), s = (r / 10.5) * (0.92 + rnd() * 0.16), o = [x, 0, z, s, rnd() * 6, s ** 0.7 * (0.9 + rnd() * 0.2)], d = Math.hypot(x, z + scene.lot.depth / 3), i = rnd() < 0.5 ? 0 : 1; if (d < 95 && close[0].length + close[1].length < 9) close[i].push(o); else if (d < 330) mid[i].push(o); else far.push(o); });
    const rnd = random(77); for (let i = 0; i < 260; i++) { const a = rnd() * 6.283, r = 520 + rnd() * 260, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!scene.streets.some((s) => toPath(x, z, s.path).d < 30)) far.push([x, -0.5, z, 1 + rnd() * 0.9, rnd() * 6]); }
    return [[plants.trees[0], close[0]], [plants.trees[1], close[1]], [plants.mid[0], mid[0]], [plants.mid[1], mid[1]], [plants.far, far, true]];
  }, [trees, scene, plants, near]);
  return sets.flatMap(([kind, at, far], i) => at.length ? [<Copies key={`l${i}`} geometry={kind.leaves} material={plants.leaf} at={at} shadow={!far} />, <Copies key={`w${i}`} geometry={kind.wood} material={plants.bark} at={at} shadow={!far} />] : []);
}

/** Lawn over the spots where the photo still shows a cut tree. Its edge fades out. */
function Patches({ at, materials }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), pos = [], uv = [], col = [], n = 28, put = (x, z, a) => { pos.push(x, 0.05, z); uv.push(x, -z); col.push(0.72, 0.72, 0.66, a); };
    at.forEach(([x, z, r]) => { for (let i = 0; i < n; i++) { const p = (k, m) => [x + Math.cos((k / n) * 6.2832) * r * m, z + Math.sin((k / n) * 6.2832) * r * m], a = p(i, 0.75), b = p(i + 1, 0.75), c = p(i, 1.2), d = p(i + 1, 1.2); put(x, z, 1); put(...b, 1); put(...a, 1); put(...a, 1); put(...b, 1); put(...d, 0); put(...a, 1); put(...d, 0); put(...c, 0); } });
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.computeVertexNormals(); return g;
  }, [at]), material = useMemo(() => { const m = materials.grass.clone(); m.vertexColors = true; m.transparent = true; m.depthWrite = false; return m; }, [materials.grass]);
  useEffect(() => () => geometry.dispose(), [geometry]); useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} receiveShadow raycast={() => null} />;
}

const TRUNK = new THREE.CylinderGeometry(1, 1.15, 1, 14), HIT = new THREE.CylinderGeometry(1, 0.55, 1, 10), CUT = new THREE.MeshStandardMaterial({ color: "#c9a877", roughness: 0.9 });
/** Click a tree on your own lot to cut it, and its stump to put it back. */
function Cutting({ standing, stumps, onCut }) {
  const [over, setOver] = useState(null), gl = useThree((s) => s.gl), down = useRef(null), plants = gardenKit(), on = over && (over.cut ? stumps : standing).find((t) => t[3] === over.n);
  useEffect(() => () => { gl.domElement.style.cursor = ""; }, [gl]);
  const events = (t, cut) => ({
    onPointerDown: (e) => { down.current = [e.clientX, e.clientY]; },
    onPointerMove: (e) => { if (!e.buttons) e.stopPropagation(); },
    onPointerOver: (e) => { if (e.buttons) return; e.stopPropagation(); gl.domElement.style.cursor = "pointer"; setOver({ n: t[3], cut }); },
    onPointerOut: () => { gl.domElement.style.cursor = ""; setOver(null); },
    onClick: (e) => { e.stopPropagation(); const d = down.current; if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return; gl.domElement.style.cursor = ""; setOver(null); onCut(t[3], !cut); },
  });
  return (
    <>
      {standing.map((t) => { const h = t[2] * 2.1; return <mesh key={`t${t[3]}`} geometry={HIT} position={[t[0], h / 2, t[1]]} scale={[t[2] * 0.85, h, t[2] * 0.85]} {...events(t, false)}><meshBasicMaterial colorWrite={false} depthWrite={false} transparent opacity={0} /></mesh>; })}
      {stumps.map((t) => { const s = Math.max(0.8, t[2] * 0.11); return <group key={`s${t[3]}`} position={[t[0], 0, t[1]]}><mesh geometry={TRUNK} material={[plants.bark, CUT, CUT]} scale={[s, 1.1, s]} position-y={0.55} castShadow receiveShadow raycast={() => null} /><mesh geometry={HIT} scale={[3.4, 3, 3.4]} position-y={1.5} {...events(t, true)}><meshBasicMaterial colorWrite={false} depthWrite={false} transparent opacity={0} /></mesh></group>; })}
      {on && <Html position={[on[0], over.cut ? 5 : on[2] * 2.2 + 3, on[1]]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}><span className="lot-tag">{over.cut ? "Put this tree back" : "Cut this tree"}</span></Html>}
    </>
  );
}

function Grass({ scene, at, points, hide }) {
  const plants = gardenKit(), list = useMemo(() => {
    const rnd = random(5), b = bounds(scene.lot.ring), out = [], home = points && bounds(points);
    for (let i = 0; i < 60000 && out.length < 32000; i++) { const x = b.x0 - 14 + rnd() * (b.x1 - b.x0 + 28), z = b.z0 * 0.72 + rnd() * (scene.lot.streetGap - 0.5 - b.z0 * 0.72); if (home) { const [p, q] = unplaced([x, z], at); if (p > home.x0 - 1 && p < home.x1 + 1 && q > home.z0 - 5 && q < home.z1 + 6) continue; } if (hide(x, z)) continue; out.push([x, -0.02, z, 0.8 + rnd() * 0.6, rnd() * 6]); }
    return out;
  }, [scene, at.x, at.z, at.turn, points, hide]); // eslint-disable-line react-hooks/exhaustive-deps
  return list.length > 0 && <Copies geometry={plants.grass} material={plants.blades} at={list} shadow={false} />;
}

/** Turns the pointer into a spot on the ground, in the lot’s own feet. */
function useGround(at, ground) {
  const { camera, gl } = useThree(), now = useRef(at); now.current = at;
  return useMemo(() => { const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ground), hit = new THREE.Vector3(); return (e) => { const b = gl.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera); return ray.ray.intersectPlane(plane, hit) ? placed([hit.x, hit.z], now.current) : null; }; }, [camera, gl, ground]);
}

/** An invisible box around the home. Drag it to move the home over the lot. */
export function DragHome({ house, site }) {
  const controls = useThree((s) => s.controls), gl = useThree((s) => s.gl), spot = useGround(site.at, house.ground), live = useRef(site); live.current = site;
  const start = (e) => {
    e.stopPropagation(); const from = spot(e), at = live.current.at; if (!from) return;
    if (controls) controls.enabled = false; gl.domElement.style.cursor = "grabbing"; let moved = null;
    const move = (m) => { const p = spot(m); if (!p) return; moved = { ...at, x: Math.round((at.x + p[0] - from[0]) * 2) / 2, z: Math.round((at.z + p[1] - from[1]) * 2) / 2 }; live.current.onMove(moved); };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); if (controls) controls.enabled = true; gl.domElement.style.cursor = ""; if (moved) live.current.onDrop(moved); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  };
  const { w, d } = house.box, h = house.height + 6;
  return <mesh position={[0, house.ground + h / 2, 0]} onPointerDown={start} onClick={(e) => e.stopPropagation()} onPointerOver={(e) => { e.stopPropagation(); gl.domElement.style.cursor = "grab"; }} onPointerOut={() => { gl.domElement.style.cursor = ""; }}><boxGeometry args={[w + 2, h, d + 2]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>;
}

/** The camera for a street: free to pan, and steady while the home moves under it. */
export function SiteOrbit({ house, site }) {
  const { camera, size, invalidate } = useThree(), controls = useRef(), last = useRef(site.at), glide = useRef(null), first = useRef(true);
  const toHome = (p, at) => { const [x, z] = unplaced([p.x, p.z], at); return p.set(x, p.y, z); }, toLot = (p, at) => { const [x, z] = placed([p.x, p.z], at); return p.set(x, p.y, z); };
  useLayoutEffect(() => {
    const a = last.current, b = site.at; if (a.x === b.x && a.z === b.z && a.turn === b.turn) return;
    last.current = b; toHome(toLot(camera.position, a), b); if (controls.current) { toHome(toLot(controls.current.target, a), b); controls.current.update(); } if (glide.current) [glide.current.from, glide.current.t0, glide.current.to, glide.current.t1].forEach((p) => toHome(toLot(p, a), b)); invalidate();
  }, [site.at, camera, invalidate]);
  useEffect(() => {
    const lot = site.scene.lot, wide = Math.max(lot.width, 60), deep = Math.max(lot.depth, 80), aspect = size.width / Math.max(1, size.height), k = Math.max(1, 1.45 / aspect), g = house.ground, mid = site.at.z, V = (x, y, z) => new THREE.Vector3(x, y + g, z);
    const [to, look] = { above: [V(-wide * 0.85 * k, (deep * 0.55 + 58) * k, (deep * 0.42 + 72) * k), V(0, 2, -deep * 0.36)], street: [V(-wide * 0.62 - 22, 6.2, lot.streetGap + 21), V(site.at.x * 0.6, 8, mid * 0.72)], plan: [V(0, Math.max(deep * 1.5, wide * 1.9 / Math.min(1.6, aspect)) + 40, -deep / 2 + 0.5), V(0, 0, -deep / 2)], back: [V(wide * 0.55, 34, -deep - 42), V(0, 5, mid)] }[site.view] || [];
    if (!to) return;
    camera.fov = 42; camera.near = 1; camera.far = 2400; camera.updateProjectionMatrix(); toHome(to, site.at); toHome(look, site.at);
    if (first.current) { camera.position.copy(to); controls.current.target.copy(look); controls.current.update(); first.current = false; }
    else glide.current = { from: camera.position.clone(), t0: controls.current.target.clone(), to, t1: look, t: 0 };
    invalidate();
  }, [site.view, site.scene, camera, Math.round(Math.min(size.width / Math.max(1, size.height), 1.6) * 6)]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const g = glide.current; if (!g || !controls.current) return;
    g.t = Math.min(1, g.t + Math.min(dt, 0.05) / 0.95); const k = 1 - (1 - g.t) ** 3; camera.position.lerpVectors(g.from, g.to, k); camera.position.y += Math.sin(k * Math.PI) * 5; controls.current.target.lerpVectors(g.t0, g.t1, k); controls.current.update(); if (g.t === 1) glide.current = null; invalidate();
  });
  useFrame(() => { if (camera.position.y < house.ground + 2.5) camera.position.y = house.ground + 2.5; });
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={20} maxDistance={620} maxPolarAngle={Math.PI / 2 - 0.005} screenSpacePanning={false} onStart={() => { glide.current = null; }} />;
}

/** Sunlight for a whole street. Its shadows follow the home, or you when you walk. */
export function SiteSun({ sun, site, walker, walking, ground }) {
  const light = useRef(), aim = useMemo(() => new THREE.Object3D(), []), low = Math.max(0, Math.min(1, (sun.y - 0.05) / 0.4)), reach = walking ? 95 : 175;
  const colour = useMemo(() => new THREE.Color("#ffb877").lerp(new THREE.Color("#fff0d9"), low), [low]);
  useFrame(() => {
    const m = walking ? walker.current : null, lot = unplaced([0, -site.scene.lot.depth * 0.3], site.at), step = 6, x = Math.round((m ? m.sx ?? 0 : lot[0]) / step) * step, z = Math.round((m ? m.sz ?? 0 : lot[1]) / step) * step;
    aim.position.set(x, ground, z); aim.updateMatrixWorld(); light.current.position.set(x + sun.x * 300, ground + sun.y * 300, z + sun.z * 300);
  });
  return <><primitive object={aim} /><directionalLight key={`${reach}`} ref={light} target={aim} intensity={0.9 + 2.4 * low} color={colour} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0003} shadow-normalBias={walking ? 0.12 : 0.25} shadow-radius={3} shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-near={20} shadow-camera-far={640} /></>;
}

const wear = { good: "#ffffff", bad: "#ff5a3c" };
export default function Neighbourhood({ house, materials, site, walking }) {
  const { scene, at, trees, colours, replaced, points, fits, showHome, photo, onPick } = site, [over, setOver] = useState(null), spot = useGround(at, house.ground), pressed = useRef(null), t = (at.turn * Math.PI) / 180;
  const street = useMemo(() => buildStreet(scene, { skip: replaced, colours, fenced: site.fenced }), [scene, replaced, colours, site.fenced]);
  useEffect(() => () => [...street.homes, ...street.ground].forEach((m) => m.geometry.dispose()), [street]);
  const lines = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(scene.parcels.flatMap((p) => p.ring.flatMap(([x, z], i) => { const [u, v] = p.ring[(i + 1) % p.ring.length]; return [x, 0.3, z, u, 0.3, v]; })), 3)); return g; }, [scene]);
  const mine = useMemo(() => ribbon(scene.lot.ring, 0.7), [scene]), keep = useMemo(() => { const r = buildable(scene.lot); return r && ribbon(r, 0.5, 4); }, [scene]);
  const hovered = over && scene.parcels.find((p) => p.id === over), hover = useMemo(() => (hovered ? ribbon(hovered.ring, 0.6) : null), [hovered]);
  useEffect(() => () => { lines.dispose(); mine.dispose(); keep?.dispose(); }, [lines, mine, keep]); useEffect(() => () => hover?.dispose(), [hover]);
  const standing = useMemo(() => (showHome ? trees.filter(([x, z]) => !site.cleared(x, z)) : trees), [trees, showHome, site.cleared]); // eslint-disable-line react-hooks/exhaustive-deps
  const mineStanding = useMemo(() => (site.onCut && showHome && !walking ? standing.filter(([x, z]) => inside(scene.lot.ring, x, z)) : []), [standing, scene, showHome, walking, site.onCut]), stumps = useMemo(() => (showHome ? site.stumps.filter(([x, z]) => !site.cleared(x, z)) : []), [site.stumps, showHome, site.cleared]);
  const onPath = useMemo(() => { const paths = showHome ? house.exits.filter((e) => e.level === 0 && (e.kind === "garage" || e.front)).map((e) => driveTo(scene, { x: placed([e.x, e.z], at)[0], z: placed([e.x, e.z], at)[1], turn: e.turn + t, w: e.kind === "garage" ? e.w : 3 })).filter(Boolean) : []; const old = scene.buildings.filter((b) => !replaced.has(b.id)), roads = scene.streets.filter((s) => toPath(0, -scene.lot.depth / 2, s.path).d < scene.lot.depth + scene.lot.width); return (x, z) => roads.some((s) => toPath(x, z, s.path).d < s.width / 2 + 0.8) || paths.some((r) => inside(r, x, z)) || old.some((b) => inside(b.ring, x, z)) || (z > scene.lot.streetGap - 11 && z < 6 && Math.abs(z - 3) < 2.3); }, [scene, at.x, at.z, at.turn, showHome, house, replaced]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (e) => { const p = spot(e); return p && scene.parcels.find((q) => inside(q.ring, ...p)); }, middle = hovered && bounds(hovered.ring);
  const flat = photo && site.showPhoto && !walking && site.view !== "street";
  return (
    <group rotation-y={-t} position={[unplaced([0, 0], at)[0], house.ground, unplaced([0, 0], at)[1]]}>
      <mesh rotation-x={-Math.PI / 2} material={materials.grass} position-y={-0.02} receiveShadow><Lawn /></mesh>
      {!walking && onPick && <mesh rotation-x={-Math.PI / 2} position-y={0.02} onPointerDown={(e) => { pressed.current = [e.clientX, e.clientY]; }} onPointerMove={(e) => { if (e.buttons) return; const p = pick(e); setOver(p && p.id !== scene.lot.id && p.ring.length ? p.id : null); }} onPointerOut={() => setOver(null)} onClick={(e) => { const d = pressed.current; if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return; const p = pick(e); if (p && p.id !== scene.lot.id) onPick(p.id); }}><planeGeometry args={[1200, 1200]} /><meshBasicMaterial colorWrite={false} depthWrite={false} /></mesh>}
      {flat && <PhotoGround url={photo} scene={scene} reach={site.reach} />}
      {flat && showHome && site.stumps.length > 0 && <Patches at={site.stumps} materials={materials} />}
      {!walking && showHome && site.onCut && <Cutting standing={mineStanding} stumps={stumps} onCut={site.onCut} />}
      {!flat && <Meshes list={street.ground} />}
      <Meshes list={street.homes} cast />
      <Trees trees={standing} scene={scene} near={walking} />
      {showHome && <Paving house={house} scene={scene} at={at} materials={materials} />}
      {(walking || site.view === "street") && <Grass scene={scene} at={site.settled} points={showHome ? points : null} hide={onPath} />}
      {!walking && <lineSegments geometry={lines} raycast={() => null}><lineBasicMaterial color="#ffffff" transparent opacity={0.55} /></lineSegments>}
      {!walking && <mesh geometry={mine} position-y={0.32} raycast={() => null}><meshBasicMaterial color={fits ? wear.good : wear.bad} toneMapped={false} /></mesh>}
      {!walking && keep && showHome && site.view !== "street" && <mesh geometry={keep} position-y={0.34} raycast={() => null}><meshBasicMaterial color={fits ? "#ffe08a" : wear.bad} toneMapped={false} /></mesh>}
      {hover && !walking && <mesh geometry={hover} position-y={0.36} raycast={() => null}><meshBasicMaterial color="#8fc1ff" toneMapped={false} /></mesh>}
      {hovered && !walking && <Html position={[(middle.x0 + middle.x1) / 2, 24, (middle.z0 + middle.z1) / 2]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}><span className="lot-tag">{shortAddress(hovered.address)}{hovered.living ? "" : " · no home on record"}</span></Html>}
    </group>
  );
}

/** What a walker needs to know: where to start, and what stops them. */
export function walkRules(house, scene, at, replaced) {
  const plan = (p) => house.toPlan(...unplaced(p, at)), solid = scene.buildings.filter((b) => !replaced.has(b.id)).map((b) => { const ring = b.ring.map(plan), k = bounds(ring); return { ring, ...k }; }), edge = 330;
  return (x, y, radius) => { const [lx, lz] = placed(house.toScene(x, y), at), d = Math.hypot(lx, lz); if (d > edge) { const [p, q] = plan([(lx / d) * edge, (lz / d) * edge]); return [p, q]; } return pushOut(solid, x, y, radius); };
}
/** A place to stand on the lot, looking at a point, in the walker’s own terms. */
export function standAt(house, at, from, look) {
  const [x, y] = house.toPlan(...unplaced(from, at)), [u, v] = house.toPlan(...unplaced(look, at));
  return { x, y, level: 0, yaw: Math.atan2(-(u - x), v - y) };
}
