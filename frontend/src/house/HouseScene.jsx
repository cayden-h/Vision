import { forwardRef, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, events, useFrame, useThree } from "@react-three/fiber";
import { Environment, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { EffectComposer, N8AO, SMAA, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { buildHouse, disposeHouse, FLOOR_GAP } from "./buildHouse";
import { finishesFor, makeMaterials } from "./finishes";
import Sky, { HAZE, SUN } from "./Sky";
import Yard, { Beds } from "./Yard";
import Neighbourhood, { DragHome, SiteOrbit, SiteSun, standAt, walkRules } from "../land/Neighbourhood";
import { sunAt } from "../land/street";
import { placed } from "../land/shape";
import Reflections from "./Reflections";
import Exposure from "./Exposure";
import Walker from "./Walker";
import { model, useAssets } from "./assets";
import { setLight as shine, traceLight } from "./light";

/** Leaving the page before the first frame leaves nothing to listen on, which would otherwise throw. */
const safeEvents = (store) => { const e = events(store), { connect } = e; return { ...e, connect: (target) => { if (target) connect(target); } }; };

/** Order of work on site. Each stage keeps everything before it. */
export const STAGES = ["lot", "foundation", "framing", "sheathing", "insulation", "drywall", "cladding", "finished"];

function Meshes({ list, materials, swap, shadow = true }) {
  return list.map(({ material, geometry }) => {
    const name = swap?.[material] || material;
    const clear = name === "glass" || name === "waterGlass";
    return <mesh key={material} geometry={geometry} material={materials[name] || materials.white} castShadow={shadow && !clear} receiveShadow={!clear} renderOrder={clear ? 2 : 0} />;
  });
}

function Copies({ part, at }) {
  const ref = useRef();
  useLayoutEffect(() => { at.forEach((m, i) => ref.current.setMatrixAt(i, m)); ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }, [at]);
  return <instancedMesh key={at.length} ref={ref} args={[part.geometry, part.material, at.length]} castShadow receiveShadow dispose={null} />;
}
/** Real furniture. Each model is drawn once per copy, but loaded only once. */
function Models({ list }) {
  const groups = useMemo(() => { const by = new Map(); list.forEach(({ name, matrix }) => by.set(name, [...(by.get(name) || []), matrix])); return [...by]; }, [list]);
  return groups.flatMap(([name, at]) => (model(name)?.parts || []).map((part, i) => <Copies key={`${name}${i}`} part={part} at={at} />));
}

/** Traces daylight for the house in the background, then fades it in. */
function Daylight({ house, materials, on, fade, sun = SUN }) {
  const [light, setLight] = useState(null), invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let live = true, made = null;
    const t = setTimeout(() => traceLight(house, materials, sun).then((l) => { if (live) { made = l; fade.current = 0; fade.rooms = l.brightness; setLight(l); invalidate(); } else l.dispose(); }).catch(() => {}), 200);
    return () => { live = false; clearTimeout(t); made?.dispose(); setLight(null); };
  }, [house, invalidate, sun]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => { if (light && fade.current < 1) { fade.current = Math.min(1, fade.current + Math.min(dt, 0.05) / 0.5); invalidate(); } shine(light, on ? fade.current : 0); });
  return null;
}
/** Scenes without traced light must switch off what another scene on the page left behind. */
function PlainLight() { useFrame(() => shine(null, 0)); return null; }

/** Outside doors open as you walk up to them. */
function ExitDoor({ exit, materials, walker }) {
  const leaf = useRef(), open = useRef(0);
  const { w, h, kind } = exit;
  useFrame((_, dt) => {
    if (!leaf.current || kind === "garage") return;
    const p = walker.current, near = p && p.level === exit.level && Math.hypot(p.x - exit.planX, p.y - exit.planY) < 5.5;
    const next = open.current + ((near ? 1 : 0) - open.current) * Math.min(1, dt * 6);
    if (Math.abs(next - open.current) < 1e-4) return;
    open.current = next;
    if (kind === "glass") leaf.current.position.x = -w / 4 + next * (w / 2 - 0.15);
    else leaf.current.rotation.y = next * 1.5;
  });
  const m = materials;
  const box = (key, mat, size, pos) => <mesh key={key} material={m[mat]} position={pos} castShadow={mat !== "glass"} receiveShadow><boxGeometry args={size} /></mesh>;
  if (kind === "garage") {
    const rows = Math.max(4, Math.round(h / 1.9)), cols = Math.max(4, Math.round(w / 2.3)), rh = (h - 0.05) / rows, cw = w / cols;
    return (
      <group position={[exit.x, exit.y, exit.z]} rotation-y={exit.turn}>
        {box("back", "garageDoor", [w - 0.1, h - 0.05, 0.1], [0, h / 2, -0.02])}
        {Array.from({ length: rows * cols }, (_, i) => { const r = Math.floor(i / cols), c = i % cols, glass = r === rows - 1; return box(i, glass ? "screen" : "garageDoor", [cw - 0.35, rh - 0.4, 0.06], [-w / 2 + cw * (c + 0.5), rh * (r + 0.5) + 0.02, 0.05]); })}
      </group>
    );
  }
  if (kind === "glass") {
    const pane = (key, extra) => <group key={key} {...extra}>{[[-1, 0], [1, 0]].map(([s]) => box(`v${s}`, "frame", [0.22, h, 0.14], [s * (w / 4 - 0.11), h / 2, 0]))}{box("t", "frame", [w / 2, 0.22, 0.14], [0, h - 0.11, 0])}{box("b", "frame", [w / 2, 0.3, 0.14], [0, 0.15, 0])}{box("g", "glass", [w / 2 - 0.4, h - 0.5, 0.04], [0, h / 2, 0])}</group>;
    return <group position={[exit.x, exit.y, exit.z]} rotation-y={exit.turn}>{pane("fixed", { position: [w / 4, 0, 0.08] })}{pane("moving", { ref: leaf, position: [-w / 4, 0, -0.08] })}</group>;
  }
  const lite = exit.front;
  return (
    <group position={[exit.x, exit.y, exit.z]} rotation-y={exit.turn}>
      <group ref={leaf} position={[-w / 2 + 0.05, 0, 0]}>
        {box("d", "frontDoor", [w - 0.1, h - 0.06, 0.16], [w / 2 - 0.05, h / 2, 0])}
        {[-1, 1].flatMap((s) => [0.28, 0.72].flatMap((c) => [box(`l${s}${c}`, "frontDoor", [w * 0.32, h * 0.36, 0.05], [w * c - 0.05, h * 0.27, s * 0.09]), box(`u${s}${c}`, lite ? "screen" : "frontDoor", [w * 0.32, h * 0.4, 0.05], [w * c - 0.05, h * 0.7, s * 0.09])]))}
        {[-1, 1].map((s) => <group key={s}>{box(`p${s}`, "brass", [0.16, 0.9, 0.04], [w - 0.35, 3.1, s * 0.1])}{box(`h${s}`, "brass", [0.07, 0.6, 0.07], [w - 0.35, 3.1, s * 0.2])}</group>)}
      </group>
    </group>
  );
}

/** Survey stakes and string that mark where the house will stand. */
function Stakes({ house, materials }) {
  const { w, d } = house.box, y = house.ground, x = w / 2, z = d / 2, sides = [[0, z, w, 0], [0, -z, w, 0], [x, 0, 0, d], [-x, 0, 0, d]];
  return (
    <group>
      <mesh position={[0, y + 0.02, 0]} material={materials.mulch} receiveShadow><boxGeometry args={[w + 4, 0.1, d + 4]} /></mesh>
      {[[-x, -z], [x, -z], [x, z], [-x, z]].map(([a, b]) => <mesh key={`${a}${b}`} position={[a, y + 1.4, b]} material={materials.lumber || materials.white} castShadow><boxGeometry args={[0.35, 2.8, 0.35]} /></mesh>)}
      {sides.map(([a, b, lx, lz], i) => <mesh key={i} position={[a, y + 2.2, b]}><boxGeometry args={[lx || 0.1, 0.1, lz || 0.1]} /><meshBasicMaterial color="#e8622c" /></mesh>)}
    </group>
  );
}

const FULL = { lot: 0, foundation: 1, framing: 2, sheathing: 3, insulation: 4, drywall: 5, cladding: 6, finished: 7 };

const House = memo(function House({ house, materials, roof, level, stage, walker, furniture }) {
  const s = FULL[stage] ?? 7, count = house.levels.length, top = level ?? count - 1, whole = top === count - 1;
  const outerSwap = s < 6 ? { cladding: "sheathing" } : undefined, roofSwap = s < 6 ? { roofing: "underlay", cladding: "sheathing" } : undefined;
  const show = (on, list, swap, shadow) => on && <Meshes list={list} materials={materials} swap={swap} shadow={shadow} />;
  return (
    <group>
      {s === 0 && <Stakes house={house} materials={materials} />}
      {house.perLevel.map((g, i) => i <= top && (
        <group key={i}>
          {show(s >= 1, g.foundation)}
          {show(s >= 1, g.floors, s < 7 ? { floor: "concrete", tile: "concrete" } : undefined)}
          {show(s >= 2 && s < 5, g.framing)}
          {show(s === 4, g.insulation)}
          {show(s >= 3, g.outer, outerSwap)}
          {show(s >= 5, g.inner, s < 7 ? { paint: "drywall" } : undefined)}
          {show(s >= 5 && (i < top || roof), i === count - 1 ? g.topCeiling : g.ceilings)}
          {show(s >= 6, g.trimOut)}
          {show(s >= 7, g.trimIn)}
          {show(s >= 7 && furniture, g.furniture)}
          {s >= 7 && furniture && <Models list={house.models[i].furniture} />}
          {s >= 7 && (i < top || roof) && <Models list={house.models[i].ceiling} />}
        </group>
      ))}
      {show(s >= 3 && (roof || !whole ? roof && whole : false), house.roof, roofSwap)}
      {show(s >= 6 && roof && whole, house.roofTrim)}
      {show(s === 2 && whole, house.roofFrame)}
      {show(s >= 3 && roof, house.lowerRoof, roofSwap)}
      {show(s >= 6 && roof, house.lowerTrim)}
      {show(s === 2, house.lowerFrame)}
      {show(s >= 6 && roof, house.porch)}
      {s >= 6 && house.exits.map((e, i) => e.level <= top && <ExitDoor key={i} exit={e} materials={materials} walker={walker} />)}
    </group>
  );
});

/** Frames the house and glides between views instead of jumping. */
function Orbit({ house, active, view, interactive, spin, zoom }) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef(), glide = useRef(null), first = useRef(true);
  const { w, d } = house.box, aspect = size.width / Math.max(1, size.height), high = house.height;
  const target = useMemo(() => new THREE.Vector3(0, high * (view === "above" ? 0.1 : 0.42), 0), [high, view]);
  useEffect(() => {
    if (!active) { glide.current = null; return; }
    const reach = Math.max(w, d * 1.05, 36, high * 3.3) * 1.3 * (view === "above" ? 1.12 : 1);
    const dir = view === "above" ? new THREE.Vector3(0.12, 1.25, 0.62) : view === "back" ? new THREE.Vector3(-0.7, 0.26, -1) : new THREE.Vector3(-0.62, 0.2, 1);
    const to = dir.normalize().multiplyScalar(reach).add(target);
    // Narrow screens get a wider lens, not a longer walk back, so the trees stay out of the way.
    camera.fov = Math.min(70, THREE.MathUtils.radToDeg(2 * Math.atan(0.325 * Math.max(1, 1.6 / aspect)))); camera.near = 1; camera.far = 2400; camera.updateProjectionMatrix();
    if (first.current) { camera.position.copy(to); controls.current?.target.copy(target); controls.current?.update(); first.current = false; }
    else glide.current = { from: camera.position.clone(), t0: controls.current?.target.clone() || target.clone(), to, t: 0 };
    invalidate();
  }, [active, view, Math.round(w / 6), Math.round(d / 6), Math.round(Math.min(aspect, 1.6) * 8), camera]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const g = glide.current;
    if (!g || !controls.current) return;
    g.t = Math.min(1, g.t + dt / 0.9);
    const k = 1 - (1 - g.t) ** 3;
    camera.position.lerpVectors(g.from, g.to, k); controls.current.target.lerpVectors(g.t0, target, k); controls.current.update();
    if (g.t === 1) glide.current = null;
    invalidate();
  });
  if (!active) return null;
  return (
    <OrbitControls
      ref={controls} makeDefault enabled={interactive} enableDamping dampingFactor={0.08} enableZoom={interactive && zoom} autoRotate={spin} autoRotateSpeed={0.5}
      enablePan={false} minDistance={18} maxDistance={Math.max(w, d) * 4} maxPolarAngle={Math.PI / 2 - 0.03} onStart={() => { glide.current = null; }}
    />
  );
}

function Capture({ api }) {
  const { gl, scene, camera, invalidate } = useThree();
  useImperativeHandle(api, () => ({
    image: () => { gl.render(scene, camera); const url = gl.domElement.toDataURL("image/jpeg", 0.92); invalidate(); return url; },
  }), [gl, scene, camera, invalidate]);
  return null;
}

function Refresh({ on }) { const invalidate = useThree((s) => s.invalidate); useEffect(() => { invalidate(); }, [on, invalidate]); return null; }

/**
 * The house on its lot.
 * mode "orbit" turns around it, "walk" puts you inside at eye height.
 * `site` puts it on a real street instead of the plain yard. See land/LandScreen.jsx for what it holds.
 * level limits what shows to that story and below, for looking in from above.
 */
const HouseScene = forwardRef(function HouseScene(
  { plan, lot, mode = "orbit", view = "front", roof = true, level = null, stage = "finished", interactive = true, zoom = true, furniture = true, spin = false, detail = true, jump, onMove, pad, tour, onTourEnd, site, label = "3D model of the house" }, ref,
) {
  useAssets();
  const finishes = useMemo(() => finishesFor(plan.stories?.[0] || plan), [plan]);
  const look = JSON.stringify(finishes);
  const house = useMemo(() => buildHouse(plan, finishes), [plan, look]); // eslint-disable-line react-hooks/exhaustive-deps
  const kit = useMemo(() => makeMaterials(finishes), [look]); // eslint-disable-line react-hooks/exhaustive-deps
  const walker = useRef(null), fade = useRef(0);
  const [lost, setLost] = useState(false), [sharp, setSharp] = useState(2);
  useEffect(() => () => disposeHouse(house), [house]);
  useEffect(() => () => kit.dispose(), [kit]);
  const walking = mode === "walk", reach = Math.max(house.box.w, house.box.d) * 0.72 + 22;
  useEffect(() => { if (!walking) walker.current = null; }, [walking]);
  // On a real street the sun stands where it really would, seen from the home’s own direction.
  const sun = useMemo(() => {
    if (!site) return SUN;
    const [e, up, s] = sunAt(site.hour), [x0, z0] = site.scene.move([0, 0]), [x1, z1] = site.scene.move([e, s]), t = (-site.settled.turn * Math.PI) / 180, x = x1 - x0, z = z1 - z0;
    return new THREE.Vector3(Math.cos(t) * x + Math.sin(t) * z, up, -Math.sin(t) * x + Math.cos(t) * z).normalize();
  }, [site?.hour, site?.scene, site?.settled.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const spots = useMemo(() => {
    if (!site) return null;
    const { scene, settled: at } = site, home = [at.x, at.z], w = scene.lot.width, front = house.exits.find((e) => e.front && e.level === 0), to = (d) => front && [front.x + Math.sin(front.turn) * d, front.z + Math.cos(front.turn) * d], inLot = (p) => placed(p, at), reach = Math.max(house.box.d, house.box.w) / 2;
    return {
      street: standAt(house, at, [-w * 0.42, scene.lot.streetGap + 9], [home[0] + 4, home[1]]), across: standAt(house, at, [w * 0.5, scene.lot.streetGap + 33], home), along: standAt(house, at, [-w * 1.7, scene.lot.streetGap + 12], [w * 0.4, scene.lot.streetGap - 14]),
      door: front ? standAt(house, at, inLot(to(17)), inLot(to(0))) : standAt(house, at, [0, -4], home), back: standAt(house, at, [at.x + 12, at.z - reach - 26], home), porch: front ? standAt(house, at, inLot(to(5)), inLot(to(60))) : null,
    };
  }, [house, site?.scene, site?.settled]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = useMemo(() => (site ? walkRules(house, site.scene, site.settled, site.replaced) : null), [house, site?.scene, site?.settled, site?.replaced]); // eslint-disable-line react-hooks/exhaustive-deps
  const [leap, setLeap] = useState(null);
  useEffect(() => { if (site?.spot && walking) setLeap(site.spot.name === "inside" ? { level: 0, room: -1 } : spots[site.spot.name] || spots.street); }, [site?.spot]); // eslint-disable-line react-hooks/exhaustive-deps
  if (lost) return <div className="scene-lost"><p>The 3D view stopped.</p><button type="button" onClick={() => setLost(false)}>Restart it</button></div>;

  return (
    <Canvas
      events={safeEvents}
      shadows="soft" dpr={[1, detail ? sharp : 1.5]} frameloop={walking || spin ? "always" : "demand"} camera={{ fov: 36, near: 1, far: 2400 }}
      gl={{ antialias: !detail, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1, powerPreference: "high-performance" }}
      role="img" aria-label={label}
      onCreated={({ gl }) =>  gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); })}
    >
      {/* Slower computers draw fewer pixels, so walking stays smooth. */}
      {walking && <PerformanceMonitor bounds={() => [38, 200]} iterations={6} onDecline={() => setSharp((d) => Math.max(1, d - 0.35))} />}
      <fog attach="fog" args={site ? [HAZE, 380, 1250] : [HAZE, 260, 1000]} />
      <Sky sun={sun} />
      <Environment frames={1} resolution={128} environmentIntensity={0.95}><Sky light strength={1.15} /></Environment>
      {site ? <SiteSun sun={sun} site={site} walker={walker} walking={walking} ground={house.ground} /> : <directionalLight
          key={`${Math.round(reach / 8)}`} position={SUN.clone().multiplyScalar(160)} intensity={3.3} color="#fff0d9" castShadow
          shadow-mapSize={detail ? [4096, 4096] : [2048, 2048]} shadow-bias={-0.0002} shadow-normalBias={0.12} shadow-radius={3}
          shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-near={20} shadow-camera-far={330}
        />}
      {detail && (!site || (walking && site.showHome)) ? <Daylight fade={fade} house={house} materials={kit.all} sun={sun} on={(roof || walking) && FULL[stage] >= 5} /> : <PlainLight />}
      {(!site || site.showHome) && <House house={house} materials={kit.all} roof={roof || walking} level={walking ? null : level} stage={stage} walker={walker} furniture={furniture} />}
      {site && <Neighbourhood house={house} materials={kit.all} site={site} walking={walking} />}
      {site?.showHome && <Beds house={house} materials={kit.all} />}
      {site && !walking && <SiteOrbit house={house} site={site} />}
      {site?.showHome && !walking && <DragHome house={house} site={site} />}
      {!site && <Yard house={house} materials={kit.all} lot={lot} planted={stage === "finished"} paved={FULL[stage] >= 6} detail={detail} clearView={!walking} />}
      {!site && <Orbit house={house} active={!walking} view={view} interactive={interactive} spin={spin} zoom={zoom} />}
      {walking && detail && <Reflections house={house} materials={kit.all} walker={walker} light={fade} />}
      {walking && <Walker house={house} state={walker} site={site && { start: spots.street, keep, ghost: !site.showHome }} jump={leap || jump} onMove={onMove} pad={pad} tour={tour} onTourEnd={onTourEnd} />}
      <Refresh on={`${roof}${level}${stage}${furniture}${look}${site?.version}`} />
      {detail && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={walking ? 0.7 : 1.7} distanceFalloff={walking ? 0.3 : 1} intensity={walking ? 1 : 1.6} halfRes={!walking} quality="medium" color="#1a1510" />
          <Exposure walker={walker} walking={walking} light={fade} house={house} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <SMAA />
        </EffectComposer>
      )}
      <Capture api={ref} />
    </Canvas>
  );
});
export default HouseScene;
export { FLOOR_GAP };
