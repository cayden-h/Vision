/**
 * Photo surfaces and furniture models, kept in public/house so the app works offline.
 * If a file is missing, the drawn version is used instead, so the house always shows.
 */
import * as THREE from "three";
import { litIndoors } from "./light";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const FEET = 3.28084;
/** Photo surfaces: feet covered by one tile, and `rough`, a multiplier on the photo’s own roughness. */
const PHOTOS = {
  oak: { size: 7, rough: 0.95, normal: 0.5 }, herringbone: { size: 11.2, rough: 3.6, normal: 0.6 }, wood: { size: 3.2, rough: 0.8, normal: 0.35 }, travertine: { size: 7, rough: 0.7, normal: 0.5 },
  stucco: { size: 5.9, rough: 1.05, normal: 0.8 }, brick: { size: 4, rough: 1.5, normal: 1 }, shingle: { size: 17, rough: 1.05, normal: 1 }, clay: { size: 9.5, rough: 0.9, normal: 1 },
  concrete: { size: 8.2, rough: 1.05, normal: 0.5 }, fabric: { size: 1.3, rough: 1.1, normal: 0.8 }, linen: { size: 1.2, rough: 1.3, normal: 0.7 }, grass: { size: 9, rough: 1.4, normal: 0.8 }, bark: { size: 3.3, rough: 1.05, normal: 1 },
};
const MODELS = ["sofa_02", "modern_arm_chair_01", "modern_coffee_table_01", "side_table_01", "dining_chair_02", "modern_wooden_cabinet", "potted_plant_02", "potted_plant_04", "pachira_aquatica_01", "modern_ceiling_lamp_01", "hanging_picture_frame_02", "ceramic_vase_01", "wooden_bowl_01", "wicker_basket_01", "ceiling_fan"];

const photos = new Map(), models = new Map();
export const photo = (name) => photos.get(name);
/** { parts: [{ geometry, material }], size } in feet, standing on y = 0 and centred. */
export const model = (name) => models.get(name);

async function loadPhotos() {
  const loader = new THREE.TextureLoader();
  await Promise.allSettled(Object.entries(PHOTOS).map(async ([name, { size, rough, normal }]) => {
    const [map, normalMap, roughnessMap] = await Promise.all(["", "-n", "-r"].map((s) => loader.loadAsync(`/house/surfaces/${name}${s}.jpg`)));
    [map, normalMap, roughnessMap].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 12; });
    map.colorSpace = THREE.SRGBColorSpace;
    photos.set(name, { map, normalMap, roughnessMap, roughness: rough, normalScale: normal });
  }));
}

/** Three prints for the picture frames, drawn here so no artist’s work is used. */
function prints() {
  const looks = [["#e9e2d3", "#c4683f", "#2f4a50", "#d9b36c"], ["#ece8df", "#5f7a6a", "#b7a58a", "#27343a"], ["#e6ddd0", "#3f5a73", "#d08d5b", "#8f9f97"]];
  return looks.map(([paper, ...inks], n) => {
    const c = document.createElement("canvas"); c.width = 768; c.height = 512; const g = c.getContext("2d");
    g.fillStyle = paper; g.fillRect(0, 0, 768, 512);
    inks.forEach((ink, i) => { g.fillStyle = ink; g.globalAlpha = 0.88; g.beginPath(); if (n === 1) { g.moveTo(60, 452); g.bezierCurveTo(220, 260 - i * 60 + i * i * 70, 480, 420 - i * 40, 708, 250 + i * 70); g.lineTo(708, 452); } else if (n === 0) g.ellipse(230 + i * 155, 270 - (i % 2) * 40, 118 - i * 14, 128 + i * 12, i * 0.5, 0, 7); else g.roundRect(110 + i * 165, 90 + i * 55, 210, 300 - i * 40, 100); g.fill(); });
    g.globalAlpha = 1; g.strokeStyle = "#fbfaf6"; g.lineWidth = 60; g.strokeRect(0, 0, 768, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  });
}

async function loadModels() {
  const loader = new GLTFLoader();
  await Promise.allSettled(MODELS.map(async (name) => {
    const { scene } = await loader.loadAsync(`/house/models/${name}/${name}.gltf`);
    // One plant of the four in the file.
    if (name === "pachira_aquatica_01") scene.children.filter((o) => !o.name.endsWith("_d")).forEach((o) => scene.remove(o));
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).multiplyScalar(FEET);
    const toFeet = new THREE.Matrix4().makeScale(FEET, FEET, FEET).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z)), parts = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const material = o.material;
      if (/leaves|plant/.test(material.name) || name === "potted_plant_04") { material.side = THREE.DoubleSide; material.transparent = false; material.alphaTest = 0.45; }
      if (/globe|lamp_01_glass/.test(material.name)) { material.transparent = false; material.color.set("#fff8ea"); material.emissive.set("#ffe2b4"); material.emissiveIntensity = 0.55; }
      litIndoors(material);
      parts.push({ geometry: o.geometry.clone().applyMatrix4(toFeet.clone().multiply(o.matrixWorld)), material });
    });
    models.set(name, { parts, size });
  }));
  const frame = models.get("hanging_picture_frame_02");
  if (frame) {
    const art = prints();
    art.forEach((map, i) => models.set(`print${i}`, { size: frame.size, parts: frame.parts.filter((p) => !/glass/.test(p.material.name)).map((p) => {
      if (!/artwork/.test(p.material.name)) return p;
      const g = p.geometry.clone(), pos = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox, uv = new Float32Array(pos.count * 2);
      for (let k = 0; k < pos.count; k++) { uv[k * 2] = (pos.getX(k) - b.min.x) / (b.max.x - b.min.x); uv[k * 2 + 1] = (pos.getY(k) - b.min.y) / (b.max.y - b.min.y); }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      return { geometry: g, material: litIndoors(new THREE.MeshStandardMaterial({ map, roughness: 0.55 })) };
    }) }));
  }
}

let state = null;
/** Suspends until everything is loaded. A file that fails is skipped, never fatal. */
export function useAssets() {
  if (!state) { state = { done: false }; state.promise = Promise.all([loadPhotos(), loadModels()]).catch(() => {}).then(() => { state.done = true; }); }
  if (!state.done) throw state.promise;
}
