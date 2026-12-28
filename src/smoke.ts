// Smoke from the hearths as a closed function of time. Puff i leaves its chimney at a known moment, so any instant can
// be drawn directly. The curve and the shader follow steampunk-kit's steam.ts; smoke is cooler, so it climbs less, leans
// further with the wind and thins out more slowly.
import * as THREE from "three";
import type { V3 } from "./mesh.ts";

export type Plume = { at: V3; /** 0 for a cold hearth, 1 for a full fire. */ fire: number; seed: number };
/** How fast air stops a puff, how fast the warm puff then climbs, and how long it is seen. */
export const DRAG = 1.3, RISE = 0.5, LIFE = 9, PERIOD = 0.62, MOUTH = 0.8;
/** The middle of a puff at an age, in metres from the mouth. The shader draws the same curve. */
export function drift(age: number, wind: readonly number[]): V3 {
  const slow = (1 - Math.exp(-DRAG * age)) / DRAG, carried = age - slow;
  return [wind[0] * carried, MOUTH * slow + RISE * carried, wind[2] * carried];
}
const f = (n: number) => n.toFixed(3);
const vertex = /* glsl */ `
  uniform float time; uniform vec3 wind;
  attribute vec3 at; attribute vec3 beat; attribute float fire;
  varying vec2 spot; varying float fade, seed;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    float cycle = beat.y, since = time + 4096. * cycle - beat.x, turn = floor(since / cycle), age = since - turn * cycle;
    float n = beat.z * 17. + mod(turn, 512.) * 3.1, share = age / ${f(LIFE)};
    seed = hash(n);
    float slow = (1. - exp(-${f(DRAG)} * age)) / ${f(DRAG)}, carried = age - slow;
    vec3 jitter = vec3(hash(n + 1.), hash(n + 2.), hash(n + 3.)) - .5;
    vec3 p = at + vec3(0., ${f(MOUTH)} * slow + ${f(RISE)} * carried, 0.) + wind * carried;
    p += jitter * (.12 + 1.5 * share) + vec3(sin(age * .9 + beat.z), .4 * sin(age * .7 + beat.z * 2.), cos(age * .8 + beat.z)) * share * .7;
    float radius = (.15 + 1.55 * pow(share, .75)) * (.75 + .5 * hash(n + 4.));
    fade = fire * smoothstep(0., .03, share) * pow(max(1. - share, 0.), 1.5) * (.5 + .5 * exp(-share * 5.));
    if (share >= 1. || fire < .02) { radius = 0.; fade = 0.; }
    float a = seed * 6.283 + age * (seed - .5) * .5;
    spot = position.xy * 2.;
    vec4 view = modelViewMatrix * vec4(p, 1.);
    view.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * 2. * radius;
    gl_Position = projectionMatrix * view;
  }`;
const fragment = /* glsl */ `
  uniform vec3 color; uniform float light; varying vec2 spot; varying float fade, seed;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
  void main() {
    vec2 q = spot * 1.7 + seed * 91.;
    float cloud = noise(q) * .6 + noise(q * 2.3) * .28 + noise(q * 5.1) * .12, body = smoothstep(1., .1, length(spot) + (cloud - .5) * .9), alpha = body * fade * (.4 + .6 * cloud) * .62;
    if (alpha < .003) discard;
    gl_FragColor = vec4(color * light * (.7 + .5 * cloud), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function smoke(plumes: Plume[]) {
  const together = Math.ceil(LIFE / PERIOD), rows = plumes.flatMap((p, k) => Array.from({ length: together }, (_, i) => ({ p, k, beat: [i * PERIOD + p.seed * 0.37, together * PERIOD, k * 131 + i] }))), geometry = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  geometry.instanceCount = rows.length;
  const fire = new THREE.InstancedBufferAttribute(new Float32Array(rows.map((r) => r.p.fire)), 1);
  geometry.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap((r) => r.p.at)), 3));
  geometry.setAttribute("beat", new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap((r) => r.beat)), 3));
  geometry.setAttribute("fire", fire);
  const uniforms = { time: { value: 0 }, wind: { value: new THREE.Vector3() }, color: { value: new THREE.Color("#c9c4bc") }, light: { value: 1 } };
  const object = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false }));
  object.name = "smoke"; object.frustumCulled = false; object.renderOrder = 10;
  // A game draws smoke with its own particles. Where the chimneys end travels as data beside each house.
  object.userData.guide = true;
  return {
    object,
    sample(time: number) { uniforms.time.value = time; },
    /** The wind in metres per second, the brightness of the air, and how each hearth burns. */
    set(wind: readonly number[], light: number, burn: (k: number) => number) { uniforms.wind.value.set(wind[0], wind[1], wind[2]); uniforms.light.value = light; rows.forEach((r, i) => { fire.array[i] = burn(r.k); }); fire.needsUpdate = true; },
  };
}
