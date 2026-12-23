/**
 * Surface textures drawn in code: a colour map and a matching normal map.
 * Nothing is downloaded, so the model looks the same offline.
 * Geometry UVs are in feet, and `size` is how many feet one tile covers.
 */
import * as THREE from "three";

const N = 512;
const fract = (x) => x - Math.floor(x);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

/** Value noise that repeats every `px` by `py` cells, so tiles join cleanly. */
function noise(u, v, px, py = px) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (a, b) => hash(((a % px) + px) % px, (((b % py) + py) % py) + px * 7);
  return mix(mix(h(xi, yi), h(xi + 1, yi), sx), mix(h(xi, yi + 1), h(xi + 1, yi + 1), sx), sy);
}
const fbm = (u, v, p, q = p) => noise(u, v, p, q) * 0.5 + noise(u, v, p * 2, q * 2) * 0.27 + noise(u, v, p * 4, q * 4) * 0.15 + noise(u, v, p * 8, q * 8) * 0.08;
/** 1 in the middle of a cell, falling to 0 at its edges. `gap` is a share of the cell. */
const inset = (x, gap) => smooth(0, gap, Math.min(x, 1 - x));

const grain = (u, v, seed) => {
  const w = noise(u + seed, v, 6, 3) * 0.05;
  return 0.5 * noise(u + seed, v + w, 8, 128) + 0.35 * noise(u + seed * 3, v + w, 16, 256) + 0.15 * noise(u, v, 4, 24);
};

/** Each returns [red, green, blue, height], all 0 to 1. Light surfaces are tinted by the material. */
const SURFACES = {
  siding: { size: [4, 4], bump: 5, at: (u, v) => {
    const t = fract(v * 8), lip = smooth(0, 0.07, t), g = grain(u, v, Math.floor(v * 8) * 0.37);
    const c = mix(0.62, 1, lip) * (0.965 + g * 0.05);
    return [c, c, c, (1 - t) * 0.8 * lip + g * 0.03];
  } },
  batten: { size: [4, 4], bump: 4, at: (u, v) => {
    const t = Math.abs(fract(u * 3) - 0.5), b = 1 - smooth(0.045, 0.06, t), g = grain(v, u, 0.2);
    const c = (0.965 + g * 0.05) * (1 - 0.25 * smooth(0.055, 0.065, t) * (1 - smooth(0.065, 0.1, t)));
    return [c, c, c, b * 0.8 + g * 0.03];
  } },
  stucco: { size: [6, 6], bump: 1.6, at: (u, v) => {
    const n = fbm(u, v, 48), c = 0.94 + fbm(u, v, 4) * 0.08; return [c, c, c, n];
  } },
  brick: { size: [4, 4], bump: 3, at: (u, v) => {
    const row = Math.floor(v * 16), x = u * 6 + (row % 2) * 0.5, col = Math.floor(x) % 6;
    const face = inset(fract(x), 0.035) * inset(fract(v * 16), 0.1), k = hash(col, row), n = fbm(u, v, 32);
    const c = [mix(0.5, 0.68, k), mix(0.27, 0.36, k), mix(0.21, 0.27, k)].map((q) => q * (0.85 + n * 0.3));
    const m = 0.74 + n * 0.1;
    return [mix(m, c[0], face), mix(m * 0.97, c[1], face), mix(m * 0.92, c[2], face), face * 0.8 + n * 0.15];
  } },
  shingle: { size: [6, 6], bump: 3.5, at: (u, v) => {
    const row = Math.floor(v * 12), t = fract(v * 12), x = u * 8 + hash(row, 3) , col = ((Math.floor(x) % 8) + 8) % 8;
    const k = hash(col, row), slot = inset(fract(x), 0.025), n = noise(u, v, 128);
    const c = (0.72 + k * 0.28) * (0.88 + n * 0.2) * mix(0.5, 1, smooth(0, 0.12, t)) * mix(0.7, 1, slot);
    return [c, c, c, (1 - t) * 0.7 * slot + n * 0.15];
  } },
  clay: { size: [4, 4], bump: 6, at: (u, v) => {
    const t = fract(v * 4), x = fract(u * 6), h = Math.sin(x * Math.PI), k = hash(Math.floor(u * 6), Math.floor(v * 4)), n = fbm(u, v, 24);
    const c = (0.78 + k * 0.22) * (0.85 + n * 0.2) * mix(0.55, 1, h) * mix(0.6, 1, smooth(0, 0.1, t));
    return [c, c * 0.98, c * 0.95, h * 0.9 - t * 0.2];
  } },
  metal: { size: [4, 4], bump: 4, at: (u, v) => {
    const t = Math.abs(fract(u * 3) - 0.5), r = 1 - smooth(0.02, 0.045, t), c = 0.95 + noise(u, v, 8) * 0.05; return [c, c, c, r];
  } },
  oak: { size: [8, 8], bump: 0.9, at: (u, v) => {
    const row = Math.floor(v * 16), x = u * 1.0 + hash(row, 9), end = fract(x * 1), k = hash(row, Math.floor(x) % 1), g = grain(fract(x), v, k);
    const seam = inset(fract(v * 16), 0.03) * smooth(0, 0.002, Math.min(end, 1 - end));
    const c = (0.8 + k * 0.2) * (0.82 + g * 0.3) * mix(0.6, 1, seam);
    return [c, c * 0.985, c * 0.96, seam * 0.7 + g * 0.12];
  } },
  wood: { size: [4, 4], bump: 0.7, at: (u, v) => { const g = grain(u, v, 0.4), c = 0.8 + g * 0.3; return [c, c * 0.98, c * 0.95, g * 0.4]; } },
  tile: { size: [4, 4], bump: 1.6, at: (u, v) => {
    const f = inset(fract(u * 2), 0.008) * inset(fract(v * 2), 0.008), k = hash(Math.floor(u * 2), Math.floor(v * 2)), n = fbm(u, v, 6);
    const c = mix(0.76, 0.93 + k * 0.04 + (n - 0.5) * 0.08, f); return [c, c, c, f];
  } },
  subway: { size: [2, 2], bump: 1.5, at: (u, v) => {
    const row = Math.floor(v * 8), f = inset(fract(u * 4 + (row % 2) * 0.5), 0.025) * inset(fract(v * 8), 0.05), c = mix(0.8, 0.98, f); return [c, c, c, f];
  } },
  carpet: { size: [3, 3], bump: 1.4, at: (u, v) => { const n = noise(u, v, 160) * 0.6 + noise(u, v, 256) * 0.4, c = 0.84 + n * 0.16; return [c, c, c, n]; } },
  fabric: { size: [1.5, 1.5], bump: 1, at: (u, v) => {
    const w = 0.5 + 0.25 * Math.sin(u * 402.1) + 0.25 * Math.sin(v * 402.1), c = 0.86 + w * 0.1 + noise(u, v, 40) * 0.06; return [c, c, c, w];
  } },
  concrete: { size: [10, 10], bump: 0.7, at: (u, v) => {
    const n = fbm(u, v, 10), p = noise(u, v, 200), j = inset(u, 0.003) * inset(v, 0.003), c = (0.82 + n * 0.16 + p * 0.05) * mix(0.7, 1, j); return [c, c, c * 0.985, n * 0.4 + p * 0.3 + j * 0.4];
  } },
  asphalt: { size: [8, 8], bump: 1.5, at: (u, v) => { const n = noise(u, v, 240), c = 0.7 + n * 0.3; return [c, c, c, n]; } },
  grass: { size: [14, 14], bump: 1.6, at: (u, v) => {
    const n = fbm(u, v, 3), b = noise(u, v, 200) * 0.5 + noise(u, v, 256) * 0.5, c = (0.68 + b * 0.32) * (0.9 + n * 0.2);
    return [c * (0.9 + n * 0.1), c, c * 0.7, b];
  } },
  mulch: { size: [4, 4], bump: 4, at: (u, v) => { const n = noise(u, v, 40, 90) * 0.6 + noise(u, v, 100, 50) * 0.4, c = 0.5 + n * 0.5; return [c, c * 0.92, c * 0.85, n]; } },
  stone: { size: [6, 6], bump: 0.4, at: (u, v) => {
    const n = fbm(u, v, 4), vein = 1 - smooth(0, 0.035, Math.abs(fbm(u, v, 3) - 0.5 + (n - 0.5) * 0.4)), c = 0.95 + n * 0.05 - vein * 0.12; return [c, c, c * 0.995, 0.5];
  } },
};

const cache = new Map();
function canvasTexture(data, colour, size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  canvas.getContext("2d").putImageData(new ImageData(data, N, N), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / size[0], 1 / size[1]);
  tex.anisotropy = 12;
  if (colour) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** { map, normalMap } for a surface. Built once, then shared for the life of the page. */
export function surface(name) {
  if (cache.has(name)) return cache.get(name);
  const { size, bump, at } = SURFACES[name];
  const colour = new Uint8ClampedArray(N * N * 4), normal = new Uint8ClampedArray(N * N * 4), h = new Float32Array(N * N);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const [r, g, b, e] = at(x / N, 1 - (y + 0.5) / N);
    colour[i * 4] = r * 255; colour[i * 4 + 1] = g * 255; colour[i * 4 + 2] = b * 255; colour[i * 4 + 3] = 255; h[i] = e;
  }
  const get = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const dx = (get(x - 1, y) - get(x + 1, y)) * bump, dy = (get(x, y + 1) - get(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1);
    normal[i * 4] = (dx / l * 0.5 + 0.5) * 255; normal[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255; normal[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; normal[i * 4 + 3] = 255;
  }
  const set = { map: canvasTexture(colour, true, size), normalMap: canvasTexture(normal, false, size) };
  cache.set(name, set);
  return set;
}
