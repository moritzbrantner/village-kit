// The light of an hour. The stage has one photograph of the sky for each mood, so an evening scene turns the sun down,
// reddens it and lets a cool moon take over, just before each picture is drawn.
import * as THREE from "three";
import { smooth } from "../src/noise.ts";

const stops: [number, string, number, number, number][] = [
  // hour, colour, sun, light from the sky, brightness of the sky
  [15, "#ffd9a8", 1.12, 1.25, 1.2], [17, "#ffb878", 1, 1, 1], [18.4, "#ff9c5c", 0.8, 0.98, 0.78], [19.4, "#ff7a48", 0.16, 0.56, 0.36], [20.4, "#8fa9dc", 0.1, 0.3, 0.13], [22, "#8fa9dc", 0.13, 0.24, 0.07], [25, "#8fa9dc", 0.13, 0.22, 0.05],
];
export function lightAt(hour: number) {
  const h = Math.min(25, Math.max(15, hour < 5 ? hour + 24 : hour)), i = Math.max(1, stops.findIndex((s) => s[0] >= h)), [a, b] = [stops[i - 1], stops[i]], t = (h - a[0]) / (b[0] - a[0]), m = (k: 2 | 3 | 4) => a[k] + (b[k] - a[k]) * t;
  return { color: new THREE.Color(a[1]).lerp(new THREE.Color(b[1]), t), sun: m(2), environment: m(3), sky: m(4), night: smooth(18.3, 20.2, h) };
}
/** Goes into the scene. three.js updates it first in each frame, before it reads the lights. */
export function evening(hour: { value: number }) {
  const o = new THREE.Object3D(), base = { sun: 4.6, environment: 0.62, sky: 1.1 }, update = o.updateMatrixWorld.bind(o);
  let fog: THREE.Color | undefined;
  o.updateMatrixWorld = (force) => {
    update(force);
    let scene: THREE.Object3D = o;
    while (scene.parent) scene = scene.parent;
    const s = scene as THREE.Scene, sun = s.children.find((c) => (c as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight | undefined;
    if (!sun) return;
    const l = lightAt(hour.value);
    sun.color.copy(l.color); sun.intensity = base.sun * l.sun;
    s.environmentIntensity = base.environment * l.environment; s.backgroundIntensity = base.sky * l.sky;
    if (s.fog) { fog ??= (s.fog as THREE.FogExp2).color.clone(); (s.fog as THREE.FogExp2).color.copy(fog).multiplyScalar(l.sky); }
  };
  return o;
}
let picture: THREE.CanvasTexture | undefined;
/** The shine round a flame, as an eye sees it. From castle-kit's lanterns.ts. */
export function shine() {
  if (picture) return picture;
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!, g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  canvas.width = canvas.height = 128;
  for (const [at, a] of [[0, 1], [0.06, 0.7], [0.16, 0.22], [0.4, 0.06], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return picture = new THREE.CanvasTexture(canvas);
}
/** Lamps that throw light: a few real lights for the ones nearest to the viewer's subject, and a shine on every one. */
export function lampLights(lights: { at: readonly number[]; on: number; off: number }[], centre: readonly number[], color: string, count = 8) {
  const object = new THREE.Group(), near = [...lights].sort((a, b) => Math.hypot(a.at[0] - centre[0], a.at[2] - centre[2]) - Math.hypot(b.at[0] - centre[0], b.at[2] - centre[2]));
  const parts = near.map((l, i) => {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: shine(), color: new THREE.Color(color).multiplyScalar(1.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    halo.position.set(l.at[0], l.at[1], l.at[2]); halo.scale.setScalar(1.9);
    object.add(halo);
    let lamp: THREE.PointLight | undefined;
    if (i < count) { lamp = new THREE.PointLight(color, 0, 15, 1.7); lamp.position.copy(halo.position); lamp.position.y -= 0.05; object.add(lamp); }
    return { l, halo, lamp };
  });
  object.traverse((o) => { o.userData.guide = true; });
  object.name = "lamplight";
  return { object, set(burn: (on: number, off: number) => number, dark: number) { for (const { l, halo, lamp } of parts) { const k = burn(l.on, l.off); halo.material.opacity = k * (0.35 + 0.5 * dark); halo.visible = k > 0.01; if (lamp) lamp.intensity = 34 * k; } } };
}
