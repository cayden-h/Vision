/**
 * Works out how daylight fills the rooms. From a grid of points in the air it traces rays to the sky, the sun
 * and the surfaces around them, then lets the light bounce. Runs in the background so the page never stalls.
 */
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

self.onmessage = ({ data }) => {
  const { id, positions, triMaterial, albedo, grid, rooms, lamps, sun, sky, ground } = data;
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const order = new Uint32Array(positions.length / 3); for (let i = 0; i < order.length; i++) order[i] = i;
  geometry.setIndex(new THREE.BufferAttribute(order, 1));
  const bvh = new MeshBVH(geometry, { maxLeafTris: 6 }), index = geometry.index.array;
  const { nx, ny, nz, min, step } = grid, count = nx * ny * nz, ray = new THREE.Ray(), S = new THREE.Vector3(...sun.dir);
  const at = (x, y, z) => x + nx * (y + ny * z);

  // Which room each point is in, or -1.
  const inside = new Int16Array(count).fill(-1);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const px = min[0] + x * step[0], py = min[1] + y * step[1], pz = min[2] + z * step[2];
    inside[at(x, y, z)] = rooms.findIndex((r) => px > r.x0 + 0.3 && px < r.x1 - 0.3 && pz > r.z0 + 0.3 && pz < r.z1 - 0.3 && py > r.y0 + 0.1 && py < r.y1 - 0.1);
  }
  const spots = []; for (let i = 0; i < count; i++) if (inside[i] >= 0) spots.push(i);
  const RAYS = Math.max(64, Math.min(160, Math.round(6e5 / Math.max(1, spots.length)))), dirs = [];
  for (let i = 0; i < RAYS; i++) { const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }

  const blocked = (p, d, far) => { ray.origin.copy(p); ray.direction.copy(d); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return !!h && h.distance < far; };
  const to = new THREE.Vector3();
  // Rooms are plain boxes, so every point in one can see its own ceiling lights.
  const fromLamps = (p, n, room, out) => { for (const l of lamps) { if (l.room !== room) continue; to.set(l.x, l.y, l.z).sub(p); const d = to.length(); to.divideScalar(d); const c = n ? n.dot(to) : 1; if (c <= 0 || to.y < 0.05) continue; const e = (l.power * c * Math.min(1, to.y * 1.4)) / Math.max(4, d * d); out[0] += e; out[1] += e * 0.86; out[2] += e * 0.68; } };

  // First pass: what every ray meets.
  const total = spots.length * RAYS, cell = new Int32Array(total), fixed = new Float32Array(total * 3), back = new Float32Array(total * 3), normals = new Float32Array(total * 3), mat = new Uint8Array(total), ok = new Uint8Array(spots.length);
  const o = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), ea = new THREE.Vector3(), eb = new THREE.Vector3(), ec = new THREE.Vector3(), tmp = [0, 0, 0];
  const nearest = (q) => at(...[0, 1, 2].map((k) => Math.max(0, Math.min([nx, ny, nz][k] - 1, Math.round((q.getComponent(k) - min[k]) / step[k])))));
  spots.forEach((spot, s) => {
    const x = spot % nx, y = Math.floor(spot / nx) % ny, z = Math.floor(spot / nx / ny); let behind = 0;
    o.set(min[0] + x * step[0], min[1] + y * step[1], min[2] + z * step[2]);
    for (let r = 0; r < RAYS; r++) {
      const k = s * RAYS + r, d = dirs[r]; ray.origin.copy(o); ray.direction.copy(d);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide);
      if (!h) { cell[k] = -1; const c = d.y > 0 ? sky : ground; for (let j = 0; j < 3; j++) fixed[k * 3 + j] = c[j]; continue; }
      const f = h.faceIndex * 3; ea.fromArray(positions, index[f] * 3); eb.fromArray(positions, index[f + 1] * 3); ec.fromArray(positions, index[f + 2] * 3);
      n.crossVectors(eb.sub(ea), ec.sub(ea)).normalize(); if (n.dot(d) > 0) { n.negate(); if (h.distance < 0.6) behind++; }
      p.copy(o).addScaledVector(d, h.distance).addScaledVector(n, 0.04);
      mat[k] = triMaterial[index[f] / 3]; tmp.fill(0);
      const c = n.dot(S); if (c > 0 && !blocked(p, S, Infinity)) for (let j = 0; j < 3; j++) tmp[j] += sun.power[j] * c;
      fromLamps(p, n, inside[spot], tmp);
      for (let j = 0; j < 3; j++) { fixed[k * 3 + j] = tmp[j]; normals[k * 3 + j] = n.getComponent(j); }
      p.addScaledVector(n, Math.min(1.1, h.distance * 0.5)); cell[k] = nearest(p);
    }
    ok[s] = behind < RAYS * 0.2 ? 1 : 0;
  });

  // Then let it bounce. `a` is the average light at a point and `b` the way it leans.
  let a = new Float32Array(count * 3), b = new Float32Array(count * 9); const good = new Uint8Array(count);
  const spread = (values, width) => {
    const known = good.slice(), next = [];
    for (let pass = 0; pass < 24; pass++) {
      next.length = 0;
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = at(x, y, z); if (known[i]) continue; const near = [];
        if (x > 0) near.push(i - 1); if (x < nx - 1) near.push(i + 1); if (z > 0) near.push(i - nx * ny); if (z < nz - 1) near.push(i + nx * ny); if (y > 0) near.push(i - nx); if (y < ny - 1) near.push(i + nx);
        const lit = near.filter((q) => known[q]); if (lit.length) next.push([i, lit]);
      }
      if (!next.length) break;
      next.forEach(([i, lit]) => { for (let j = 0; j < width; j++) values[i * width + j] = lit.reduce((t, q) => t + values[q * width + j], 0) / lit.length; });
      next.forEach(([i]) => { known[i] = 1; });
    }
  };
  spots.forEach((spot, s) => { good[spot] = ok[s]; });
  for (let bounce = 0; bounce < 5; bounce++) {
    const a2 = new Float32Array(count * 3), b2 = new Float32Array(count * 9);
    spots.forEach((spot, s) => {
      for (let r = 0; r < RAYS; r++) {
        const k = s * RAYS + r, d = dirs[r], q = cell[k];
        for (let j = 0; j < 3; j++) {
          let light = fixed[k * 3 + j];
          if (q >= 0) {
            const lean = b[q * 9 + j * 3] * normals[k * 3] + b[q * 9 + j * 3 + 1] * normals[k * 3 + 1] + b[q * 9 + j * 3 + 2] * normals[k * 3 + 2];
            light = (albedo[mat[k] * 3 + j] / Math.PI) * (light + Math.max(0.15 * Math.PI * a[q * 3 + j], Math.PI * a[q * 3 + j] + 2 * Math.PI * lean));
          }
          light /= RAYS; a2[spot * 3 + j] += light; b2[spot * 9 + j * 3] += light * d.x; b2[spot * 9 + j * 3 + 1] += light * d.y; b2[spot * 9 + j * 3 + 2] += light * d.z;
        }
      }
    });
    a = a2; b = b2; spread(a, 3); spread(b, 9);
  }

  // Smooth within each room, then pack: colour in one texture, direction in the other.
  const colour = new Float32Array(count * 4), lean = new Float32Array(count * 4);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = at(x, y, z); let w = 0; const A = [0, 0, 0], B = [0, 0, 0];
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
      const q = at(X, Y, Z); if (inside[q] !== inside[i]) continue;
      const g = 1 / (1 + 2 * (dx * dx + dy * dy + dz * dz)); w += g;
      for (let j = 0; j < 3; j++) { A[j] += a[q * 3 + j] * g; B[j] += (b[q * 9 + j] * 0.3 + b[q * 9 + 3 + j] * 0.59 + b[q * 9 + 6 + j] * 0.11) * g; }
    }
    for (let j = 0; j < 3; j++) { colour[i * 4 + j] = A[j] / w; lean[i * 4 + j] = B[j] / w; }
    colour[i * 4 + 3] = lean[i * 4 + 3] = 1;
  }
  const brightness = rooms.map((_, r) => { let t = 0, n = 0; for (let i = 0; i < count; i++) if (inside[i] === r) { t += colour[i * 4] * 0.3 + colour[i * 4 + 1] * 0.59 + colour[i * 4 + 2] * 0.11; n++; } return n ? t / n : 0.4; });
  self.postMessage({ id, colour, lean, brightness }, [colour.buffer, lean.buffer]);
};
