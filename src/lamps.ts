// Light behind the windows. Every pane carries the hour at which its room is lit and the hour at which it goes dark.
import * as THREE from "three";

export type Clock = { value: number };
/** Share of the light that is on: a lamp takes a moment to grow and to die. */
export const burning = (hour: number, on: number, off: number) => { if (on >= off) return 0; const h = hour < 5 ? hour + 24 : hour, s = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (h - a) / (b - a))); return t * t * (3 - 2 * t); }; return s(on - 0.06, on + 0.06) * (1 - s(off - 0.06, off + 0.06)); };
/** Let a glass material follow a clock. It reads the hours from the `_lit` attribute of the mesh. */
export function follow(glass: THREE.MeshStandardMaterial, hour: Clock, strength = 2.4) {
  glass.emissiveIntensity = strength;
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.hour = hour;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 _lit; varying vec2 vLit; varying vec2 vPane;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLit = _lit; vPane = uv;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float hour; varying vec2 vLit; varying vec2 vPane;").replace("#include <emissivemap_fragment>", `
      float h = hour < 5.0 ? hour + 24.0 : hour;
      float on = vLit.x < vLit.y ? smoothstep(vLit.x - 0.06, vLit.x + 0.06, h) * (1.0 - smoothstep(vLit.y - 0.06, vLit.y + 0.06, h)) : 0.0;
      // The lamp stands on a table, so the light is low and warm, and the curtains at the sides glow less.
      vec2 lamp = vPane - vec2(0.5 + 0.22 * sin(vLit.x * 91.0), 0.36);
      float pool = exp(-dot(lamp, lamp) * 3.2), side = smoothstep(0.0, 0.16, min(vPane.x, 1.0 - vPane.x));
      totalEmissiveRadiance *= on * (0.16 + 0.95 * pool) * mix(0.55, 1.0, side);`);
  };
  glass.customProgramCacheKey = () => "village-glass";
  return glass;
}
