import { useEffect, useMemo } from "react";
import { Uniform } from "three";
import { useFrame } from "@react-three/fiber";
import { Effect } from "postprocessing";

class ExposureEffect extends Effect {
  constructor() {
    super("Exposure", `uniform float amount; uniform float depthOfTone;
      void mainImage(const in vec4 c, const in vec2 uv, out vec4 o) {
        vec3 v = max(c.rgb * amount, 0.); float l = dot(v, vec3(.2126, .7152, .0722));
        // Deeper shadows around a mid grey, and a little darker toward the corners, as through a lens.
        v *= mix(1., pow(max(l, 1e-4) / .5, .16), depthOfTone * step(l, 4.));
        vec2 q = uv - .5; v *= 1. - dot(q, q) * .28 * depthOfTone;
        o = vec4(v, c.a);
      }`, { uniforms: new Map([["amount", new Uniform(1)], ["depthOfTone", new Uniform(1)]]) });
  }
}

/** Camera exposure. `walker` is empty outside, and indoors the picture brightens as eyes would adjust. */
export default function Exposure({ walker, walking, light, house }) {
  const effect = useMemo(() => new ExposureEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  useFrame((_, dt) => {
    const u = effect.uniforms.get("amount"), m = walking ? walker.current : null;
    let to = 1.2;
    if (m?.indoors) {
      // Like a camera meter: dim rooms are lifted and bright ones held back, but a dim room still looks dimmer.
      const i = house.levels[m.level]?.rooms.findIndex((r) => m.x > r.x && m.x < r.x + r.w && m.y > r.y && m.y < r.y + r.h), lit = light.current > 0.5 && light.rooms?.[m.level]?.[i];
      to = lit ? Math.min(2.6, Math.max(0.95, 0.88 * lit ** -0.7)) : u.value;
    }
    const tone = effect.uniforms.get("depthOfTone"); tone.value = m?.indoors ? 0.8 : 0.3;
    u.value = walking ? u.value + (to - u.value) * (1 - Math.exp(-2.4 * Math.min(dt, 0.05))) : to;
  });
  return <primitive object={effect} />;
}
