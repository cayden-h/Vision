/** Real light indoors: bright near windows, dim in corners, with color picked up from floors and walls. */
import * as THREE from "three";

const blank = () => { const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1); t.type = THREE.HalfFloatType; t.needsUpdate = true; return t; };
const flat = () => { const t = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; };
/** One set for the page. Each scene writes its own values just before it draws. */
export const uniforms = { roomColour: { value: blank() }, roomLean: { value: blank() }, roomPlan: { value: flat() }, roomMin: { value: new THREE.Vector3() }, roomSize: { value: new THREE.Vector3(1, 1, 1) }, roomPlanBox: { value: new THREE.Vector4(0, 0, 1, 1) }, roomTop: { value: 0 }, roomMix: { value: 0 } };

/** Makes a material use the traced light wherever it is inside the house. */
export function litIndoors(material) {
  if (!material.isMeshStandardMaterial || material.userData.lit) return material;
  material.userData.lit = true;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoom;").replace("#include <project_vertex>", `#include <project_vertex>
      vec4 inRoom = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        inRoom = instanceMatrix * inRoom;
      #endif
      vRoom = (modelMatrix * inRoom).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      precision highp sampler3D;
      varying vec3 vRoom; uniform sampler3D roomColour, roomLean; uniform sampler2D roomPlan; uniform vec3 roomMin, roomSize; uniform vec4 roomPlanBox; uniform float roomTop, roomMix;`)
      .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
      #if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
      if (roomMix > 0. && vRoom.y > -.2 && vRoom.y < roomTop) {
        vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix), wf = inverseTransformDirection(normalize(nonPerturbedNormal), viewMatrix);
        vec3 q = vRoom + wf * 1.05;
        float indoors = texture2D(roomPlan, (vRoom.xz + wf.xz * .4 - roomPlanBox.xy) / roomPlanBox.zw).r * roomMix;
        if (indoors > 0.) {
          vec3 uvw = (q - roomMin) / roomSize, a = texture(roomColour, uvw).rgb, b = texture(roomLean, uvw).rgb;
          float l = max(dot(a, vec3(.3,.59,.11)), 1e-4), lean = clamp(dot(b, wn) / l * 2., -.7, 1.6);
          vec3 light = PI * a * (1. + lean);
          iblIrradiance = mix(iblIrradiance, light, indoors);
          #if defined( RE_IndirectSpecular ) && ! defined( OWN_ROOM )
            radiance *= mix(vec3(1.), min(vec3(1.), a * 1.15 + .02), indoors);
          #endif
        }
      }
      #endif`);
  };
  return material;
}

let worker = null, serial = 0; const waiting = new Map();
const ask = (message, transfer) => {
  if (!worker) { worker = new Worker(new URL("./light.worker.js", import.meta.url), { type: "module" }); worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data); waiting.delete(data.id); }; }
  return new Promise((done) => { const id = ++serial; waiting.set(id, done); worker.postMessage({ ...message, id }, transfer); });
};

/** Round ceiling lights, spaced evenly in each room. */
export function ceilingLights(house) {
  return house.levels.flatMap((l, level) => l.rooms.flatMap((r, i) => {
    if (r.type === "stair") return [];
    const every = r.kind === "shop" ? 16 : 8.5, nx = Math.max(1, Math.round(r.w / every)), ny = Math.max(1, Math.round(r.h / every));
    return Array.from({ length: nx * ny }, (_, k) => { const [x, z] = house.toScene(r.x + (r.w / nx) * ((k % nx) + 0.5), r.y + (r.h / ny) * (Math.floor(k / nx) + 0.5)); return { x, y: l.base + l.height - 0.03, z, level, index: i, shop: r.kind === "shop" }; });
  }));
}

const SOLID = ["floors", "ceilings", "topCeiling", "inner", "outer", "trimIn", "furniture"], CLEAR = new Set(["glass", "waterGlass", "lamp"]);

/** Rooms are far darker than outdoors. Photographers blend two exposures so both look right, and this does the same. */
const INDOOR_GAIN = 4.6;

/** Traces the light for a house and returns textures to pass to `setLight`. */
export async function traceLight(house, materials, sunDir) {
  const names = [], albedo = [], lists = house.perLevel.flatMap((l) => SOLID.flatMap((k) => l[k])).concat(house.roof, house.lowerRoof, house.porch).filter((m) => !CLEAR.has(m.material));
  const size = lists.reduce((n, m) => n + m.geometry.attributes.position.array.length, 0), positions = new Float32Array(size), triMaterial = new Uint8Array(size / 9);
  let o = 0;
  lists.forEach(({ material, geometry }) => {
    let k = names.indexOf(material); if (k < 0) { k = names.push(material) - 1; const c = (materials[material] || materials.white).color; const grey = (c.r + c.g + c.b) / 3; albedo.push(...[c.r, c.g, c.b].map((q) => q * 0.6 + grey * 0.4).map((v) => Math.min(0.74, v * (materials[material]?.map ? 0.75 : 0.95)))); }
    const a = geometry.attributes.position.array; positions.set(a, o); triMaterial.fill(k, o / 9, (o + a.length) / 9); o += a.length;
  });
  const rooms = house.levels.flatMap((l) => l.rooms.map((r) => { const [x0, z1] = house.toScene(r.x, r.y), [x1, z0] = house.toScene(r.x + r.w, r.y + r.h); return { x0, x1, z0, z1, y0: l.base, y1: l.base + l.height }; }));
  let n = 0; const first = house.levels.map((l) => { const at = n; n += l.rooms.length; return at; });
  const lamps = ceilingLights(house).map((l) => ({ x: l.x, y: l.y - 0.1, z: l.z, room: first[l.level] + l.index, power: l.shop ? 80 : 9 }));
  const { w, d } = house.box, span = [w + 1, house.height, d + 1], cell = Math.max(1.4, Math.cbrt((span[0] * span[1] * span[2]) / 9000)), dims = span.map((s) => Math.ceil(s / cell) + 1), step = span.map((s, i) => s / (dims[i] - 1)), min = [-w / 2 - 0.5, 0, -d / 2 - 0.5];
  const { colour, lean, brightness } = await ask({ positions, triMaterial, albedo, rooms, lamps, grid: { nx: dims[0], ny: dims[1], nz: dims[2], min, step }, sun: { dir: sunDir.toArray(), power: [3.3, 2.95, 2.4] }, sky: [1.5, 1.56, 1.66], ground: [0.33, 0.34, 0.29] }, [positions.buffer]);
  // White balance: take out most of the color the floors and lamps give the light, as a camera would.
  const sum = [0, 0, 0]; for (let i = 0; i < colour.length; i++) if (i % 4 < 3) sum[i % 4] += colour[i];
  const grey = (sum[0] + sum[1] + sum[2]) / 3, balance = sum.map((v) => (grey / (v || 1)) ** 0.8); for (let i = 0; i < colour.length; i++) if (i % 4 < 3) colour[i] *= balance[i % 4];
  const volume = (data) => { const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i] * INDOOR_GAIN); const t = new THREE.Data3DTexture(half, ...dims); t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  // Fine map of what is under the roof, so outside walls keep the open sky.
  const pw = Math.ceil((w + 4) * 5), ph = Math.ceil((d + 4) * 5), plan = new Uint8Array(pw * ph);
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) { const x = -w / 2 - 2 + (i + 0.5) / 5, z = -d / 2 - 2 + (j + 0.5) / 5; if (rooms.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) plan[j * pw + i] = 255; }
  const roomPlan = new THREE.DataTexture(plan, pw, ph, THREE.RedFormat); roomPlan.unpackAlignment = 1; roomPlan.minFilter = roomPlan.magFilter = THREE.NearestFilter; roomPlan.needsUpdate = true;
  const half = step.map((s) => s / 2), result = { roomColour: volume(colour), roomLean: volume(lean), roomPlan, roomMin: new THREE.Vector3(...min.map((m, i) => m - half[i])), roomSize: new THREE.Vector3(...span.map((s, i) => s + step[i])), roomPlanBox: new THREE.Vector4(-w / 2 - 2, -d / 2 - 2, pw / 5, ph / 5), roomTop: house.height + 0.02 };
  result.brightness = house.levels.map((l, i) => brightness.slice(first[i], first[i] + l.rooms.length).map((v) => v * INDOOR_GAIN));
  result.dispose = () => [result.roomColour, result.roomLean, roomPlan].forEach((t) => t.dispose());
  return result;
}

export function setLight(light, mix) {
  uniforms.roomMix.value = light ? mix : 0;
  if (light) Object.keys(uniforms).forEach((k) => { if (k in light) uniforms[k].value = light[k]; });
}
