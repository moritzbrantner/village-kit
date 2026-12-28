// The land around a village: photographed grass, forest floor, dirt, rock and cobbles, mixed by weights at each point.
// Copied from castle-kit (site/terrain.ts, MIT). It is a guide: it belongs to the scene and not to the files of the kit.
import { random } from "@moritzbrantner/asset-kit-core";
import * as THREE from "three";
import { noise3, smooth } from "../src/noise.ts";
import type { Ground } from "../src/walls.ts";

const layers = ["grass", "forest", "dirt", "rock", "cobbles"] as const, metres = [2.2, 2.4, 6, 5, 2.2];
type Maps = { color: THREE.DataArrayTexture; normal: THREE.DataArrayTexture; arm: THREE.DataArrayTexture };
let ready: Promise<Maps> | undefined;
function maps() {
  return ready ??= (async () => {
    const size = 1024, canvas = new OffscreenCanvas(size, size), context = canvas.getContext("2d", { willReadFrequently: true })!;
    const stack = async (kind: "color" | "normal" | "arm") => {
      const data = new Uint8Array(size * size * 4 * layers.length);
      const images = await Promise.all(layers.map(async (name) => createImageBitmap(await (await fetch(`stage/ground/${name}-${kind}.jpg`)).blob())));
      images.forEach((image, i) => { context.drawImage(image, 0, 0, size, size); data.set(context.getImageData(0, 0, size, size).data, i * size * size * 4); });
      const t = new THREE.DataArrayTexture(data, size, size, layers.length);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      if (kind === "color") t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { color: await stack("color"), normal: await stack("normal"), arm: await stack("arm") };
  })();
}

/** Shares of forest floor, dirt, rock and cobbles at a place. Grass takes the rest. */
export type Cover = (x: number, z: number, steep: number) => [number, number, number, number];
export type TerrainOptions = { cover: Cover; /** Where the detail is needed. */ centre?: [number, number]; radius?: number; /** Half the width of the fine part. */ near?: number };

const functions = /* glsl */ `
  uniform highp sampler2DArray landColor, landNormal, landArm;
  uniform float landMetres[5];
  varying vec3 vLand; varying vec4 vCover; varying vec3 vLandNormal;
  float landHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float landNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(landHash(i), landHash(i + vec2(1, 0)), f.x), mix(landHash(i + vec2(0, 1)), landHash(i + vec2(1, 1)), f.x), f.y); }
  const mat2 landTurn = mat2(0.8, 0.6, -0.6, 0.8);
  // Each surface is read twice, turned and stretched, and a slow noise picks between the readings. So it does not repeat.
  vec4 landRead(highp sampler2DArray t, vec2 p, int i, float pick) {
    float m = landMetres[i];
    return mix(texture(t, vec3(p / m, float(i))), texture(t, vec3(landTurn * p / (m * 1.37) + 0.37, float(i))), pick);
  }
  vec4 landRock(highp sampler2DArray t, vec3 p, vec3 b, float pick) { return landRead(t, p.zy * vec2(1, -1), 3, pick) * b.x + landRead(t, p.xz, 3, pick) * b.y + landRead(t, p.xy * vec2(1, -1), 3, pick) * b.z; }
`;
const mixing = /* glsl */ `
  float landPick = smoothstep(0.42, 0.58, landNoise(vLand.xz * 0.23) * 0.7 + landNoise(vLand.xz * 1.1) * 0.3);
  vec3 landSide = pow(abs(normalize(vLandNormal)), vec3(4.0)); landSide /= landSide.x + landSide.y + landSide.z;
  float landWeight[5]; vec4 landC[5];
  vec4 cover = max(vCover, 0.0);
  landWeight[0] = max(0.0, 1.0 - cover.x - cover.y - cover.z - cover.w);
  landWeight[1] = cover.x; landWeight[2] = cover.y; landWeight[3] = cover.z; landWeight[4] = cover.w;
  float landTop = 0.0;
  for (int i = 0; i < 5; i++) {
    landC[i] = vec4(0.0);
    if (landWeight[i] < 0.01) continue;
    landC[i] = i == 3 ? landRock(landColor, vLand, landSide, landPick) : landRead(landColor, vLand.xz, i, landPick);
    // The photographed earth is redder than the soil of these places.
    if (i == 2) landC[i].rgb = mix(vec3(dot(landC[i].rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.08, 1.0, 0.86), landC[i].rgb, 0.42);
    // Bright, high parts of a surface win over the dark gaps of its neighbour.
    landWeight[i] += (dot(landC[i].rgb, vec3(0.9, 1.6, 0.5))) * 0.55 * smoothstep(0.0, 0.25, landWeight[i]);
    landTop = max(landTop, landWeight[i]);
  }
  float landSum = 0.0; vec3 landMix = vec3(0.0), landN = vec3(0.0); vec3 landA = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float w = max(0.0, landWeight[i] - landTop + 0.22); if (landWeight[i] < 0.01) w = 0.0;
    if (w <= 0.0) continue;
    landSum += w; landMix += landC[i].rgb * w;
    landN += ((i == 3 ? landRock(landNormal, vLand, landSide, landPick) : landRead(landNormal, vLand.xz, i, landPick)).xyz * 2.0 - 1.0) * w;
    landA += (i == 3 ? landRock(landArm, vLand, landSide, landPick) : landRead(landArm, vLand.xz, i, landPick)).rgb * w;
  }
  landMix /= landSum; landN /= landSum; landA /= landSum;
  float landWide = landNoise(vLand.xz * 0.035) * 0.55 + landNoise(vLand.xz * 0.11 + 9.0) * 0.3 + landNoise(vLand.xz * 0.6 + 3.0) * 0.15;
  float landGreen = clamp(landWeight[0] / max(landTop, 0.001), 0.0, 1.0);
  landMix *= mix(0.78, 1.18, landWide);
  landMix *= mix(vec3(1.0), mix(vec3(0.46, 0.68, 0.46), vec3(0.7, 0.85, 0.64), smoothstep(0.3, 0.7, landWide)), landGreen);
`;

export async function terrain(ground: Ground, { cover, centre = [0, 0], radius = 680, near = 62 }: TerrainOptions) {
  const n = 420, place = (i: number) => { const t = (i / n) * 2 - 1, a = Math.abs(t); return Math.sign(t) * (a < 0.62 ? (a / 0.62) * near : near + (radius - near) * ((a - 0.62) / 0.38) ** 2.3); };
  const side = Array.from({ length: n + 1 }, (_, i) => place(i)), count = (n + 1) ** 2;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), mix = new Float32Array(count * 4), alpha = new Float32Array(count * 4).fill(1);
  const slope = new THREE.Vector3();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const k = j * (n + 1) + i, x = centre[0] + side[i], z = centre[1] + side[j], e = 0.22 + Math.hypot(side[i], side[j]) * 0.006;
    const y = ground(x, z);
    position.set([x, y, z], k * 3);
    slope.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e));
    const steep = Math.hypot(slope.x, slope.z) / (2 * e);
    slope.normalize();
    normal.set([slope.x, slope.y, slope.z], k * 3);
    mix.set(cover(x, z, steep), k * 4);
    // Distant land thins out into the sky behind it, whatever that sky is.
    const d = Math.hypot(side[i], side[j]);
    alpha[k * 4 + 3] = 1 - smooth(radius * 0.8, radius * 0.99, d);
  }
  const cells: [number, number][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cells.push([j * (n + 1) + i, Math.hypot(side[i] + side[i + 1], side[j] + side[j + 1])]);
  cells.sort((a, b) => a[1] - b[1]);
  const index = new Uint32Array(cells.length * 6);
  cells.forEach(([k], c) => index.set([k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2], c * 6));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("landCover", new THREE.BufferAttribute(mix, 4));
  geometry.setAttribute("color", new THREE.BufferAttribute(alpha, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const m = await maps(), material = new THREE.MeshStandardMaterial({ name: "land", transparent: true, depthWrite: true, vertexColors: true, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { landColor: { value: m.color }, landNormal: { value: m.normal }, landArm: { value: m.arm }, landMetres: { value: metres } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 landCover; varying vec3 vLand; varying vec4 vCover; varying vec3 vLandNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = position; vCover = landCover; vLandNormal = normal;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\n${functions}`)
      .replace("#include <map_fragment>", `${mixing}\ndiffuseColor.rgb = landMix;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(landA.g, 0.35, 1.0);")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(normalize(normalize(vLandNormal) * max(landN.z, 0.2) + vec3(landN.x, 0.0, -landN.y) * 1.3), 0.0)).xyz);")
      .replace("#include <aomap_fragment>", "float ambientOcclusion = mix(1.0, landA.r, 0.9); reflectedLight.indirectDiffuse *= ambientOcclusion;");
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "land";
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  mesh.userData.guide = true;
  return mesh;
}

/** A clump of bent blades. Its normals point mostly up, so that a meadow is lit like the ground it grows on. */
function tuft(seed: number, blades: number) {
  const r = random(`tuft/${seed}`), position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * 7, q = r() * 7, away = 0.17 * Math.sqrt(r()), x = Math.cos(q) * away, z = Math.sin(q) * away, h = r.range(0.16, 0.42), lean = r.range(0.2, 0.95) * h, w = r.range(0.004, 0.0075), start = position.length / 3;
    const dx = Math.cos(a), dz = Math.sin(a), dry = r() < 0.16 ? 1 : 0;
    for (const [t, s] of [[0, 1], [0.45, 0.9], [1, 0]]) for (const e of s ? [-1, 1] : [0]) {
      const out = lean * t * t;
      position.push(x + dx * out - dz * e * w * s, h * t * (1 - 0.18 * t), z + dz * out + dx * e * w * s);
      normal.push(-dx * 0.3, 0.92, -dz * 0.3);
      const k = 0.3 + 0.85 * t;
      color.push(k * (1 + 0.14 * t + dry * 1.1), k * (1 + dry * 0.35), k * (0.86 + dry * 0.5));
    }
    index.push(start, start + 1, start + 3, start, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}
/** Many blades in one picture, for grass that is further away. Four strips side by side. */
let sward: THREE.CanvasTexture | undefined;
function blades() {
  if (sward) return sward;
  const W = 2048, H = 256, canvas = document.createElement("canvas"), context = canvas.getContext("2d")!, r = random("sward");
  canvas.width = W; canvas.height = H;
  for (let strip = 0; strip < 4; strip++) for (let i = 0; i < 150; i++) {
    const wide = W / 4, x = strip * wide + wide * (0.08 + 0.84 * r()), middle = 1 - Math.abs(((x - strip * wide) / wide) * 2 - 1) ** 2, h = H * (strip === 2 ? 0.25 + 0.7 * r() ** 2.5 : strip === 3 ? r.range(0.15, 0.55) : r.range(0.2, 0.8)) * (0.4 + 0.6 * middle), lean = (r() - 0.5) * h * 0.75, w = r.range(1.8, 4.2);
    const tip = Math.max(strip * wide + 3, Math.min((strip + 1) * wide - 3, x + lean)), dry = r() < [0.12, 0.25, 0.5, 0.15][strip], tone = r.range(0.72, 1);
    const shade = context.createLinearGradient(0, H, 0, H - h), rgb = (k: number) => `rgb(${[dry ? 1.0 : 0.88, dry ? 0.9 : 0.93, dry ? 0.74 : 0.8].map((c) => Math.round(255 * Math.min(1, c * k * tone))).join(",")})`;
    shade.addColorStop(0, rgb(0.66)); shade.addColorStop(0.4, rgb(0.9)); shade.addColorStop(1, rgb(1.08));
    context.fillStyle = shade;
    context.beginPath();
    context.moveTo(x - w, H);
    context.quadraticCurveTo(x - w * 0.8 + lean * 0.12, H - h * 0.6, tip, H - h);
    context.quadraticCurveTo(x + w * 0.8 + lean * 0.12, H - h * 0.6, x + w, H);
    context.fill();
    if (dry && r() < 0.6) { context.beginPath(); context.ellipse(tip, H - h + 7, 3, 10, -lean / h, 0, 7); context.fill(); }
  }
  // Clear pixels keep the colour of grass, so that no dark rim shows where the picture is made smaller.
  const image = context.getImageData(0, 0, W, H);
  for (let i = 0; i < image.data.length; i += 4) if (image.data[i + 3] < 8) { image.data[i] = 175; image.data[i + 1] = 185; image.data[i + 2] = 158; image.data[i + 3] = 1; }
  context.putImageData(image, 0, 0);
  sward = new THREE.CanvasTexture(canvas);
  sward.colorSpace = THREE.SRGBColorSpace;
  sward.anisotropy = 4;
  return sward;
}
/** Two crossed pictures of grass. */
function card(strip: number) {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI + 0.3, dx = Math.cos(a), dz = Math.sin(a), n = position.length / 3;
    for (const t of [0, 1]) for (const e of [-1, 1]) {
      position.push(dx * e * 0.5 + dz * (t * 0.1), t * 0.42, dz * e * 0.5 - dx * (t * 0.1));
      normal.push(dx * e * 0.25, 1, dz * e * 0.25);
      uv.push((strip + (e + 1) / 2) / 4, t);
    }
    index.push(n, n + 1, n + 3, n, n + 3, n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const upright = (material: THREE.MeshStandardMaterial) => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    // Smaller copies of the picture lose thin blades. Give them their weight back.
    if (material.map) shader.fragmentShader = shader.fragmentShader.replace("#include <alphatest_fragment>", "vec2 texel = vMapUv * vec2(textureSize(map, 0)); diffuseColor.a *= 1.0 + 0.45 * max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));\n#include <alphatest_fragment>");
  };
  return material;
};
export type GrassOptions = {
  /** Clumps with blades of their own near the viewer, and pictures of clumps further out. */
  count?: number; cards?: number; reach?: number; far?: number; seed?: number;
  /** Where the viewer stands. Pictures of grass look flat from close by, so none stand here. */
  eye?: [number, number];
  /** Where the viewer looks. Blades grow close together in that part and nowhere else. */
  ahead?: [number, number];
  keepOff?(x: number, z: number): boolean;
  /** 0 to 1: grass that nobody treads or mows, such as along the foot of a wall. */
  rank?(x: number, z: number): number;
  /** How tall it grows at a place: 1 in a meadow, less where sheep are. */
  tall?(x: number, z: number): number;
};
/** Grass round a place, thick near it and thinner with distance, where the land is grass. */
export function grass(ground: Ground, cover: Cover, at: [number, number], options: GrassOptions = {}) {
  const { count = 5000, cards = 30_000, reach = 12, far = 90, seed = 1, eye, ahead, keepOff, rank, tall } = options, r = random(`grass/${seed}`), group = new THREE.Group(), kinds = 4;
  const near = upright(new THREE.MeshStandardMaterial({ name: "blades", vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 }));
  const wide = upright(new THREE.MeshStandardMaterial({ name: "sward", map: blades(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 }));
  const lush = new THREE.Color().setRGB(0.09, 0.125, 0.042), pale = new THREE.Color().setRGB(0.2, 0.185, 0.085);
  for (const [n, limit, isCard] of [[count, reach, false], [cards, far, true]] as const) {
    const matrices: THREE.Matrix4[][] = Array.from({ length: kinds }, () => []), colors: THREE.Color[][] = Array.from({ length: kinds }, () => []);
    for (let i = 0; i < n; i++) {
      const d = limit * (isCard ? r() ** 0.8 : Math.sqrt(r())), a = !isCard && ahead ? Math.atan2(ahead[1], ahead[0]) + (r() - 0.5) * 1.7 : r() * Math.PI * 2, from = !isCard && ahead && eye ? eye : at, x = from[0] + Math.cos(a) * d, z = from[1] + Math.sin(a) * d, y = ground(x, z);
      if (isCard && eye && r() > smooth(4.5, 10, Math.hypot(x - eye[0], z - eye[1]))) continue;
      const steep = Math.hypot(ground(x + 0.3, z) - y, ground(x, z + 0.3) - y) / 0.3, c = cover(x, z, steep), wild = rank?.(x, z) ?? 0, green = Math.max(1 - c[0] * 0.6 - c[1] - c[2] - c[3], wild * 0.7);
      const patch = noise3(x * 0.16, 0, z * 0.16, 71), clump = noise3(x * 0.55, 4, z * 0.55, 72);
      if (r() > green * (0.5 + 0.75 * smooth(0.3, 0.6, clump * 0.6 + patch * 0.4)) + wild * 0.5 || keepOff?.(x, z)) continue;
      const s = (0.3 + 0.75 * patch + 0.55 * r() ** 4) * r.range(0.7, 1.2) * Math.max(tall?.(x, z) ?? 1, wild * 1.6), k = r.int(0, kinds - 1);
      matrices[k].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 7, (r() - 0.5) * 0.3)), new THREE.Vector3(s * (isCard ? 1.15 : 1), s * r.range(0.75, 1.3), s * (isCard ? 1.15 : 1))));
      colors[k].push(new THREE.Color().copy(lush).lerp(pale, Math.min(1, patch * 0.55 + r() * 0.45)).multiplyScalar(r.range(0.75, 1.15) * (isCard ? 1.45 : 1.3)));
    }
    for (let k = 0; k < kinds; k++) {
      if (!matrices[k].length) continue;
      const mesh = new THREE.InstancedMesh(isCard ? card(k) : tuft(k + seed * 10, 14), isCard ? wide : near, matrices[k].length);
      matrices[k].forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, colors[k][i]); });
      mesh.userData.guide = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  group.name = "grass";
  return group;
}

/** Crowns painted leaf by leaf: two broad trees and two spruces. They stand far away, where a modelled tree is a few points of the picture. */
let crowns: THREE.CanvasTexture | undefined;
function crownPicture() {
  if (crowns) return crowns;
  const S = 512, canvas = document.createElement("canvas"), context = canvas.getContext("2d")!, r = random("crowns");
  canvas.width = S * 4; canvas.height = S;
  const dab = (x: number, y: number, size: number, light: number, warm: number) => {
    context.fillStyle = `rgb(${[0.86 + warm * 0.14, 0.93, 0.76 - warm * 0.12].map((c) => Math.round(255 * Math.min(1, c * light))).join(",")})`;
    context.beginPath();
    context.ellipse(x, y, size, size * r.range(0.45, 0.8), r() * 7, 0, 7);
    context.fill();
  };
  for (let k = 0; k < 2; k++) {
    const ox = k * S, balls: [number, number, number][] = [];
    context.fillStyle = "rgb(96,88,76)";
    context.beginPath(); context.moveTo(ox + S * 0.47, S); context.lineTo(ox + S * 0.488, S * 0.45); context.lineTo(ox + S * 0.512, S * 0.45); context.lineTo(ox + S * 0.535, S); context.fill();
    for (let i = 0; i < 24; i++) { const a = r() * 7, d = Math.sqrt(r()) * 0.29, y = 0.4 + Math.sin(a) * d * 1.05; balls.push([0.5 + Math.cos(a) * d * (1.15 - 0.25 * (1 - y)), y, r.range(0.075, 0.13)]); }
    balls.sort((a, b) => b[1] - a[1]);
    for (const [bx, by, br] of balls) for (let i = 0; i < 420; i++) {
      const a = r() * 7, d = Math.sqrt(r()) * br * r.range(0.8, 1.12), x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d * 0.85, up = 0.5 - (y - by) / br / 2;
      dab(ox + x * S, y * S, r.range(1.6, 4), (0.42 + 0.5 * up + 0.14 * (0.5 - by)) * r.range(0.82, 1.1), r() * 0.6);
    }
  }
  for (let k = 2; k < 4; k++) {
    const ox = k * S;
    context.fillStyle = "rgb(92,80,68)";
    context.fillRect(ox + S * 0.49, S * 0.1, S * 0.02, S * 0.9);
    for (let row = 0; row < 26; row++) {
      const t = (26 - row) / 26, y = 0.03 + t * 0.89, half = (0.02 + 0.2 * t ** 0.85) * r.range(0.82, 1.1);
      for (const side of [-1, 1]) for (let i = 0; i < 200; i++) { const q = r(), sag = q * q * 0.045 + (r() - 0.35) * 0.035 * (1.1 - q); dab(ox + (0.5 + side * q * half) * S, (y + sag) * S, r.range(1.3, 3.2), (0.44 + 0.3 * q + 0.22 * (0.5 - sag * 9)) * r.range(0.8, 1.12), r() * 0.25); }
    }
  }
  const image = context.getImageData(0, 0, S * 4, S);
  for (let i = 0; i < image.data.length; i += 4) if (image.data[i + 3] < 8) { image.data[i] = 125; image.data[i + 1] = 135; image.data[i + 2] = 108; image.data[i + 3] = 1; }
  context.putImageData(image, 0, 0);
  crowns = new THREE.CanvasTexture(canvas);
  crowns.colorSpace = THREE.SRGBColorSpace;
  crowns.anisotropy = 4;
  return crowns;
}
export type Tree = { x: number; z: number; size: number; conifer: boolean };
/** Woods seen from afar. */
export function woods(ground: Ground, trees: Tree[], seed = 1) {
  const group = new THREE.Group(), r = random(`woods/${seed}`), material = upright(new THREE.MeshStandardMaterial({ name: "woods", map: crownPicture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0 }));
  for (let k = 0; k < 4; k++) {
    const list = trees.filter((t, i) => (t.conifer ? 2 : 0) + (i % 2) === k), position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
    if (!list.length) continue;
    for (let q = 0; q < 2; q++) {
      const dx = q ? 0 : 1, dz = q ? 1 : 0, n = position.length / 3;
      for (const t of [0, 1]) for (const e of [-1, 0, 1]) { position.push(dx * e * 0.5, t, dz * e * 0.5); normal.push(dx * e * 0.85 + (e ? 0 : dz * 0.4), 0.55, dz * e * 0.85 + (e ? 0 : dx * 0.4)); uv.push((k + (e + 1) / 2) / 4, t); }
      for (const o of [0, 1]) index.push(n + o, n + o + 1, n + o + 4, n + o, n + o + 4, n + o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const mesh = new THREE.InstancedMesh(g, material, list.length), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    list.forEach((t, i) => {
      const s = t.size * r.range(0.9, 1.15);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, ground(t.x, t.z) - 0.02 * s, t.z), turn.setFromAxisAngle(up, r() * 7), new THREE.Vector3(s, t.size, s)));
      const autumn = r() ** 3;
      mesh.setColorAt(i, t.conifer ? c.setRGB(0.05, 0.075, 0.045).multiplyScalar(r.range(0.8, 1.3)) : c.setRGB(0.09 + 0.07 * autumn, 0.12 + 0.02 * autumn, 0.04).multiplyScalar(r.range(0.8, 1.25)));
    });
    mesh.userData.guide = true;
    group.add(mesh);
  }
  group.name = "woods";
  return group;
}
