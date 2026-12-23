import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { gardenKit, random } from "./garden";
import { Parts } from "./geometry";
import { roomAt } from "./walls";

/** Plants never take clicks, which keeps click-to-walk quick. */
const SKIP = () => null;
/** `at` holds [x, y, z, size, turn, height]. Height defaults to the size. */
export function Copies({ geometry, material, at, shadow = true }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    at.forEach(([x, y, z, s, r, h], i) => { o.position.set(x, y, z); o.scale.set(s, h ?? s, s); o.rotation.y = r; o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); });
    ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere();
  }, [at]);
  return <instancedMesh key={at.length} ref={ref} args={[geometry, material, at.length]} castShadow={shadow} receiveShadow raycast={SKIP} />;
}

/** A tree near the house. It hides while it stands between the camera and the house. */
function Tree({ kind, bark, leaf, at: [x, y, z, s, r], clearView }) {
  const ref = useRef();
  useFrame(({ camera }) => { const cx = camera.position.x, cz = camera.position.z, far = Math.hypot(cx, cz), d = Math.hypot(cx - x, cz - z), facing = (cx * (cx - x) + cz * (cz - z)) / (far * d || 1); ref.current.visible = !clearView || (d > 22 && !(d < far * 0.8 && facing > 0.86)); });
  return <group ref={ref} position={[x, y, z]} scale={s} rotation-y={r}><mesh geometry={kind.leaves} material={leaf} castShadow receiveShadow /><mesh geometry={kind.wood} material={bark} castShadow receiveShadow /></group>;
}

/** Planting beds along the front and back walls, and a spot for each shrub. */
function bedsFor(house) {
  const b = new Parts(), y = house.ground, { levels } = house;
  // Beds run along the front and back walls, and stop at doors.
  const spots = [];
  levels[0].pieces.filter((q) => q.axis === "h" && q.exterior).forEach((q) => {
    const dir = q.low ? 1 : -1; let s = q.a + 0.5;
    const doors = levels[0].doors.filter((d) => d.isExterior && Math.abs(d.y - q.at) < 0.6).sort((m, n) => m.x - n.x);
    [...doors.map((d) => [d.x - d.width / 2 - 2.6, d.x + d.width / 2 + 2.6]), [q.b - 0.5, q.b]].forEach(([a, e]) => {
      const len = a - s;
      if (len > 3) { const [x, z] = house.toScene(s + len / 2, q.at + dir * 1.9); if (!roomAt(levels[0].rooms, s + len / 2, q.at + dir * 1.9)) { b.box("mulch", len, 0.16, 3, x, y - 0.02, z, 0.07); const n = Math.floor(len / 2.7); for (let i = 0; i < n; i++) spots.push([x - len / 2 + (len / n) * (i + 0.5), z]); } }
      s = Math.max(s, e);
    });
  });
  return { list: b.merge(), spots };
}
const shrubsIn = (spots, y, rnd) => { const out = [[], []]; spots.forEach(([x, z], i) => out[i % 2].push([x, y, z, 0.72 + rnd() * 0.3, rnd() * 6])); return out; };

/** Only the planting that belongs to the house itself, for showing it on a real lot. */
export function Beds({ house, materials }) {
  const kit = useMemo(gardenKit, []), beds = useMemo(() => bedsFor(house), [house]), shrubs = useMemo(() => shrubsIn(beds.spots, house.ground, random(21)), [beds, house]);
  useEffect(() => () => beds.list.forEach((m) => m.geometry.dispose()), [beds]);
  return <group>{beds.list.map((m) => <mesh key={m.material} geometry={m.geometry} material={materials[m.material]} receiveShadow />)}{shrubs.map((at, i) => at.length > 0 && <Copies key={i} geometry={kit.shrubs[i]} material={kit.leaf} at={at} />)}</group>;
}

/** Lawn, street, drive, path, planting beds and trees, placed around whatever shape the house has. */
export default function Yard({ house, materials, lot, planted, paved = true, detail, clearView }) {
  const kit = useMemo(gardenKit, []);
  const { box, ground, exits, levels } = house, y = ground;
  const setback = lot ? Math.max(18, lot.front ?? 25) : 30;
  const street = box.d / 2 + setback; // scene z of the sidewalk

  const { paving, beds } = useMemo(() => {
    const p = new Parts();
    p.box("concrete", 900, 0.12, 5, 0, y - 0.04, street + 2.5); p.box("concrete", 900, 0.4, 0.6, 0, y - 0.3, street + 11.3); p.box("asphalt", 900, 0.1, 30, 0, y - 0.22, street + 26.5);
    p.box("concrete", 900, 0.4, 0.6, 0, y - 0.3, street + 41.8);
    for (let x = -300; x < 300; x += 18) p.box("white", 8, 0.02, 0.35, x, y - 0.12, street + 26.5);
    exits.filter((e) => e.level === 0).forEach((e) => {
      const facing = Math.cos(e.turn) > 0.5;
      if (paved && e.kind === "garage" && facing) p.box("concrete", e.w + 1.5, 0.14, street + 11 - e.z, e.x, y - 0.02, (street + 11 + e.z) / 2 + 0.2);
      if (paved && e.front && facing) p.box("concrete", 3.6, 0.12, Math.max(1, street - e.z - 5.5), e.x, y - 0.03, (street + e.z + 5.5) / 2);
    });
    return { paving: p.merge(), beds: bedsFor(house) };
  }, [house, street, exits, levels, y, paved]);
  useEffect(() => () => [...paving, ...beds.list].forEach((m) => m.geometry.dispose()), [paving, beds]);

  const plants = useMemo(() => {
    const rnd = random(21), shrubs = shrubsIn(beds.spots, y, rnd), near = [[], []], far = [], hw = box.w / 2, hd = box.d / 2;
    const drive = exits.filter((e) => e.kind === "garage").map((e) => e.x);
    [[-hw - 26, hd - 4], [hw + 22, hd + setback * 0.3], [-hw - 24, -hd - 14], [hw + 22, -hd - 20], [-hw * 0.35, -hd - 38], [hw * 0.6, -hd - 44]].forEach(([x, z], i) => { if (!drive.some((d) => Math.abs(d - x) < 14)) near[i % 2].push([x, y, z, 0.82 + rnd() * 0.3, rnd() * 6]); });
    for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, r = i < 60 ? 140 + rnd() * 80 : 230 + rnd() * 190, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(z - street - 20) > 38) far.push([x, y - 1, z, 1 + rnd() * 0.9, rnd() * 6]); }
    const grass = [], onPath = (x, z) => (z > street - 0.4) || exits.some((e) => e.level === 0 && Math.cos(e.turn) > 0.5 && z > e.z && Math.abs(x - e.x) < (e.kind === "garage" ? e.w / 2 + 1.2 : e.front ? 2.3 : 0)) || exits.some((e) => { const [dx, dz] = [x - e.x, z - e.z], f = dx * Math.sin(e.turn) + dz * Math.cos(e.turn), s = Math.abs(dx * Math.cos(e.turn) - dz * Math.sin(e.turn)); return f > 0 && f < (e.kind === "glass" ? 11.8 : 6.4) && s < (e.kind === "glass" ? e.w / 2 + 5 : 4.5); });
    if (detail) for (let i = 0; i < 34000; i++) { const x = (rnd() - 0.5) * (box.w + 90), z = -hd - 45 + rnd() * (box.d + 45 + setback), [px, py] = house.toPlan(x, z); if (!roomAt(levels[0].rooms, px, py) && !onPath(x, z) && !beds.spots.some(([a, b]) => Math.abs(a - x) < 1.6 && Math.abs(b - z) < 1.6)) grass.push([x, y - 0.02, z, 0.8 + rnd() * 0.6, rnd() * 6]); }
    return { near, far, shrubs, grass };
  }, [box, exits, beds, house, levels, setback, street, y, detail]);

  const outline = useMemo(() => {
    if (!lot) return null;
    const z1 = street, z0 = street - lot.depth, x = lot.width / 2;
    return new THREE.BufferGeometry().setFromPoints([[-x, z0], [x, z0], [x, z1], [-x, z1]].map(([a, b]) => new THREE.Vector3(a, y + 0.35, b)));
  }, [lot, street, y]);
  useEffect(() => () => outline?.dispose(), [outline]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={y - 0.03} material={materials.grass} receiveShadow><Lawn /></mesh>
      {paving.map((m) => <mesh key={m.material} geometry={m.geometry} material={materials[m.material]} receiveShadow />)}
      {planted && beds.list.map((m) => <mesh key={m.material} geometry={m.geometry} material={materials[m.material]} receiveShadow />)}
      {planted && plants.shrubs.map((at, i) => at.length > 0 && <Copies key={i} geometry={kit.shrubs[i]} material={kit.leaf} at={at} />)}
      {planted && plants.grass.length > 0 && <Copies geometry={kit.grass} material={kit.blades} at={plants.grass} shadow={false} />}
      {plants.near.flatMap((list, i) => list.map((at, k) => <Tree key={`${i}${k}`} kind={kit.trees[i]} bark={kit.bark} leaf={kit.leaf} at={at} clearView={clearView} />))}
      <Copies geometry={kit.far.leaves} material={kit.leaf} at={plants.far} shadow={false} /><Copies geometry={kit.far.wood} material={kit.bark} at={plants.far} shadow={false} />
      {outline && <lineLoop geometry={outline}><lineBasicMaterial color={lot.fits === false ? "#d8452a" : "#ffffff"} transparent opacity={lot.fits === false ? 1 : 0.7} /></lineLoop>}
    </group>
  );
}

export function Lawn() {
  const g = useMemo(() => { const c = new THREE.CircleGeometry(1100, 48), p = c.attributes.position, uv = c.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i)); return c; }, []);
  return <primitive object={g} attach="geometry" />;
}
