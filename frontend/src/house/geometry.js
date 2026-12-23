/** Collects simple shapes and merges them into one mesh per material, so a whole house is a few draw calls. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { model } from "./assets";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** UVs in feet from position, so a texture keeps its real size on any shape. */
function worldUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
    const [u, v] = y > x && y > z ? [p.getX(i), p.getZ(i)] : x > z ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

export class Parts {
  constructor() { this.byMaterial = new Map(); this.matrix = new THREE.Matrix4(); this.models = []; }

  /** Everything added inside `fn` is placed at (x, y, z) and turned about the vertical axis. */
  at(x, y, z, turn, fn) {
    const before = this.matrix;
    this.matrix = before.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    fn(this);
    this.matrix = before;
  }

  add(material, geometry) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    Object.keys(g.attributes).forEach((k) => { if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); });
    if (!g.userData.keepUV) worldUV(g);
    g.applyMatrix4(this.matrix);
    if (!this.byMaterial.has(material)) this.byMaterial.set(material, []);
    this.byMaterial.get(material).push(g);
  }

  /**
   * Stands a real model on (x, y, z), sized to `w` feet wide, `h` tall or `d` deep.
   * Returns false when the model is not loaded, so the caller can draw a simple one.
   */
  model(name, x, y, z, { turn = 0, w, h, d } = {}) {
    const m = model(name);
    if (!m) return false;
    const one = w ? w / m.size.x : h ? h / m.size.y : d ? d / m.size.z : 1;
    const scale = new THREE.Vector3(one, h ? h / m.size.y : one, d ? d / m.size.z : one);
    const at = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), scale);
    this.models.push({ name, matrix: this.matrix.clone().multiply(at) });
    return true;
  }

  /** Box sitting on `y`, centred on x and z. `r` rounds the edges. */
  box(material, w, h, d, x = 0, y = 0, z = 0, r = 0) {
    if (w <= 0.001 || h <= 0.001 || d <= 0.001) return;
    const radius = Math.min(r, w / 2.02, h / 2.02, d / 2.02);
    const g = radius > 0.005 ? new RoundedBoxGeometry(w, h, d, 3, radius) : new THREE.BoxGeometry(w, h, d);
    this.add(material, g.translate(x, y + h / 2, z));
  }

  tube(material, r, h, x = 0, y = 0, z = 0, { top = r, axis = "y", sides = 20 } = {}) {
    const g = new THREE.CylinderGeometry(top, r, h, sides);
    if (axis === "x") g.rotateZ(Math.PI / 2); else if (axis === "z") g.rotateX(Math.PI / 2);
    this.add(material, g.translate(x, axis === "y" ? y + h / 2 : y, z));
  }

  ball(material, r, x, y, z, sy = 1) { this.add(material, new THREE.SphereGeometry(r, 16, 12).scale(1, sy, 1).translate(x, y, z)); }

  /** A soft cushion lying flat on `y`: full in the middle, pinched at the corners. */
  pillow(material, w, h, d, x, y, z, { lean = 0, seed = 0 } = {}) {
    const n = 20, half = (side) => {
      const g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getZ(i), full = Math.max(0, (1 - u ** 4) * (1 - v ** 4)) ** 0.55, crease = Math.sin(u * 7 + seed) * Math.sin(v * 5 + seed * 2) * 0.035 * full;
        p.setXYZ(i, (u * w / 2) * (1 - 0.07 * (1 - Math.abs(u)) * v * v - 0.05 * v * v * Math.abs(u) ** 0.5 * (1 - v * v)), side * (full * h / 2 + crease * h), (v * d / 2) * (1 - 0.07 * u * u * (1 - v * v)));
      }
      if (side < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; }
      g.computeVertexNormals(); return g;
    };
    for (const side of [1, -1]) this.add(material, half(side).rotateX(lean).translate(x, y + h / 2, z));
  }

  /** Bedding laid over a box, hanging down three sides, with soft folds. The open end faces -z. */
  drape(material, w, d, drop, x, y, z, { puff = 0.22, seed = 1 } = {}) {
    const nx = 72, nz = 60, W = w + drop * 2, D = d + drop, g = new THREE.PlaneGeometry(W, D, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position;
    const wave = (a, b) => Math.sin(a * 1.7 + seed) * Math.cos(b * 1.3 + seed * 2) * 0.5 + Math.sin(a * 3.1 + b * 2.3 + seed) * 0.3 + Math.sin(a * 5.3 - b * 4.1) * 0.13, round = 0.28;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getZ(i) + drop / 2 - 0, sx = Math.sign(u), over = Math.max(0, Math.abs(u) - w / 2), end = Math.max(0, v - d / 2), fall = Math.min(drop, Math.hypot(over, end));
      const bend = (o) => (o <= 0 ? 0 : round * Math.sin(Math.min(1, o / (round * 1.57)) * 1.57)), down = fall <= 0 ? 0 : fall < round * 1.57 ? round * (1 - Math.cos(fall / round)) : fall - round * 0.57;
      const edge = Math.min(1, (w / 2 - Math.abs(u) + 0.2) / 1.2, (d / 2 - v + 0.2) / 1.2), top = fall > 0 ? 0 : puff * Math.max(0, edge) ** 0.5 * (0.75 + 0.25 * wave(u, v)), folds = fall > 0.1 ? Math.sin((over > end ? v : u) * 4.6 + seed) * 0.07 * (fall / drop) : 0;
      p.setXYZ(i, sx * (Math.min(Math.abs(u), w / 2) + bend(over) + (over > 0 ? folds : 0)), top - down, Math.min(v, d / 2) + bend(end) + (end > 0 && over <= 0 ? folds : 0));
    }
    g.computeVertexNormals(); this.add(material, g.translate(x, y, z));
  }

  /** Smooth skin through a row of closed rings, each a list of [x, y, z]. `caps` closes both ends. */
  loft(material, rings, caps = true) {
    const n = rings[0].length, pos = rings.flat(2), ix = [];
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n; ix.push(a, c, b, b, c, d); }
    if (caps) [0, rings.length - 1].forEach((r) => { const mid = [0, 1, 2].map((k) => rings[r].reduce((t, q) => t + q[k], 0) / n), at = pos.length / 3; pos.push(...mid); for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); ix.push(...(r ? [at, b, a] : [at, a, b])); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    this.add(material, g);
  }

  /** Flat face from corners in counter-clockwise order. Optional UVs override the feet-based ones. */
  face(material, points, uvs) {
    const pos = [], uv = [];
    for (let i = 1; i < points.length - 1; i++) [0, i, i + 1].forEach((k) => { pos.push(...points[k]); if (uvs) uv.push(...uvs[k]); });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (uvs) { g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.userData.keepUV = true; }
    this.add(material, g);
  }

  /** [{ material, geometry }] */
  merge() {
    return [...this.byMaterial].map(([material, list]) => {
      const geometry = mergeGeometries(list);
      list.forEach((g) => g.dispose());
      return { material, geometry };
    });
  }
}
