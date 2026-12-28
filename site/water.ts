// Water that mirrors what stands beside it, broken by small waves that are a closed function of time.
// Copied from steampunk-kit (src/water.ts, MIT) and laid along the bends of a river.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

const shader = {
  name: "canal",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, deep: { value: new THREE.Color("#0b1a1a") } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix; varying vec4 mirror; varying vec3 at;
    void main() { mirror = textureMatrix * vec4(position, 1.); at = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color, deep; uniform sampler2D tDiffuse; uniform float time; varying vec4 mirror; varying vec3 at;
    vec2 wave(vec2 p, vec2 way, float size, float pace) { float a = dot(p, way) * size + time * pace; return way * cos(a) * size; }
    void main() {
      vec2 p = at.xz;
      // Each wave bends the next a little, so that no line stays straight.
      p += .35 * vec2(sin(p.y * .7 + time * .3), sin(p.x * .5 - time * .23));
      // Small waves are finer than a pixel further away. They fade out there, before they turn into dots.
      float far = length(cameraPosition - at), fine = 1. / (1. + far * far * .012), finer = 1. / (1. + far * far * .05);
      vec2 slope = .0085 * wave(p, vec2(.8, .6), 1.3, .9) + .0062 * wave(p, vec2(-.5, .87), 2.3, 1.2) + .0036 * fine * wave(p + .2 * sin(p.yx * 1.3), vec2(.97, -.24), 5.1, 1.9) + .0022 * fine * wave(p + .16 * sin(p.yx * 2.1), vec2(-.35, -.94), 9.3, 2.7) + .0009 * finer * wave(p + .1 * sin(p.yx * 3.7), vec2(.6, -.8), 21., 4.1);
      vec3 normal = normalize(vec3(-slope.x, 1., -slope.y)), eye = normalize(cameraPosition - at);
      vec2 uv = mirror.xy / mirror.w + slope * vec2(.6, 1.5);
      vec3 seen = texture2D(tDiffuse, uv).rgb * .5 + .25 * texture2D(tDiffuse, uv + slope * 1.6 + .0015).rgb + .25 * texture2D(tDiffuse, uv - slope * 1.6 - .0015).rgb;
      float edge = pow(1. - max(dot(normal, eye), 0.), 4.);
      gl_FragColor = vec4(mix(deep, seen * color, clamp(.55 + .45 * edge, 0., 1.)), 1.);
    }`,
};
/** A ribbon of water along a line, `half` to each side. */
export function water(line: [number, number][], half: number, level: number, { resolution = 1024 } = {}) {
  const position: number[] = [], index: number[] = [];
  line.forEach(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (const s of [-1, 1]) position.push(x + nx * half * s, -(z + nz * half * s), 0); if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const object = new Reflector(geometry, { textureWidth: resolution, textureHeight: resolution, clipBias: 0.002, shader, color: 0xe4eeea });
  object.rotation.x = -Math.PI / 2; object.position.y = level;
  (object.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
  object.name = "water"; object.userData.guide = true;
  const { uniforms } = object.material as THREE.ShaderMaterial;
  return { object, sample(time: number) { uniforms.time.value = time; } };
}
