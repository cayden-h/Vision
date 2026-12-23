/** Looks a client can choose. Each style is a starting point, and every part can be changed. */
import * as THREE from "three";
import { photo } from "./assets";
import { litIndoors } from "./light";
import { surface } from "./textures";

export const CLADDING = {
  siding: { label: "Lap siding" }, batten: { label: "Board and batten" }, stucco: { label: "Stucco" }, brick: { label: "Brick" },
};
export const ROOFING = { shingle: "Shingles", clay: "Clay tile", metal: "Metal" };
export const FLOORING = { oak: "Wood planks", herringbone: "Herringbone wood", travertine: "Stone tile", tile: "Tile", carpet: "Carpet", concrete: "Concrete" };

export const WALL_COLORS = ["#f4f1ea", "#dcd5c6", "#b9bfae", "#8d9aa3", "#4b5660", "#a9886a"];
export const ROOF_COLORS = ["#5c5a57", "#3a3b3d", "#7a6a5a", "#a4553a", "#8b9196"];
export const FLOOR_COLORS = ["#d9b98c", "#b98c5c", "#8a6242", "#6b5a4b", "#c9c1b4"];
export const PAINT_COLORS = ["#f0ebe4", "#e8e2d5", "#d7dcd3", "#ccd5da", "#d9c9bb", "#8f9a94"];
export const CABINET_COLORS = ["#f2f0ea", "#8b9a8c", "#40505c", "#b58a5c", "#2f3133"];
export const DOOR_COLORS = ["#2f4a43", "#7c3b2c", "#2d3a4a", "#8a5a34", "#26282a"];

const base = { cladding: "siding", wall: "#f4f1ea", roofing: "shingle", roof: "#5c5a57", roofShape: "hip", pitch: 0.42, frame: "#ffffff", trim: "#ffffff", door: "#2f4a43", floor: "oak", floorColor: "#d9b98c", paint: "#f0ebe4", cabinet: "#f2f0ea" };
export const STYLES = {
  Ranch: { ...base },
  Modern: { ...base, cladding: "stucco", wall: "#f4f1ea", roofing: "metal", roof: "#3a3b3d", roofShape: "flat", frame: "#26282a", trim: "#26282a", door: "#8a5a34", cabinet: "#b58a5c", floorColor: "#c9c1b4" },
  Colonial: { ...base, cladding: "brick", wall: "#ffffff", roof: "#3a3b3d", roofShape: "gable", pitch: 0.62, door: "#7c3b2c", floorColor: "#8a6242" },
  Craftsman: { ...base, cladding: "batten", wall: "#b9bfae", roof: "#7a6a5a", roofShape: "gable", pitch: 0.5, door: "#8a5a34", floorColor: "#b98c5c", cabinet: "#8b9a8c" },
  Mediterranean: { ...base, cladding: "stucco", wall: "#dcd5c6", roofing: "clay", roof: "#a4553a", pitch: 0.32, frame: "#5b4636", door: "#5b3d29", floor: "tile", floorColor: "#c9c1b4" },
  Workshop: { ...base, cladding: "batten", wall: "#dcd5c6", roofing: "metal", roof: "#5c5a57", roofShape: "gable", pitch: 0.16, frame: "#3a3b3d", trim: "#3a3b3d", door: "#3a3b3d", floor: "concrete", floorColor: "#c9c1b4" },
};
export const STYLE_NAMES = ["Ranch", "Modern", "Colonial", "Craftsman", "Mediterranean"];

/** Brick keeps its own colour, so painted wall colours reset when moving to or from it. */
export const BRICK_TINTS = ["#ffffff", "#e3cdb9", "#b9a79b", "#8d8580"];
export const withCladding = (now, cladding) => ({ cladding, ...(cladding === "brick" ? { wall: BRICK_TINTS[0] } : now === "brick" ? { wall: WALL_COLORS[0] } : {}) });

export function finishesFor(plan) {
  const name = STYLES[plan?.style] ? plan.style : /modern$/i.test(plan?.style || "") ? "Modern" : "Ranch";
  return { ...STYLES[name], ...(plan?.finishes || {}) };
}

/** Surfaces that exist only as photos fall back to the closest drawn one. */
const DRAWN = { linen: "fabric", herringbone: "oak", travertine: "tile" };
export const textured = (name, color, extra = {}) => {
  const real = photo(name);
  if (real) return new THREE.MeshStandardMaterial({ ...extra, map: real.map, normalMap: real.normalMap, roughnessMap: real.roughnessMap, roughness: real.roughness, normalScale: new THREE.Vector2(real.normalScale, real.normalScale), color });
  const { map, normalMap } = surface(DRAWN[name] || name);
  return new THREE.MeshStandardMaterial({ map, normalMap, color, roughness: 0.85, ...extra });
};
const plain = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

/** Painted drywall with the faint texture a roller leaves. */
const painted = (color) => { const n = surface("stucco").normalMap.clone(); n.repeat.set(0.45, 0.45); n.needsUpdate = true; return plain(color, { roughness: 0.93, normalMap: n, normalScale: new THREE.Vector2(0.1, 0.1) }); };

const fixed = {};
/** Materials that never change with the client’s choices are shared by every house on the page. */
function shared() {
  if (fixed.white) return fixed;
  Object.assign(fixed, {
    white: plain("#f6f4ef", { roughness: 0.45 }), ceiling: painted("#faf9f6"), drywall: plain("#e6e3dc", { roughness: 0.95 }),
    concrete: textured("concrete", "#d5d1c8"), garageFloor: textured("concrete", "#b9b6af", { roughness: 0.6 }), foundation: textured("concrete", "#a8a49b"),
    tile: textured("tile", "#e9e5dc", { roughness: 0.35 }), subway: textured("subway", "#f6f5f1", { roughness: 0.18 }), carpet: textured("carpet", "#d8d0c2", { roughness: 1 }),
    grass: textured("grass", "#8b9c6c", { roughness: 1 }), mulch: textured("mulch", "#6b4a35", { roughness: 1 }), asphalt: textured("asphalt", "#5b5d60", { roughness: 0.95 }),
    counter: textured("stone", "#f3f1ec", { roughness: 0.18 }), walnut: textured("wood", "#7d5a3e", { roughness: 0.55 }), oakWood: textured("wood", "#c79e6d", { roughness: 0.55 }),
    sofa: textured("fabric", "#b9b2a4", { roughness: 1 }), cushion: textured("linen", "#7f8f86", { roughness: 1 }), linen: textured("linen", "#f3efe7", { roughness: 1 }),
    duvet: textured("linen", "#f4f0e8", { roughness: 1 }), throw: textured("linen", "#a8765a", { roughness: 1 }), rug: textured("carpet", "#c5bba8", { roughness: 1 }), rugDark: textured("carpet", "#8c949a", { roughness: 1 }),
    steel: plain("#c6c8ca", { metalness: 0.85, roughness: 0.32 }), chrome: plain("#e4e6e8", { metalness: 1, roughness: 0.12 }), black: plain("#1d1e20", { roughness: 0.4 }), brass: plain("#b8925a", { metalness: 0.85, roughness: 0.3 }),
    ceramic: plain("#fbfaf8", { roughness: 0.12 }), screen: plain("#0c0d10", { roughness: 0.08 }), mirror: plain("#eef2f4", { metalness: 1, roughness: 0.03 }), leaf: plain("#4f6b3c", { roughness: 0.8, side: THREE.DoubleSide }), pot: plain("#d9d3c7", { roughness: 0.7 }),
    books: plain("#8a6a55"), books2: plain("#5f7480"), art: plain("#c98f6b", { roughness: 0.9 }), art2: plain("#6f8791", { roughness: 0.9 }), tailLight: plain("#8c1d18", { roughness: 0.25 }), carPaint: new THREE.MeshPhysicalMaterial({ color: "#66757f", metalness: 0.35, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 }), rubber: plain("#222326", { roughness: 0.9 }),
    insulation: textured("carpet", "#e9a7b4", { roughness: 1 }), sheathing: textured("wood", "#d2ac74", { roughness: 0.9 }), underlay: plain("#4a4d50", { roughness: 0.95, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#cfe0e6", roughness: 0.03, metalness: 0, transparent: true, opacity: 0.06, envMapIntensity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    waterGlass: new THREE.MeshPhysicalMaterial({ color: "#e9f3f4", roughness: 0.05, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    downlight: new THREE.MeshStandardMaterial({ color: "#fffaf0", emissive: "#ffe6c2", emissiveIntensity: 1.6 }),
    lamp: new THREE.MeshStandardMaterial({ color: "#fff6e4", emissive: "#ffd9a0", emissiveIntensity: 0.35, roughness: 0.8 }),
  });
  Object.values(fixed).forEach(litIndoors);
  return fixed;
}

/** One material per name used by the geometry builders. */
export function makeMaterials(f) {
  const own = {
    cladding: textured(f.cladding, f.wall, { normalScale: new THREE.Vector2(0.9, 0.9) }),
    roofing: textured(f.roofing, f.roof, { roughness: f.roofing === "metal" ? 0.45 : 0.95, metalness: f.roofing === "metal" ? 0.4 : 0, side: THREE.DoubleSide }),
    trim: plain(f.trim, { roughness: 0.5 }), frame: plain(f.frame, { roughness: 0.4 }), frontDoor: textured("wood", f.door, { roughness: 0.45 }),
    paint: painted(f.paint), floor: textured(f.floor, f.floorColor, { roughness: f.floor === "carpet" ? 1 : f.floor === "tile" ? 0.35 : 0.48 }),
    cabinet: plain(f.cabinet, { roughness: 0.45 }), garageDoor: plain(f.trim === "#ffffff" ? "#f3f1ec" : f.trim, { roughness: 0.55 }),
  };
  Object.values(own).forEach(litIndoors);
  return { all: { ...shared(), ...own }, dispose: () => Object.values(own).forEach((m) => m.dispose()) };
}
