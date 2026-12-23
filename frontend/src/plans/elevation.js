/**
 * Straight-on views of the four sides, drawn from the same 3D model the client sees, so they can not disagree with it.
 * Each picture comes with its place in feet, so sizes can be drawn on top.
 */
import * as THREE from "three";
import { buildHouse, disposeHouse } from "../house/buildHouse";
import { finishesFor } from "../house/finishes";

const PX = 26; // pixels for each foot
const SIDES = { front: [0, 1], right: [1, 0], back: [0, -1], left: [-1, 0] };

/** Lines that repeat every few feet. Texture coordinates in the model are already in feet. */
function pattern(color, [w, h], lines) {
  const c = document.createElement("canvas"), k = 64; c.width = Math.max(8, w * k); c.height = Math.max(8, h * k);
  const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = "rgb(0 0 0 / 0.3)"; g.lineWidth = 3;
  lines.forEach(([x0, y0, x1, y1]) => { g.beginPath(); g.moveTo(x0 * k, y0 * k); g.lineTo(x1 * k, y1 * k); g.stroke(); });
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / w, 1 / h); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
}
const plain = (color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

function materialsFor(f) {
  const wall = f.cladding === "brick" ? "#b27560" : f.wall;
  return {
    cladding: f.cladding === "siding" ? pattern(wall, [1, 0.6], [[0, 0.02, 1, 0.02]]) : f.cladding === "batten" ? pattern(wall, [1.33, 1], [[0.02, 0, 0.02, 1], [0.18, 0, 0.18, 1]]) : f.cladding === "brick" ? pattern(wall, [0.7, 0.5], [[0, 0.02, 0.7, 0.02], [0, 0.25, 0.7, 0.25], [0.02, 0, 0.02, 0.25], [0.35, 0.25, 0.35, 0.5]]) : plain(wall),
    roofing: f.roofing === "metal" ? pattern(f.roof, [1.5, 1], [[0.02, 0, 0.02, 1]]) : pattern(f.roof, [1, f.roofing === "clay" ? 1 : 0.5], [[0, 0.02, 1, 0.02]]),
    trim: plain(f.trim), frame: plain(f.frame), glass: plain("#a9c0cb"), foundation: plain("#b7b3aa"), concrete: plain("#c9c5bc"), door: plain(f.door), garage: plain(f.trim === "#ffffff" ? "#f3f1ec" : f.trim), other: plain("#6b6b69"),
  };
}

export function drawElevations(stories) {
  const look = finishesFor(stories[0]), house = buildHouse({ stories }, look), mats = materialsFor(look), scene = new THREE.Scene(), made = [], ink = new THREE.LineBasicMaterial({ color: "#2b2a27" });
  const outline = (geometry) => { const e = new THREE.EdgesGeometry(geometry, 25); made.push(e); return new THREE.LineSegments(e, ink); };
  const add = (list, lines) => list.forEach(({ material, geometry }) => { scene.add(new THREE.Mesh(geometry, mats[material] || mats.other)); if (lines && material !== "cladding") scene.add(outline(geometry)); });
  house.perLevel.forEach((l) => { add(l.foundation, false); add(l.outer, false); add(l.trimOut, true); });
  add(house.roof, true); add(house.lowerRoof, true); add(house.roofTrim, true); add(house.lowerTrim, true); add(house.porch, true);
  // Doors move in the 3D home, so they are not part of the model and are added closed.
  house.exits.forEach((e) => {
    const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); g.rotation.y = e.turn;
    const box = (m, w, h, x, y, z) => { const q = new THREE.BoxGeometry(w, h, 0.12).translate(x, y, z); made.push(q); g.add(new THREE.Mesh(q, mats[m]), outline(q)); };
    if (e.kind === "garage") { const rows = Math.max(4, Math.round(e.h / 1.9)); for (let i = 0; i < rows; i++) box("garage", e.w, e.h / rows, 0, (e.h / rows) * (i + 0.5), 0); }
    else if (e.kind === "glass") for (const s of [-1, 1]) { box("frame", e.w / 2, e.h, (s * e.w) / 4, e.h / 2, 0); box("glass", e.w / 2 - 0.5, e.h - 0.6, (s * e.w) / 4, e.h / 2, 0.06); }
    else { box("door", e.w, e.h, 0, e.h / 2, 0); for (const s of [-1, 1]) for (const [y, h] of [[0.27, 0.34], [0.7, 0.38]]) box(e.front && y > 0.5 ? "glass" : "door", e.w * 0.32, e.h * h, s * e.w * 0.22, e.h * y, 0.05); }
    scene.add(g);
  });
  scene.add(new THREE.HemisphereLight("#ffffff", "#d8d4cb", 2.2)); const sun = new THREE.DirectionalLight("#ffffff", 1.5); scene.add(sun, sun.target);
  const all = new THREE.Box3().setFromObject(scene), ground = house.ground, top = all.max.y, gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  const views = Object.fromEntries(Object.entries(SIDES).map(([side, [dx, dz]]) => {
    // Seen from outside, the right hand points along (dz, -dx).
    const spans = [all.min, all.max].map((p) => p.x * dz - p.z * dx).sort((a, b) => a - b), x0 = spans[0] - 0.5, x1 = spans[1] + 0.5, y0 = ground, y1 = top + 0.5, k = Math.min(PX, 3600 / (x1 - x0));
    const cam = new THREE.OrthographicCamera(x0, x1, y1, y0, 1, 1200); cam.position.set(dx * 500, 0, dz * 500); cam.lookAt(0, 0, 0); sun.position.set(dx * 60 - dz * 40, 80, dz * 60 + dx * 40);
    gl.setSize(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k), false); gl.render(scene, cam);
    const half = (dx ? house.box.d : house.box.w) / 2;
    return [side, { src: gl.domElement.toDataURL("image/png"), x0, x1, y0, y1, half }];
  }));
  const last = house.levels.at(-1), levels = [...house.levels.map((l, i) => ({ y: l.base, label: `Floor ${i + 1}` })), { y: last.base + last.height, label: "Top of wall" }];
  made.forEach((g) => g.dispose()); Object.values(mats).forEach((m) => { m.map?.dispose(); m.dispose(); }); ink.dispose(); disposeHouse(house); gl.dispose(); gl.forceContextLoss();
  return { views, levels, ground, top };
}
