import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

const SHINY = ["mirror", "steel", "chrome", "screen", "counter", "ceramic", "floor", "tile", "subway", "brass", "white", "carPaint"];

/** Mirrors, metal and floors reflect the room you are in. The room is captured once, each time you enter it. */
export default function Reflections({ house, materials, walker, light }) {
  const { gl, scene } = useThree(), seen = useRef("");
  const kit = useMemo(() => { const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); return { target, camera: new THREE.CubeCamera(0.2, 900, target) }; }, []);
  const shiny = useMemo(() => SHINY.map((k) => materials[k]).filter(Boolean), [materials]);
  const set = (texture) => shiny.forEach((m) => { if (!!m.envMap === !!texture) return; m.envMap = texture; m.defines = { ...m.defines }; if (texture) m.defines.OWN_ROOM = ""; else delete m.defines.OWN_ROOM; m.needsUpdate = true; });
  useEffect(() => { seen.current = ""; return () => { set(null); }; }, [house, shiny]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => kit.target.dispose(), [kit]);
  useFrame(() => {
    const m = walker.current; if (!m || m.enter < 0.9) return;
    const l = house.levels[m.level], i = l.rooms.findIndex((r) => m.x > r.x && m.x < r.x + r.w && m.y > r.y && m.y < r.y + r.h), lit = light.current >= 1, key = `${m.level}.${i}.${lit}`;
    if (key === seen.current) return;
    seen.current = key;
    if (i < 0) { set(null); return; }
    const r = l.rooms[i], [x, z] = house.toScene(r.x + r.w / 2, r.y + r.h / 2);
    set(null); kit.camera.position.set(x, l.base + 5, z); scene.add(kit.camera); const clears = gl.autoClear; gl.autoClear = true; // the effects turn this off, which would leave the last room in the mirror
    kit.camera.update(gl, scene); gl.autoClear = clears; scene.remove(kit.camera);
    kit.target.texture.needsPMREMUpdate = true; set(kit.target.texture);
  });
  return null;
}
