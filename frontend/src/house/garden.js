/** Trees, shrubs and grass. Leaves point out from the middle of each clump, which gives soft, full shading. */
import * as THREE from "three";
import { photo } from "./assets";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Leaves scattered through a set of balls: [x, y, z, radius]. Lower and inner leaves are darker. */
function foliage(balls, count, size, rnd, tint = [0.125, 0.205, 0.068]) {
  const pos = new Float32Array(count * 18), nor = new Float32Array(count * 18), col = new Float32Array(count * 18);
  const total = balls.reduce((n, b) => n + b[3] ** 2, 0), centre = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3();
  balls.forEach((b) => centre.add(new THREE.Vector3(b[0], b[1], b[2]).multiplyScalar(b[3] ** 2 / total)));
  const low = Math.min(...balls.map((b) => b[1] - b[3])), high = Math.max(...balls.map((b) => b[1] + b[3]));
  for (let i = 0; i < count; i++) {
    let pick = rnd() * total, b = balls[0];
    for (const c of balls) { pick -= c[3] ** 2; b = c; if (pick <= 0) break; }
    const z = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - z * z), depth = 0.72 + rnd() * 0.32;
    n.set(Math.cos(a) * r, z, Math.sin(a) * r); q.set(b[0], b[1], b[2]).addScaledVector(n, b[3] * depth);
    u.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); v.crossVectors(u, n).normalize(); u.addScaledVector(n, 0.5).normalize();
    const s = size * (0.7 + rnd() * 0.7), out = q.clone().sub(centre).normalize().lerp(n, 0.4); out.y += 0.25; out.normalize();
    const light = (0.55 + 0.5 * ((q.y - low) / (high - low))) * (0.65 + (depth - 0.72)) * (0.85 + rnd() * 0.35), warm = rnd() * 0.08;
    const pts = [[-1, 0], [0, -0.5], [1, 0], [-1, 0], [1, 0], [0, 0.5]];
    for (let k = 0; k < 6; k++) {
      const o = (i * 6 + k) * 3;
      pos[o] = q.x + (u.x * pts[k][0] + v.x * pts[k][1]) * s; pos[o + 1] = q.y + (u.y * pts[k][0] + v.y * pts[k][1]) * s; pos[o + 2] = q.z + (u.z * pts[k][0] + v.z * pts[k][1]) * s;
      nor[o] = out.x; nor[o + 1] = out.y; nor[o + 2] = out.z;
      col[o] = (tint[0] + warm) * light; col[o + 1] = tint[1] * light; col[o + 2] = tint[2] * light;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function limb(a, b, r0, r1) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 8, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2).toNonIndexed();
  const uv = g.attributes.uv, around = Math.max(1, Math.round((r0 * 6.28) / 3.3)) * 3.3; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * d.length());
  return g;
}

function tree(seed, leaves, size = 0.34) {
  const rnd = random(seed), balls = [[0, 19, 0, 6.5]], limbs = [limb([0, -0.5, 0], [0.3, 11, 0.2], 0.75, 0.45)];
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd() * 0.6, d = 5 + rnd() * 2.6, y = 14 + rnd() * 7, b = [Math.cos(a) * d, y, Math.sin(a) * d]; balls.push([...b, 3.7 + rnd() * 1.6]); limbs.push(limb([0.2, 7 + rnd() * 4, 0.1], b, 0.32, 0.1)); }
  return { leaves: foliage(balls, leaves, size, rnd), wood: mergeGeometries(limbs) };
}
function shrub(seed) { const rnd = random(seed), balls = []; for (let i = 0; i < 5; i++) balls.push([(rnd() - 0.5) * 1.8, 0.95 + rnd() * 0.5, (rnd() - 0.5) * 1.6, 0.9 + rnd() * 0.35]); return foliage(balls, 900, 0.15, rnd, [0.11, 0.21, 0.07]); }

const bark = () => { const p = photo("bark"); return new THREE.MeshStandardMaterial(p ? { map: p.map, normalMap: p.normalMap, roughness: 1, color: "#83705d" } : { color: "#6d5a49", roughness: 1 }); };

let kit;
/** Shared by every scene on the page. */
export function gardenKit() {
  if (kit) return kit;
  const blade = new THREE.BufferGeometry(), p = [], n = [], c = [], rnd = random(5);
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, x = (rnd() - 0.5) * 0.9, z = (rnd() - 0.5) * 0.9, h = 0.16 + rnd() * 0.17, w = 0.022, lean = 0.1; const dx = Math.cos(a), dz = Math.sin(a); p.push(x - dx * w, 0, z - dz * w, x + dx * w, 0, z + dz * w, x - dz * lean, h, z + dx * lean); for (let k = 0; k < 3; k++) { n.push(0, 1, 0); const l = k === 2 ? 1.12 : 0.62; c.push(l, l, l); } }
  blade.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); blade.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); blade.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  kit = {
    trees: [tree(11, 30000, 0.23), tree(29, 30000, 0.23)], far: { ...tree(47, 2600, 0.68) }, mid: [tree(11, 6500, 0.46), tree(61, 6500, 0.46)], shrubs: [shrub(3), shrub(8)], grass: blade,
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.75, side: THREE.DoubleSide }),
    bark: bark(),
    blades: new THREE.MeshStandardMaterial({ vertexColors: true, color: "#8fa368", roughness: 1, side: THREE.DoubleSide }),
  };
  // Two-sided leaves would flip their soft normals and look speckled, so keep them as written.
  [kit.leaf, kit.blades].forEach((m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;"); }; });
  return kit;
}
