import { useMemo } from "react";
import * as THREE from "three";

export const SUN = new THREE.Vector3(0.62, 0.72, 0.5).normalize();
export const HAZE = "#dbe5ea";

/** A soft daytime sky with high clouds, drawn in a shader so it needs no image. */
export default function Sky({ strength = 1, light = false, sun = SUN }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
    uniforms: { sun: { value: SUN }, strength: { value: strength }, light: { value: light ? 1 : 0 } },
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `
      varying vec3 d; uniform vec3 sun; uniform float strength; uniform float light;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(vec3(.72,.80,.85), vec3(.20,.42,.74), pow(y, .55));
        vec2 p = v.xz / (y + .16) * 1.25;
        float cl = smoothstep(.5, .85, fbm(p*vec2(1.,1.7) + 3.)) * smoothstep(.02,.3,y);
        c = mix(c, vec3(1.0,1.0,.99), cl*.75);
        float s = max(dot(v, sun), 0.);
        c += vec3(1.,.86,.62) * (pow(s, 24.)*.18 + pow(s, 900.)*6.);
        c = mix(vec3(.40,.43,.34), c, smoothstep(-.06, .0, v.y));
        // Used as a light source, the sky is less blue and the ground bounces warm light, as it does in a real room.
        if (light > .5) { float g = dot(c, vec3(.3,.59,.11)); c = mix(vec3(g), c, .22) * vec3(1.,1.,.985); c = mix(vec3(.685,.68,.66), c, smoothstep(-.1,.05,v.y)); }
        gl_FragColor = vec4(c*strength, 1.);
        #include <colorspace_fragment>
      }`,
  }), [strength, light]);
  material.uniforms.sun.value = sun;
  return <mesh material={material} scale={900} frustumCulled={false}><sphereGeometry args={[1, 48, 32]} /></mesh>;
}
