/**
 * Furniture: the catalogue, 3D shapes, and a layout for each room type.
 * Shapes are drawn around their own centre with the front facing +z and the back to a wall.
 */
import * as THREE from "three";
import { alongX } from "./walls";

/** label, default width and depth in feet, group. `flat` pieces can be walked over. */
export const CATALOG = {
  sofa: { label: "Sofa", w: 7, d: 3.1, group: "Living" },
  armchair: { label: "Armchair", w: 2.9, d: 2.9, group: "Living" },
  coffee: { label: "Coffee table", w: 4, d: 2, group: "Living" },
  tv: { label: "TV", w: 5.6, d: 1.4, group: "Living" },
  bookcase: { label: "Bookcase", w: 3, d: 1.1, group: "Living" },
  rug: { label: "Rug", w: 9, d: 6, group: "Living", flat: true },
  plant: { label: "Plant", w: 1.6, d: 1.6, group: "Living" },
  lamp: { label: "Floor lamp", w: 1.3, d: 1.3, group: "Living" },
  bed: { label: "Bed", w: 5.2, d: 6.9, group: "Bedroom" },
  nightstand: { label: "Nightstand", w: 1.8, d: 1.5, group: "Bedroom" },
  dresser: { label: "Dresser", w: 5, d: 1.6, group: "Bedroom" },
  wardrobe: { label: "Closet shelves", w: 5, d: 1.9, group: "Bedroom" },
  counter: { label: "Counter", w: 4, d: 2.1, group: "Kitchen" },
  sink: { label: "Kitchen sink", w: 3, d: 2.1, group: "Kitchen" },
  oven: { label: "Range", w: 2.5, d: 2.1, group: "Kitchen" },
  fridge: { label: "Fridge", w: 3, d: 2.5, group: "Kitchen" },
  island: { label: "Island", w: 6, d: 3, group: "Kitchen" },
  table: { label: "Dining table", w: 6, d: 6.4, group: "Kitchen" },
  toilet: { label: "Toilet", w: 1.7, d: 2.4, group: "Bathroom" },
  vanity: { label: "Vanity", w: 4, d: 1.9, group: "Bathroom" },
  tub: { label: "Bathtub", w: 5, d: 2.7, group: "Bathroom" },
  shower: { label: "Shower", w: 4, d: 3, group: "Bathroom" },
  washer: { label: "Washer", w: 2.3, d: 2.4, group: "Other" },
  dryer: { label: "Dryer", w: 2.3, d: 2.4, group: "Other" },
  desk: { label: "Desk", w: 5, d: 4.4, group: "Other" },
  bench: { label: "Entry bench", w: 3.6, d: 1.3, group: "Other" },
  workbench: { label: "Workbench", w: 8, d: 2.6, group: "Other" },
  rack: { label: "Storage rack", w: 8, d: 3, group: "Other" },
  car: { label: "Car", w: 6.1, d: 15, group: "Other" },
};

const chair = (p, x, z, turn, wood = "oakWood") => p.at(x, 0, z, turn, () => {
  if (p.model("dining_chair_02", 0, 0, 0, { w: 1.5 })) return;
  p.box("linen", 1.4, 0.16, 1.4, 0, 1.42, 0, 0.06);
  p.box(wood, 1.4, 0.1, 1.4, 0, 1.33, 0);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.tube(wood, 0.055, b < 0 ? 2.85 : 1.35, a * 0.6, 0, b * 0.6, { sides: 10 });
  p.box(wood, 1.3, 0.55, 0.08, 0, 2.25, -0.62, 0.03);
});

const drawers = (p, material, w, h, z, y, cols, rows, handle = "brass") => {
  const cw = w / cols, rh = h / rows;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -w / 2 + cw * (c + 0.5), yy = y + rh * r;
    p.box(material, cw - 0.05, rh - 0.05, 0.06, x, yy + 0.025, z);
    p.box(handle, Math.min(0.5, cw * 0.35), 0.035, 0.07, x, yy + rh * 0.62, z + 0.05);
  }
};
const doorsFront = (p, w, h, z, y, count) => {
  const cw = w / count;
  for (let c = 0; c < count; c++) {
    const x = -w / 2 + cw * (c + 0.5);
    p.box("cabinet", cw - 0.04, h - 0.04, 0.06, x, y + 0.02, z);
    p.box("cabinet", cw - 0.36, h - 0.36, 0.02, x, y + 0.18, z + 0.035);
    p.box("brass", 0.035, 0.42, 0.07, x + (c % 2 ? -1 : 1) * (cw / 2 - 0.13), y + h * 0.6, z + 0.055);
  }
};
const baseCabinet = (p, w, d, { fronts = true } = {}) => {
  p.box("black", w, 0.32, d - 0.35, 0, 0, -0.12);
  p.box("cabinet", w, 2.55, d - 0.12, 0, 0.32, -0.06);
  if (fronts) { doorsFront(p, w, 1.95, d / 2 - 0.1, 0.34, Math.max(1, Math.round(w / 1.5))); drawers(p, "cabinet", w, 0.55, d / 2 - 0.1, 2.3, Math.max(1, Math.round(w / 1.5)), 1); }
  p.box("counter", w, 0.13, d + 0.04, 0, 2.87, 0.02);
};

const SHAPES = {
  sofa(p, w, d) {
    if (p.model("sofa_02", 0, 0, 0, { w })) { p.pillow("throw", 1.45, 0.55, 1.4, -w * 0.29, 1.72, -0.12, { lean: 1.15, seed: 1 }); p.pillow("cushion", 1.45, 0.55, 1.4, w * 0.29, 1.72, -0.12, { lean: 1.15, seed: 3 }); return; }
    const arm = 0.55, seats = w > 6 ? 3 : 2, sw = (w - arm * 2) / seats;
    p.box("sofa", w, 1.05, d - 0.1, 0, 0.35, 0, 0.12);
    p.box("sofa", w, 2.3, 0.75, 0, 0.35, -d / 2 + 0.42, 0.18);
    for (const s of [-1, 1]) p.box("sofa", arm, 1.75, d - 0.05, s * (w / 2 - arm / 2), 0.35, 0, 0.16);
    for (let i = 0; i < seats; i++) {
      const x = -w / 2 + arm + sw * (i + 0.5);
      p.box("sofa", sw - 0.03, 0.5, d - 0.95, x, 1.3, 0.36, 0.14);
      p.box("sofa", sw - 0.06, 1.15, 0.5, x, 1.75, -d / 2 + 0.95, 0.2);
    }
    p.box("cushion", 1.35, 1.2, 0.4, -w / 2 + arm + 0.75, 1.8, -d / 2 + 1.35, 0.18);
    p.box("throw", 1.2, 1.05, 0.38, w / 2 - arm - 0.7, 1.8, -d / 2 + 1.35, 0.17);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.tube("walnut", 0.08, 0.36, a * (w / 2 - 0.35), 0, b * (d / 2 - 0.35), { sides: 10 });
  },
  armchair(p, w, d) {
    if (p.model("modern_arm_chair_01", 0, 0, 0, { w: Math.min(w, 2.8) })) return;
    p.box("cushion", w, 0.95, d - 0.15, 0, 0.45, 0, 0.16); p.box("cushion", w, 2.2, 0.65, 0, 0.5, -d / 2 + 0.36, 0.2);
    for (const s of [-1, 1]) p.box("cushion", 0.45, 1.5, d - 0.1, s * (w / 2 - 0.23), 0.45, 0, 0.16);
    p.box("cushion", w - 0.95, 0.45, d - 0.85, 0, 1.3, 0.28, 0.14); p.box("linen", 1.2, 0.95, 0.35, 0, 1.75, -d / 2 + 0.9, 0.16);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.tube("walnut", 0.07, 0.48, a * (w / 2 - 0.3), 0, b * (d / 2 - 0.3), { sides: 10 });
  },
  coffee(p, w, d) {
    if (p.model("modern_coffee_table_01", 0, 0, 0, { turn: Math.PI / 2, d: w, w: d })) { p.box("books", 0.9, 0.1, 0.65, -w / 4, 1.3, 0.1); p.box("books2", 0.8, 0.09, 0.6, -w / 4, 1.4, 0.1); p.model("wooden_bowl_01", w / 5, 1.3, 0, { w: 1.1 }); return; }
    p.box("walnut", w, 0.14, d, 0, 1.2, 0, 0.05); p.box("walnut", w - 0.5, 0.08, d - 0.4, 0, 0.4, 0);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.box("walnut", 0.14, 1.2, 0.14, a * (w / 2 - 0.2), 0, b * (d / 2 - 0.2));
    p.box("books", 0.9, 0.1, 0.65, -w / 4, 1.34, 0.1); p.box("books2", 0.8, 0.09, 0.6, -w / 4, 1.44, 0.1);
    p.tube("ceramic", 0.22, 0.22, w / 4, 1.34, 0, { top: 0.36 });
  },
  tv(p, w, d) {
    if (p.model("modern_wooden_cabinet", 0, 0, 0, { w })) { const s = Math.min(w - 0.4, 5.2); p.box("black", s, 2.95, 0.12, 0, 2.45, -d / 2 + 0.16, 0.03); p.box("screen", s - 0.1, 2.85, 0.02, 0, 2.5, -d / 2 + 0.23); p.model("ceramic_vase_01", w / 2 - 0.55, 1.56, 0.1, { h: 0.8 }); p.model("potted_plant_04", -w / 2 + 0.55, 1.56, 0.1, { h: 0.75 }); return; }
    p.box("walnut", w, 1.15, d, 0, 0.45, 0, 0.04); drawers(p, "walnut", w - 0.1, 1.0, d / 2, 0.52, 3, 1);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("black", 0.1, 0.45, 0.1, a * (w / 2 - 0.3), 0, b * (d / 2 - 0.2));
    p.box("black", Math.min(w - 0.5, 5.2), 2.85, 0.12, 0, 2.15, -d / 2 + 0.22, 0.03); p.box("screen", Math.min(w - 0.6, 5.1), 2.75, 0.02, 0, 2.2, -d / 2 + 0.29);
    p.tube("pot", 0.17, 0.5, w / 2 - 0.4, 1.6, 0.1, { top: 0.12 });
  },
  bookcase(p, w, d) {
    const h = 6.4;
    for (const s of [-1, 1]) p.box("oakWood", 0.09, h, d, s * (w / 2 - 0.045), 0, 0);
    p.box("oakWood", w, h, 0.05, 0, 0, -d / 2 + 0.03);
    for (let i = 0; i <= 5; i++) {
      p.box("oakWood", w - 0.1, 0.09, d, 0, i * 1.26, 0);
      if (i === 5) break;
      let x = -w / 2 + 0.2; const stop = (i % 2 ? 0.55 : 0.8) * w - w / 2;
      for (let k = 0; x < stop; k++) { const t = 0.1 + ((k * 37 + i * 13) % 7) * 0.014, bh = 0.72 + ((k * 29 + i * 7) % 5) * 0.06; p.box(["books", "books2", "linen", "throw"][(k * 3 + i) % 4], t, bh, d * 0.68, x + t / 2, i * 1.26 + 0.09, 0); x += t + 0.012; }
      if (i % 2) p.tube("ceramic", 0.17, 0.45, w / 2 - 0.5, i * 1.26 + 0.09, 0, { top: 0.11 }); 
    }
  },
  rug(p, w, d) { p.box("linen", w, 0.045, d, 0, 0, 0); p.box("rug", w - 0.7, 0.05, d - 0.7, 0, 0, 0); },
  plant(p, w, d, it) {
    if (Math.round(it.x + it.y) % 3 ? p.model("pachira_aquatica_01", 0, 0.85, 0, { h: 4.9 }) : p.model("potted_plant_02", 0, 0, 0, { h: 3.1 })) { if (Math.round(it.x + it.y) % 3) { p.tube("pot", w * 0.32, 1.15, 0, 0, 0, { top: w * 0.4, sides: 36 }); p.tube("mulch", w * 0.37, 0.04, 0, 1.13, 0); } return; }
    p.tube("pot", w * 0.3, 1.1, 0, 0, 0, { top: w * 0.4 }); p.tube("mulch", w * 0.36, 0.05, 0, 1.06, 0);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, tilt = 0.1 + (i % 5) * 0.1, len = 1.9 + (i % 4) * 0.4;
      const rings = 5, L = [], R = [];
      for (let k = 0; k <= rings; k++) { const t = k / rings, out = Math.sin(tilt) * len * t * (0.6 + t * 0.7), up = 1.05 + Math.cos(tilt) * len * t - t * t * tilt * 0.9, half = 0.26 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)); const cx = Math.cos(a) * out, cz = Math.sin(a) * out; L.push([cx - Math.sin(a) * half, up, cz + Math.cos(a) * half]); R.push([cx + Math.sin(a) * half, up, cz - Math.cos(a) * half]); }
      for (let k = 0; k < rings; k++) p.face("leaf", [L[k], R[k], R[k + 1], L[k + 1]]);
    }
  },
  lamp(p) { p.tube("brass", 0.5, 0.08, 0, 0, 0); p.tube("brass", 0.04, 4.9, 0, 0, 0, { sides: 8 }); p.tube("lamp", 0.62, 0.95, 0, 4.6, 0, { top: 0.45 }); },
  bed(p, w, d) {
    p.box("oakWood", w + 0.1, 0.75, d - 0.1, 0, 0.3, 0.05, 0.05); p.box("oakWood", w + 0.2, 3.7, 0.22, 0, 0, -d / 2 + 0.12, 0.06);
    p.box("linen", w - 0.05, 0.85, d - 0.4, 0, 1.0, 0.1, 0.2); p.drape("duvet", w + 0.02, d * 0.62, 0.95, 0, 1.88, d * 0.16);
    p.box("linen", w + 0.1, 0.16, 0.9, 0, 1.92, -d * 0.12, 0.07); p.drape("throw", w + 0.16, 1.5, 0.75, 0, 2.02, d / 2 - 1.25, { puff: 0.09, seed: 4 });
    for (const s of w > 4.2 ? [-1, 1] : [0]) { p.pillow("linen", w > 4.2 ? w * 0.45 : 2.4, 0.75, 1.55, s * w * 0.24, 1.95, -d / 2 + 1, { lean: 0.42, seed: s + 2 }); p.pillow("cushion", 1.6, 0.6, 1.5, s * w * 0.21, 2.2, -d / 2 + 1.75, { lean: 0.75, seed: s + 5 }); }
  },
  nightstand(p, w, d) {
    if (p.model("side_table_01", 0, 0, 0, { w })) { p.box("books2", 0.75, 0.1, 0.55, 0.1, 1.06, 0); p.box("books", 0.7, 0.09, 0.5, 0.1, 1.16, 0); } else { p.box("oakWood", w, 1.35, d, 0, 0.45, 0, 0.04); drawers(p, "oakWood", w - 0.12, 1.2, d / 2, 0.52, 1, 2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("oakWood", 0.1, 0.46, 0.1, a * (w / 2 - 0.12), 0, b * (d / 2 - 0.12)); }
    p.tube("ceramic", 0.24, 0.7, 0, 1.8, 0, { top: 0.1 }); p.tube("lamp", 0.46, 0.7, 0, 2.55, 0, { top: 0.32 });
  },
  dresser(p, w, d) {
    p.box("oakWood", w, 2.4, d, 0, 0.35, 0, 0.04); drawers(p, "oakWood", w - 0.12, 2.2, d / 2, 0.44, w > 3.5 ? 2 : 1, 3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("oakWood", 0.12, 0.36, 0.12, a * (w / 2 - 0.15), 0, b * (d / 2 - 0.15));
    p.box("oakWood", 2.7, 2.7, 0.08, 0, 3.2, -d / 2 + 0.06); p.box("mirror", 2.5, 2.5, 0.02, 0, 3.3, -d / 2 + 0.11);
    p.model("ceramic_vase_01", w / 2 - 0.6, 2.75, 0, { h: 0.95 }) || p.tube("pot", 0.2, 0.55, w / 2 - 0.6, 2.75, 0, { top: 0.13 }); p.box("books", 0.85, 0.2, 0.6, -w / 2 + 0.7, 2.75, 0);
  },
  wardrobe(p, w, d) {
    p.box("white", w, 0.08, d - 0.3, 0, 6.6, -0.1); p.tube("chrome", 0.05, w - 0.1, 0, 5.9, 0, { axis: "x", sides: 10 });
    for (const s of [-1, 1]) p.box("white", 0.08, 6.7, d - 0.3, s * (w / 2 - 0.04), 0, -0.1);
    for (let x = -w / 2 + 0.35, k = 0; x < w / 2 - 0.3; x += 0.23, k++) p.box(["linen", "cushion", "throw", "books2", "sofa"][(k * 7) % 5], 0.13, 2.5 + ((k * 13) % 5) * 0.24, 1.25, x, 5.75 - 2.5 - ((k * 13) % 5) * 0.24, 0, 0.05);
    for (let i = 0; i < Math.floor(w / 1.4); i++) p.box("sofa", 1.1, 0.8, 1, -w / 2 + 0.8 + i * 1.4, 6.68, -0.1, 0.05);
  },
  counter(p, w, d, it) { baseCabinet(p, w, d); if (it.uppers !== false) { p.box("cabinet", w, 2.7, 1.05, 0, 4.7, -d / 2 + 0.53); doorsFront(p, w, 2.7, -d / 2 + 1.07, 4.7, Math.max(1, Math.round(w / 1.5))); } if (it.uppers !== false) p.box("subway", w, 1.72, 0.03, 0, 2.99, -d / 2 + 0.02); },
  sink(p, w, d) {
    baseCabinet(p, w, d); p.box("steel", w - 0.7, 0.03, d - 0.75, 0, 2.99, 0.12, 0.01); p.box("black", w - 0.85, 0.01, d - 0.9, 0, 3.025, 0.12);
    p.tube("chrome", 0.05, 1.15, 0, 3, -d / 2 + 0.32, { sides: 12 }); p.tube("chrome", 0.045, 0.75, 0, 4.12, -d / 2 + 0.66, { axis: "z", sides: 12 }); p.tube("chrome", 0.05, 0.25, 0, 3.9, -d / 2 + 1, { sides: 12 });
  },
  oven(p, w, d) {
    p.box("steel", w - 0.04, 2.95, d - 0.05, 0, 0.05, 0, 0.02); p.box("screen", w - 0.45, 1.1, 0.03, 0, 0.95, d / 2 - 0.02); p.tube("chrome", 0.05, w - 0.5, 0, 2.3, d / 2 + 0.12, { axis: "x", sides: 10 });
    p.box("black", w - 0.04, 0.05, d - 0.1, 0, 3, 0); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.tube("rubber", 0.33, 0.04, a * 0.58, 3.05, b * 0.48);
    for (let i = 0; i < 5; i++) p.tube("chrome", 0.08, 0.09, -0.85 + i * 0.42, 2.68, d / 2, { axis: "z", sides: 12 });
    p.box("subway", w, 3.4, 0.03, 0, 3, -d / 2 + 0.02); p.box("steel", w, 0.45, 1.6, 0, 5.4, -d / 2 + 0.8, 0.03); p.box("steel", 1.1, 3.1, 0.95, 0, 5.85, -d / 2 + 0.5);
  },
  fridge(p, w, d) {
    p.box("steel", w - 0.06, 5.9, d - 0.15, 0, 0.08, -0.06, 0.05); for (const s of [-1, 1]) { p.box("steel", w / 2 - 0.06, 3.7, 0.1, s * w / 4, 2.25, d / 2 - 0.08, 0.03); p.tube("chrome", 0.045, 2.2, s * 0.14, 2.9, d / 2 + 0.07, { sides: 10 }); }
    p.box("steel", w - 0.08, 1.95, 0.1, 0, 0.2, d / 2 - 0.08, 0.03); p.tube("chrome", 0.045, w - 0.7, 0, 1.85, d / 2 + 0.07, { axis: "x", sides: 10 }); p.box("cabinet", w, 1.35, d - 0.4, 0, 6.05, -0.18);
  },
  island(p, w, d) {
    p.box("cabinet", w - 0.3, 2.87, d - 1, 0, 0, -0.35); p.at(0, 0, -d / 2 + 0.16, Math.PI, () => drawers(p, "cabinet", w - 0.4, 2.5, 0, 0.3, Math.round(w / 2), 3)); p.box("counter", w, 0.15, d, 0, 2.87, 0, 0.02);
    const n = Math.max(2, Math.floor(w / 2.1)); for (let i = 0; i < n; i++) p.at(-w / 2 + (w / n) * (i + 0.5), 0, d / 2 + 0.1, 0, () => { p.tube("linen", 0.62, 0.18, 0, 2.05, 0); p.tube("walnut", 0.62, 0.08, 0, 1.98, 0); for (let k = 0; k < 4; k++) p.tube("walnut", 0.05, 2, Math.cos(k * 1.571 + 0.785) * 0.45, 0, Math.sin(k * 1.571 + 0.785) * 0.45, { sides: 8 }); });
    for (const s of [-1, 1]) { p.tube("black", 0.02, 2.6, s * w / 4, 6.4, 0, { sides: 6 }); p.tube("brass", 0.42, 0.55, s * w / 4, 5.85, 0, { top: 0.12 }); p.ball("lamp", 0.17, s * w / 4, 5.87, 0); }
    if (p.model("wooden_bowl_01", -w / 4, 3.02, 0, { w: 1.3 })) return;
    p.tube("ceramic", 0.3, 0.28, -w / 4, 3.02, 0, { top: 0.55 }); for (let i = 0; i < 4; i++) p.ball("throw", 0.17, -w / 4 + Math.cos(i * 1.6) * 0.2, 3.28, Math.sin(i * 1.6) * 0.2);
  },
  table(p, w, d) {
    const td = Math.max(2.6, d - 3), n = Math.max(1, Math.floor((w - 0.6) / 2));
    p.box("walnut", w, 0.15, td, 0, 2.35, 0, 0.05); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("walnut", 0.22, 2.35, 0.22, a * (w / 2 - 0.35), 0, b * (td / 2 - 0.35));
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); chair(p, x, td / 2 + 0.45, Math.PI); chair(p, x, -td / 2 - 0.45, 0); }
    if (p.model("potted_plant_04", 0, 2.5, 0, { h: 0.95 })) { for (const x of w > 5 ? [-w / 4, w / 4] : [0]) p.model("modern_ceiling_lamp_01", x, 5.6, 0, { h: 3.4 }); return; }
    p.tube("pot", 0.2, 0.65, 0, 2.5, 0, { top: 0.13 }); for (let i = 0; i < 9; i++) p.ball("leaf", 0.15, Math.cos(i * 2.4) * 0.26, 3.35 + (i % 3) * 0.16, Math.sin(i * 2.4) * 0.26);
    p.tube("black", 0.02, 2.8, 0, 6.2, 0, { sides: 6 }); p.tube("linen", 0.95, 0.75, 0, 5.5, 0, { top: 0.75, sides: 32 }); p.ball("lamp", 0.3, 0, 5.72, 0);
  },
  toilet(p, w, d) { p.box("ceramic", 1.45, 1.25, 0.7, 0, 1.35, -d / 2 + 0.36, 0.1); p.box("ceramic", 1.55, 0.1, 0.78, 0, 2.6, -d / 2 + 0.38, 0.04); p.tube("ceramic", 0.42, 1.25, 0, 0, 0.1, { top: 0.6 }); p.add("ceramic", ellipse(0.66, 0.17, 0.92, 0, 1.32, 0.25)); p.add("white", ellipse(0.68, 0.07, 0.94, 0, 1.46, 0.25)); p.tube("chrome", 0.08, 0.05, 0, 2.7, -d / 2 + 0.38); },
  vanity(p, w, d) {
    baseCabinet(p, w, d); const bowls = w > 4.8 ? [-w / 4, w / 4] : [0];
    for (const x of bowls) { p.add("ceramic", ellipse(0.75, 0.08, 0.55, x, 3.04, 0.1)); p.add("counter", ellipse(0.62, 0.02, 0.42, x, 3.09, 0.1)); p.tube("chrome", 0.045, 0.55, x, 3, -d / 2 + 0.3, { sides: 10 }); p.tube("chrome", 0.04, 0.42, x, 3.53, -d / 2 + 0.48, { axis: "z", sides: 10 }); }
    p.box("black", w - 0.7, 3.1, 0.06, 0, 3.6, -d / 2 + 0.05, 0.02); p.box("mirror", w - 0.8, 3, 0.02, 0, 3.65, -d / 2 + 0.09);
    p.box("brass", 1.5, 0.08, 0.1, 0, 7.1, -d / 2 + 0.12); for (const s of [-1, 0, 1]) p.ball("lamp", 0.16, s * 0.6, 7.05, -d / 2 + 0.3);
  },
  tub(p, w, d) {
    p.box("ceramic", w, 0.3, d, 0, 0, 0); for (const s of [-1, 1]) { p.box("ceramic", 0.28, 1.75, d, s * (w / 2 - 0.14), 0, 0, 0.1); p.box("ceramic", w, 1.75, 0.28, 0, 0, s * (d / 2 - 0.14), 0.1); }
    p.box("subway", w, 5.6, 0.04, 0, 1.7, -d / 2 + 0.03); p.tube("chrome", 0.05, 0.6, -w / 2 + 0.6, 2.2, -d / 2 + 0.3, { axis: "z", sides: 10 }); p.tube("chrome", 0.04, 3, -w / 2 + 0.6, 3.6, -d / 2 + 0.1, { sides: 10 }); p.tube("chrome", 0.22, 0.08, -w / 2 + 0.6, 6.45, -d / 2 + 0.55);
    p.box("waterGlass", w * 0.5, 4.9, 0.04, -w / 4, 1.75, d / 2 - 0.1);
  },
  shower(p, w, d) {
    p.box("tile", w, 0.12, d, 0, 0, 0); p.box("subway", w, 7, 0.04, 0, 0.12, -d / 2 + 0.03); p.box("waterGlass", w, 6.4, 0.05, 0, 0.12, d / 2 - 0.04); p.box("black", w, 0.07, 0.07, 0, 6.5, d / 2 - 0.04);
    p.box("black", 0.05, 0.9, 0.12, w / 2 - 0.5, 2.9, d / 2 + 0.03); p.tube("chrome", 0.04, 2.9, 0, 3.6, -d / 2 + 0.1, { sides: 10 }); p.tube("chrome", 0.04, 0.8, 0, 6.5, -d / 2 + 0.5, { axis: "z", sides: 10 }); p.tube("chrome", 0.34, 0.06, 0, 6.38, -d / 2 + 0.9);
  },
  washer(p, w, d) { appliance(p, w, d); }, dryer(p, w, d) { appliance(p, w, d); },
  desk(p, w, d) {
    const td = 2.3, z = -d / 2 + td / 2; p.box("oakWood", w, 0.13, td, 0, 2.35, z, 0.04); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("black", 0.12, 2.35, 0.12, a * (w / 2 - 0.15), 0, z + b * (td / 2 - 0.15));
    p.box("black", 2.1, 1.25, 0.08, 0, 2.95, z - 0.55, 0.02); p.box("screen", 2, 1.15, 0.02, 0, 3, z - 0.5); p.box("steel", 0.2, 0.55, 0.12, 0, 2.48, z - 0.62); p.box("steel", 1.4, 0.04, 0.45, 0, 2.48, z + 0.35);
    p.tube("brass", 0.25, 0.05, w / 2 - 0.5, 2.48, z - 0.4); p.tube("brass", 0.03, 1.2, w / 2 - 0.5, 2.5, z - 0.4, { sides: 8 }); p.tube("lamp", 0.32, 0.4, w / 2 - 0.5, 3.6, z - 0.4, { top: 0.2 }); p.box("books", 0.9, 0.22, 0.65, -w / 2 + 0.7, 2.48, z - 0.4); p.model("potted_plant_04", -w / 2 + 0.45, 2.48, z + 0.35, { h: 0.6 });
    p.at(0.1, 0, d / 2 - 1, Math.PI + 0.25, () => { p.box("cushion", 1.55, 0.3, 1.5, 0, 1.4, 0, 0.12); p.box("cushion", 1.45, 1.7, 0.22, 0, 1.95, -0.72, 0.1); p.tube("black", 0.08, 1.1, 0, 0.35, 0, { sides: 10 }); for (let i = 0; i < 5; i++) p.at(0, 0, 0, i * 1.257, () => { p.box("black", 0.1, 0.1, 0.95, 0, 0.25, 0.48); p.ball("black", 0.11, 0, 0.12, 0.92); }); });
  },
  bench(p, w, d) { p.model("wicker_basket_01", w / 5, 0.53, 0, { w: 1.2 }); p.box("oakWood", w, 0.14, d, 0, 1.35, 0, 0.04); p.box("linen", w - 0.1, 0.22, d - 0.1, 0, 1.49, 0, 0.1); for (const s of [-1, 1]) p.box("oakWood", 0.14, 1.35, d - 0.1, s * (w / 2 - 0.12), 0, 0); p.box("oakWood", w - 0.3, 0.08, d - 0.1, 0, 0.45, 0); p.box("oakWood", w, 0.35, 0.08, 0, 5.2, -d / 2 + 0.04); for (let i = 0; i < 4; i++) p.box("black", 0.08, 0.26, 0.18, -w / 2 + (w / 4) * (i + 0.5), 5.1, -d / 2 + 0.14); },
  workbench(p, w, d) { p.box("oakWood", w, 0.25, d, 0, 2.8, 0, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("steel", 0.25, 2.8, 0.25, a * (w / 2 - 0.2), 0, b * (d / 2 - 0.2)); p.box("steel", w - 0.4, 0.1, d - 0.4, 0, 0.7, 0); p.box("oakWood", w, 3, 0.1, 0, 3.6, -d / 2 + 0.06); p.box("throw", 1.6, 0.9, 1, -w / 4, 3.05, 0, 0.06); p.box("black", 1, 0.7, 0.9, w / 4, 3.05, 0, 0.05); },
  rack(p, w, d) { for (const a of [-1, 1]) for (const b of [-1, 1]) p.box("books2", 0.22, 9.5, 0.22, a * (w / 2 - 0.12), 0, b * (d / 2 - 0.12)); for (const y of [0.6, 3.7, 6.8]) { p.box("throw", w, 0.35, 0.14, 0, y, d / 2 - 0.1); p.box("throw", w, 0.35, 0.14, 0, y, -d / 2 + 0.1); p.box("steel", w, 0.08, d, 0, y + 0.35, 0); for (let i = 0; i < 3; i++) if ((i + y) % 2 > 0.3) p.box("oakWood", w / 3 - 0.4, 1.6 + (i % 2) * 0.5, d - 0.6, -w / 2 + (w / 3) * (i + 0.5), y + 0.43, 0, 0.03); } },
  car(p, w, d) {
    const N = 40, pow = (v, e) => Math.sign(v) * Math.abs(v) ** e, ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // Body: slices from the tail to the nose, each a rounded box.
    const body = Array.from({ length: 33 }, (_, k) => {
      const s = -1 + k / 16, z = (s * d) / 2, half = (w / 2) * (1 - 0.13 * Math.abs(s) ** 5), end = 1 - 0.32 * ramp(0.9, 1, Math.abs(s)), top = 3.42 - 0.5 * ramp(0.25, 0.98, s), low = 0.85 + 0.3 * ramp(0.72, 1, Math.abs(s)), mid = (top + low) / 2, tall = ((top - low) / 2) * end;
      return Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, y = pow(Math.sin(a), 0.5); return [-half * end ** 0.5 * pow(Math.cos(a), 0.42) * (1 - 0.05 * Math.max(0, y)), mid + tall * y, z]; });
    });
    p.loft("carPaint", body);
    // Cabin: slices from the doors up to the roof, narrower and shorter as they rise.
    const slice = (v) => { const y = 3.2 + v * 2, half = w * (0.445 - 0.085 * v), back = d * (-0.46 + 0.06 * v), front = d * (0.2 - 0.17 * v), mid = (back + front) / 2; return Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return [half * pow(Math.cos(a), 0.3), y, mid + ((front - back) / 2) * pow(Math.sin(a), 0.3)]; }); };
    p.loft("screen", [0, 0.3, 0.6, 0.86].map(slice), false);
    const roof = slice(0.86), cx = roof.reduce((t, q) => t + q[2], 0) / N; p.loft("carPaint", [[1.012, 0], [1.012, 0.1], [0.97, 0.2], [0.8, 0.27], [0.4, 0.3]].map(([k, up]) => roof.map(([x, y, z]) => [x * k, y + up - 0.02, cx + (z - cx) * k])));
    for (const s of [-1, 1]) for (const [z0, z1] of [[-0.09, -0.09], [0.2, 0.05], [-0.3, -0.29]]) { const a = [s * w * 0.446, 3.3, z0 * d], b = [s * w * 0.375, 4.95, z1 * d], k = 0.13; p.loft("carPaint", [a, b].map(([x, y, z]) => [[x - 0.05, y, z - k], [x + 0.05, y, z - k], [x + 0.05, y, z + k], [x - 0.05, y, z + k]])); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const x = a * (w / 2 - 0.4), z = b * d * 0.305;
      p.tube("rubber", 1.36, 0.86, x, 1.2, z, { axis: "x", sides: 40 }); p.tube("rubber", 1.12, 0.92, x, 1.14, z, { axis: "x", sides: 40 }); p.tube("steel", 0.76, 0.95, x, 1.14, z, { axis: "x", sides: 36 }); p.tube("black", 0.64, 0.965, x, 1.14, z, { axis: "x", sides: 36 });
      for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; p.tube("steel", 0.1, 0.985, x, 1.14 + Math.sin(t) * 0.34, z + Math.cos(t) * 0.34, { axis: "x", sides: 10 }); }
      p.tube("steel", 0.17, 1, x, 1.14, z, { axis: "x", sides: 16 });
    }
    for (const a of [-1, 1]) { p.box("lamp", 1.15, 0.24, 0.3, a * w * 0.31, 2.42, d / 2 - 0.27, 0.08); p.box("tailLight", 1, 0.3, 0.25, a * w * 0.32, 2.75, -d / 2 + 0.2, 0.08); p.box("carPaint", 0.55, 0.42, 0.3, a * (w / 2 + 0.12), 3.45, d * 0.13, 0.12); for (const z of [-0.02, -0.22]) p.box("steel", 0.06, 0.07, 0.45, a * w * 0.487, 2.95, z * d, 0.02); }
    p.box("black", w * 0.46, 0.42, 0.2, 0, 1.75, d / 2 - 0.17, 0.08); p.box("white", 1, 0.45, 0.06, 0, 1.75, -d / 2 + 0.06, 0.02);
  },
  generic(p, w, d) { p.box("oakWood", w, 2.6, d, 0, 0, 0, 0.08); },
};
function ellipse(rx, h, rz, x, y, z) { return new THREE.CylinderGeometry(1, 0.94, h, 28).scale(rx, 1, rz).translate(x, y + h / 2, z); }
function appliance(p, w, d) { p.box("white", w - 0.06, 3.1, d - 0.1, 0, 0, 0, 0.06); p.tube("chrome", 0.75, 0.08, 0, 1.5, d / 2 - 0.02, { axis: "z", sides: 32 }); p.tube("screen", 0.58, 0.12, 0, 1.5, d / 2 - 0.01, { axis: "z", sides: 32 }); p.box("steel", w - 0.3, 0.35, 0.03, 0, 2.6, d / 2 - 0.04); }

const ALIAS = { "tv-unit": "tv", stove: "oven", range: "oven", refrigerator: "fridge", "dining-table": "table", bathtub: "tub", couch: "sofa", closet: "wardrobe" };
export const itemType = (item) => ALIAS[item.type] || item.type;
const TURN = { top: Math.PI, bottom: 0, left: -Math.PI / 2, right: Math.PI / 2 };

/** Which way a piece faces: "top" is toward the street. Older plans do not say, so face away from the nearest wall. */
export function faceOf(item, rooms) {
  if (item.face) return item.face;
  const cx = item.x + item.w / 2, cy = item.y + item.h / 2;
  const r = rooms.find((q) => cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + q.h);
  if (!r) return "bottom";
  const gaps = { bottom: item.y - r.y, top: r.y + r.h - item.y - item.h, right: item.x - r.x, left: r.x + r.w - item.x - item.w };
  const type = CATALOG[itemType(item)];
  const wide = type && type.w > type.d ? (item.w >= item.h ? ["bottom", "top"] : ["left", "right"]) : type && type.d > type.w ? (item.h >= item.w ? ["bottom", "top"] : ["left", "right"]) : Object.keys(gaps);
  return wide.reduce((a, b) => (gaps[b] < gaps[a] ? b : a));
}

/** Adds one piece at plan position. (px, pz) turns plan feet into scene feet. */
export function addFurniture(parts, item, rooms, toScene) {
  if (item.isRoom || ["door", "window", "stair", "note"].includes(item.type)) return;
  const face = faceOf(item, rooms), sideways = face === "left" || face === "right";
  const [x, z] = toScene(item.x + item.w / 2, item.y + item.h / 2);
  // The plan’s y axis points away from the viewer, so top and bottom swap in the scene.
  const turn = TURN[face === "top" ? "bottom" : face === "bottom" ? "top" : face];
  parts.at(x, 0, z, turn, () => (SHAPES[itemType(item)] || SHAPES.generic)(parts, sideways ? item.h : item.w, sideways ? item.w : item.h, item));
}

// ── Layouts ──────────────────────────────────────────────────────────────────

const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
const hit = (a, b, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w > b.x - gap && a.y < b.y + b.h + gap && a.y + a.h > b.y - gap;
let serial = 0;
const id = () => `f${Date.now().toString(36)}${(serial++).toString(36)}`;

function layout(room, openings, primary) {
  const placed = [], WALL = 0.3;
  const blocked = [], glazed = [];
  openings.forEach((o) => {
    const h = alongX(o), at = h ? o.y : o.x, c = h ? o.x : o.y;
    const [a, b, e1, e2] = h ? [room.x, room.x + room.w, room.y, room.y + room.h] : [room.y, room.y + room.h, room.x, room.x + room.w];
    if (c + o.width / 2 < a || c - o.width / 2 > b) return;
    const low = Math.abs(at - e1) < 0.6, high = Math.abs(at - e2) < 0.6;
    if (!low && !high) return;
    const depth = o.type === "window" ? 0.6 : 3, start = low ? e1 : e2 - depth;
    (o.type === "window" ? glazed : blocked).push(h ? { x: c - o.width / 2, y: start, w: o.width, h: depth } : { x: start, y: c - o.width / 2, w: depth, h: o.width });
  });
  const fits = (r, tall, gap = 0) => r.x >= room.x + WALL - 0.01 && r.y >= room.y + WALL - 0.01 && r.x + r.w <= room.x + room.w - WALL + 0.01 && r.y + r.h <= room.y + room.h - WALL + 0.01
    && !blocked.some((b) => hit(r, b)) && !(tall && glazed.some((g) => hit(r, g))) && !placed.some((q) => q.type !== "rug" && hit(r, q, gap));
  const put = (type, r, face, extra) => { const it = { id: id(), type, x: r.x, y: r.y, w: r.w, h: r.h, face, ...extra }; placed.push(it); return it; };
  /** Slot with its back to `wall`, `s` feet along it. */
  const slot = (wall, w, d, s) => {
    if (wall === "top") return { x: room.x + s, y: room.y + WALL, w, h: d };
    if (wall === "bottom") return { x: room.x + s, y: room.y + room.h - WALL - d, w, h: d };
    if (wall === "left") return { x: room.x + WALL, y: room.y + s, w: d, h: w };
    return { x: room.x + room.w - WALL - d, y: room.y + s, w: d, h: w };
  };
  const length = (wall) => (wall === "top" || wall === "bottom" ? room.w : room.h);
  const SIDES = ["bottom", "left", "right", "top"];
  /** Every free position on the walls, best first. `prefer` is 0 for a corner and 0.5 for the middle. */
  const options = (type, w, d, { tall = false, prefer = 0.5, sides = SIDES, clear = 0 } = {}) => {
    const out = [];
    sides.forEach((wall, i) => {
      const L = length(wall) - w - WALL * 2;
      if (L < -0.01) return;
      for (let s = 0; s <= L + 0.01; s += 0.25) {
        const r = slot(wall, w, d, s + WALL), t = L > 0.1 ? s / L : 0.5;
        if (!fits(r, tall)) continue;
        if (clear && !fits(slot(wall, w, d + clear, s + WALL), false)) continue;
        out.push({ wall, r, s: s + WALL, cost: Math.min(Math.abs(t - prefer), Math.abs(t - 1 + prefer)) * 2 + i * 0.15 });
      }
    });
    return out.sort((a, b) => a.cost - b.cost);
  };
  const onWall = (type, w, d, opts) => { const o = options(type, w, d, opts)[0]; return o ? { ...put(type, o.r, OPPOSITE[o.wall], opts?.extra), wall: o.wall, s: o.s } : null; };
  const corner = (type, size) => {
    for (const [x, y] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { const r = { x: x ? room.x + room.w - WALL - size - 0.2 : room.x + WALL + 0.2, y: y ? room.y + room.h - WALL - size - 0.2 : room.y + WALL + 0.2, w: size, h: size }; if (fits(r, false, 0.1)) return put(type, r, "bottom"); }
    return null;
  };
  const area = room.w * room.h, short = Math.min(room.w, room.h);

  const make = {
    living() {
      if (short < 8) { corner("plant", 1.6); return; }
      // Seating faces the TV across the shorter distance that still leaves room to walk.
      const best = options("tv", 5.6, 1.4, { tall: true }).map((o) => {
        const across = o.wall === "top" || o.wall === "bottom" ? room.h : room.w, gap = Math.min(across - 1.4 - 3.1 - 1.2, 8), mid = o.s + 2.8;
        const s = mid - 3.5, r = slot(o.wall, 7, 3.1, s), shift = 1.4 + gap;
        if (o.wall === "top") r.y += shift; else if (o.wall === "bottom") r.y -= shift; else if (o.wall === "left") r.x += shift; else r.x -= shift;
        return gap >= 4.5 && fits(r, false) ? { o, r, gap, mid } : null;
      }).find(Boolean);
      if (best) {
        const { o, r, gap, mid } = best, h = o.wall === "top" || o.wall === "bottom", rug = slot(o.wall, 9, Math.min(gap + 1, 7), mid - 4.5), push = 1.4 + Math.max(0.6, gap - 5);
        if (o.wall === "top") rug.y += push; else if (o.wall === "bottom") rug.y -= push; else if (o.wall === "left") rug.x += push; else rug.x -= push;
        if (rug.x > room.x && rug.y > room.y && rug.x + rug.w < room.x + room.w && rug.y + rug.h < room.y + room.h) put("rug", rug, "bottom");
        put("tv", o.r, OPPOSITE[o.wall]); put("sofa", r, o.wall);
        const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 }, k = 3.4 * (o.wall === "top" || o.wall === "left" ? -1 : 1);
        const t = h ? { x: c.x - 2, y: c.y + k - 1, w: 4, h: 2 } : { x: c.x + k - 1, y: c.y - 2, w: 2, h: 4 };
        if (fits(t)) put("coffee", t, h ? "bottom" : "right");
        for (const side of [1, -1]) {
          const a = h ? { x: side > 0 ? r.x + r.w + 0.6 : r.x - 3.5, y: c.y + k * 0.9 - 1.45, w: 2.9, h: 2.9 } : { x: c.x + k * 0.9 - 1.45, y: side > 0 ? r.y + r.h + 0.6 : r.y - 3.5, w: 2.9, h: 2.9 };
          if (fits(a, false, 0.2)) { put("armchair", a, h ? (side > 0 ? "left" : "right") : side > 0 ? "top" : "bottom"); break; }
        }
      } else onWall("sofa", 7, 3.1, { clear: 2 });
      if (area > 170) onWall("bookcase", 3, 1.1, { tall: true, prefer: 0.1 });
      corner("lamp", 1.3); corner("plant", 1.6);
    },
    kitchen() {
      // One run on the longest wall without a doorway, then a second run if there is space.
      const free = (wall) => { let run = 0, start = 0, top = { len: 0, s: 0 }; for (let s = 0; s <= length(wall) - WALL * 2 - 0.5; s += 0.5) { if (fits(slot(wall, 0.5, 2.1, s + WALL))) { if (!run) start = s; run += 0.5; if (run > top.len) top = { len: run, s: start }; } else run = 0; } return { wall, ...top }; };
      const run = SIDES.map(free).sort((a, b) => b.len - a.len)[0];
      if (!run || run.len < 7.5) { onWall("fridge", 3, 2.5, { tall: true, prefer: 0 }); onWall("oven", 2.5, 2.1, { tall: true }); onWall("sink", 3, 2.1); return; }
      const len = Math.min(run.len, 16), kinds = [["fridge", 3, 2.5]], spare = len - 8.5;
      const c = (w) => ["counter", w, 2.1];
      if (spare >= 1) kinds.push(c(spare / 3)); kinds.push(["oven", 2.5, 2.1]); if (spare >= 1) kinds.push(c(spare / 3)); kinds.push(["sink", 3, 2.1]); if (spare >= 1) kinds.push(c(spare / 3));
      const total = kinds.reduce((n, k) => n + k[1], 0), windowAt = glazed.find((g) => hit(slot(run.wall, len, 1, run.s + WALL), g));
      let s = run.s + WALL;
      const lay = (list) => { let at = s; return list.map(([type, w, d]) => { const r = slot(run.wall, w, d, at); at += w; return { type, r, glass: glazed.some((g) => hit(r, g)) }; }); };
      // Keep the range and fridge off the window when the run allows it.
      const score = (l) => l.filter((q) => q.glass && (q.type === "fridge" || q.type === "oven")).length;
      const a = lay(kinds), b = windowAt ? lay([...kinds].reverse()) : a;
      (score(b) < score(a) ? b : a).forEach(({ type, r, glass }) => put(type, r, OPPOSITE[run.wall], type === "counter" && glass ? { uppers: false } : undefined));
      s += total;
      const h = run.wall === "top" || run.wall === "bottom", across = h ? room.h : room.w, iw = Math.min(6.5, length(run.wall) - 6);
      if (across >= 11 && iw >= 4) { const r = slot(run.wall, iw, 3, WALL + (length(run.wall) - iw) / 2 - 0.3), k = 5.6; if (run.wall === "top") r.y += k; else if (run.wall === "bottom") r.y -= k; else if (run.wall === "left") r.x += k; else r.x -= k; if (fits(r)) put("island", r, OPPOSITE[run.wall]); }
    },
    dining() {
      // Largest table that leaves the doorways clear, nudged off centre when needed.
      const h = room.w >= room.h, L = Math.max(room.w, room.h) - 3, D = short - 1;
      let best = null;
      for (let w = 7; w >= 2.5; w -= 0.5) for (const d of [6.4, 5.8, 5.2]) for (const shift of [0, 1, -1, 2, -2]) for (const across of [0, 0.8, -0.8]) {
        if (best || w > L || d > D) continue;
        const [rw, rh] = h ? [w, d] : [d, w], r = { x: room.x + (room.w - rw) / 2 + (h ? shift : across), y: room.y + (room.h - rh) / 2 + (h ? across : shift), w: rw, h: rh };
        if (fits(r)) best = r;
      }
      if (best) put("table", best, h ? "bottom" : "right");
      corner("plant", 1.6);
    },
    bedroom() {
      const sizes = primary && short >= 12 ? [[6.3, 6.9], [5.2, 6.9]] : short < 9 ? [[3.4, 6.6]] : [[5.2, 6.9], [4.5, 6.6], [3.4, 6.6]];
      let bed = null;
      for (const [w, d] of sizes) { bed = onWall("bed", w, d, { clear: 1.2 }) || onWall("bed", w, d, { prefer: 0 }); if (bed) break; }
      if (bed) {
        const w = bed.wall === "top" || bed.wall === "bottom" ? bed.w : bed.h;
        for (const s of [bed.s - 1.95, bed.s + w + 0.15]) { const r = slot(bed.wall, 1.8, 1.5, s); if (fits(r)) put("nightstand", r, OPPOSITE[bed.wall]); }
        const rug = slot(bed.wall, w + 3.6, 5.6, bed.s - 1.8); const k = 2.6; if (bed.wall === "top") rug.y += k; else if (bed.wall === "bottom") rug.y -= k; else if (bed.wall === "left") rug.x += k; else rug.x -= k;
        if (rug.x > room.x + 0.4 && rug.y > room.y + 0.4 && rug.x + rug.w < room.x + room.w - 0.4 && rug.y + rug.h < room.y + room.h - 0.4) placed.unshift({ id: id(), type: "rug", ...rug, face: "bottom" });
      }
      onWall("dresser", 5, 1.6, { tall: true, clear: 1.5 }) || onWall("dresser", 3, 1.6, { tall: true });
      if (area > 180) { corner("armchair", 2.9); corner("plant", 1.6); }
    },
    bathroom() {
      const washroom = /restroom/i.test(room.label || ""); // at work: no bath or shower
      if (area >= 38 && !washroom) onWall("tub", 5, 2.7, { prefer: 0 }) || onWall("shower", 3.2, 3, { prefer: 0 });
      onWall("vanity", primary && area > 70 ? 5.2 : 4, 1.9, { tall: true, clear: 1 }) || onWall("vanity", 3, 1.8, { clear: 0.8 }) || onWall("vanity", 2.2, 1.6);
      onWall("toilet", 1.7, 2.4, { prefer: 0.15, clear: 1 }) || onWall("toilet", 1.7, 2.4, { prefer: 0 });
      if (area >= 100 && !washroom) onWall("shower", 4, 3, { prefer: 0, tall: true });
    },
    closet() { [...SIDES].sort((a, b) => length(b) - length(a)).slice(0, short >= 5.5 ? 2 : 1).forEach((wall) => { for (let w = Math.min(9, length(wall) - WALL * 2); w >= 2; w -= 0.5) if (onWall("wardrobe", w, 1.9, { sides: [wall], prefer: 0 })) break; }); },
    laundry() { const a = onWall("washer", 2.3, 2.4, { prefer: 0 }); if (a) onWall("dryer", 2.3, 2.4, { prefer: 0, sides: [a.wall] }) || onWall("dryer", 2.3, 2.4, { prefer: 0 }); onWall("counter", 4, 2.1, { tall: true }); },
    office() {
      if (area > 400) {
        // An open office: desks along the walls, a meeting table in the middle and seats by the door.
        const long = room.w >= room.h, sides = long ? ["bottom", "top"] : ["left", "right"], n = Math.min(10, Math.floor(area / 110));
        const table = { x: room.x + room.w / 2 - (long ? 3.5 : 3.2), y: room.y + room.h / 2 - (long ? 3.2 : 3.5), w: long ? 7 : 6.4, h: long ? 6.4 : 7 };
        if (short > 16 && fits(table)) put("table", table, long ? "bottom" : "right");
        for (let i = 0; i < n; i++) onWall("desk", 5, 4.4, { sides, prefer: 0.12 + ((i >> 1) / Math.max(1, (n >> 1) - 1)) * 0.38, clear: 1.5 });
        for (let i = 0; i < 3; i++) onWall("bookcase", 3, 1.1, { tall: true, prefer: 0.15 });
        corner("armchair", 2.9); corner("plant", 1.6); corner("plant", 1.6);
        return;
      }
      onWall("desk", 5, 4.4) || onWall("desk", 4, 4); onWall("bookcase", 3, 1.1, { tall: true, prefer: 0.2 }); if (area > 150) { onWall("bookcase", 3, 1.1, { tall: true, prefer: 0.2 }); corner("armchair", 2.9); } corner("plant", 1.6);
    },
    entry() { onWall("bench", 3.6, 1.3, { tall: true, prefer: 0.1 }) || corner("plant", 1.6); },
    garage() {
      const n = Math.floor((room.w - 1) / 8.5); 
      for (let i = 0; i < Math.min(n, 2); i++) { const r = { x: room.x + (room.w / n) * (i + 0.5) - 3.05, y: room.y + Math.max(1.6, (room.h - 15) / 2 - 1), w: 6.1, h: 15 }; if (r.y + r.h <= room.y + room.h - WALL) put("car", r, "top"); }
      if (n < 1 || room.h > 21) onWall("workbench", Math.min(8, room.w - 2), 2.2, { sides: ["bottom"] });
    },
    shop() {
      // A vehicle inside the first overhead door, racks on the back wall, and benches out on the floor.
      const bay = openings.filter((o) => o.isGarageDoor && o.side === "top" && o.x > room.x && o.x < room.x + room.w && Math.abs(o.y - room.y) < 1).sort((a, b) => b.x - a.x)[0];
      if (bay && room.h > 34) put("car", { x: bay.x - 3.05, y: room.y + 5, w: 6.1, h: 15 }, "top");
      for (let i = 0; i < Math.min(8, Math.max(3, Math.floor(area / 450))); i++) onWall("rack", 8, 3, { sides: ["bottom", "left", "right"], prefer: 0.1 });
      onWall("workbench", 8, 2.6); onWall("workbench", 8, 2.6);
      for (let i = 0; i < Math.min(3, Math.floor(room.w / 24)); i++) { const r = { x: room.x + room.w * (0.28 + i * 0.2) - 4, y: room.y + room.h * 0.6, w: 8, h: 2.6 }; if (fits(r)) put("workbench", r, "top"); }
    },
  };
  (make[room.kind] || make[room.type])?.();
  return placed.map(({ wall, s, ...it }) => it);
}

/** Furniture for every room in a story. */
export function furnish(story) {
  const openings = [...(story.doors || []), ...(story.windows || []).map((w) => ({ ...w, type: "window" }))];
  return story.rooms.flatMap((r) => layout(r, openings, /primary|master/i.test(r.label || "")));
}
export const furnishRoom = (room, story) => layout(room, [...story.doors, ...story.windows.map((w) => ({ ...w, type: "window" }))], /primary|master/i.test(room.label || ""));
