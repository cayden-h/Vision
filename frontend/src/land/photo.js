/** Reads what it can from an aerial photo: roof colours and where the trees stand. */
import { bounds, inside } from "./shape";

/** `photo` is { data, width, height, reach }: RGBA pixels of a square that reaches `reach` feet each way from the centre. */
const pixel = (photo, x, z) => { const i = Math.floor(((x + photo.reach) / (photo.reach * 2)) * photo.width), j = Math.floor(((z + photo.reach) / (photo.reach * 2)) * photo.height); return i < 0 || j < 0 || i >= photo.width || j >= photo.height ? -1 : (j * photo.width + i) * 4; };

/** Middle colour of a roof, or null when it is outside the photo. Values are 0 to 255. */
export function roofColour(photo, ring) {
  const b = bounds(ring), list = [];
  for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) { const x = b.x0 + ((b.x1 - b.x0) * i) / 14, z = b.z0 + ((b.z1 - b.z0) * j) / 14; if (!inside(ring, x, z)) continue; const k = pixel(photo, x, z); if (k >= 0) list.push([photo.data[k], photo.data[k + 1], photo.data[k + 2]]); }
  if (list.length < 5) return null;
  // Greenish spots are branches over the roof. The brighter middle of the rest is the sunlit side.
  const bare = list.filter(([r, g, bl]) => g * 2 - r - bl < 14), use = (bare.length > 4 ? bare : list).sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]);
  return use[Math.floor(use.length * 0.6)];
}

/** Tree crowns as [x, z, radius] in feet. Dark green areas that are not roofs or paving, filled with circles, largest first. */
export function findTrees(photo, taken, limit = 170) {
  const cell = 3, n = Math.floor((photo.reach * 2) / cell), light = new Float32Array(n * n), green = new Float32Array(n * n), step = photo.width / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let r = 0, g = 0, b = 0, c = 0;
    for (let y = Math.floor(j * step); y < (j + 1) * step; y++) for (let x = Math.floor(i * step); x < (i + 1) * step; x++) { const k = (Math.min(photo.height - 1, y) * photo.width + Math.min(photo.width - 1, x)) * 4; r += photo.data[k]; g += photo.data[k + 1]; b += photo.data[k + 2]; c++; }
    light[j * n + i] = (r + g + b) / 3 / c; green[j * n + i] = (2 * g - r - b) / (r + g + b + 1);
  }
  const mid = [...light].sort((a, b) => a - b)[Math.floor(light.length / 2)], sum = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j < n; j++) { let row = 0; for (let i = 0; i < n; i++) { const k = j * n + i; row += light[k] < mid * 0.9 && green[k] > 0.02 ? 1 : 0; sum[(j + 1) * (n + 1) + i + 1] = sum[j * (n + 1) + i + 1] + row; } }
  const found = [], at = (i) => -photo.reach + (i + 0.5) * cell;
  for (const r of [6, 5, 4, 3]) for (let j = r; j < n - r; j++) for (let i = r; i < n - r; i++) {
    const w = n + 1, full = (sum[(j + r + 1) * w + i + r + 1] - sum[(j - r) * w + i + r + 1] - sum[(j + r + 1) * w + i - r] + sum[(j - r) * w + i - r]) / (2 * r + 1) ** 2;
    if (full > 0.74) found.push([r * 0.6 + full * 4, at(i), at(j), (r + 0.5) * cell]);
  }
  found.sort((a, b) => b[0] - a[0]); const out = [];
  for (const [, x, z, r] of found) { if (out.length >= limit) break; if (out.some(([a, b, q]) => Math.hypot(a - x, b - z) < (r + q) * 0.78) || taken(x, z)) continue; out.push([x, z, r]); }
  return out;
}
