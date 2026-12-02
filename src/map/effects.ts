// 파티클(세포 분열 '톡'·지지), 배경 꽃가루, 점 격자, 파동(ripple), 점성 다리(goo).
import * as THREE from "three";
import { gooFrag, gooVert, gridFrag, gridVert, pointsFrag, pointsVert, rippleFrag, rippleVert } from "./shaders";

const NO_DEPTH = { transparent: true, depthTest: false, depthWrite: false } as const;
export const quad = new THREE.PlaneGeometry(1, 1);

export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array; private alpha: Float32Array;
  private vel: Float32Array; private life: Float32Array; private max: Float32Array; private base: Float32Array;
  private next = 0;
  readonly mat: THREE.ShaderMaterial;
  constructor(private cap = 900) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap); this.alpha = new Float32Array(cap);
    this.vel = new Float32Array(cap * 2); this.life = new Float32Array(cap); this.max = new Float32Array(cap); this.base = new Float32Array(cap);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.mat = new THREE.ShaderMaterial({ vertexShader: pointsVert, fragmentShader: pointsFrag, uniforms: { uPx: { value: 1000 } }, ...NO_DEPTH });
    this.points = new THREE.Points(g, this.mat);
    this.points.renderOrder = 1500;
    this.points.frustumCulled = false;
  }
  burst(x: number, y: number, color: string, count: number, speed: number, dir?: number) {
    const c = new THREE.Color(color), w = new THREE.Color("#ffffff");
    for (let k = 0; k < count; k++) {
      const i = this.next; this.next = (this.next + 1) % this.cap;
      const a = dir === undefined ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * 2.2;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = 2;
      this.vel[i * 2] = Math.cos(a) * v; this.vel[i * 2 + 1] = Math.sin(a) * v;
      const cc = Math.random() < 0.22 ? c.clone().lerp(w, 0.6) : c;
      this.col[i * 3] = cc.r; this.col[i * 3 + 1] = cc.g; this.col[i * 3 + 2] = cc.b;
      this.base[i] = 7 + Math.random() * 11;
      this.max[i] = this.life[i] = 0.55 + Math.random() * 0.6;
    }
  }
  update(dt: number) {
    const drag = Math.exp(-dt * 3.2);
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      this.vel[i * 2] *= drag; this.vel[i * 2 + 1] = this.vel[i * 2 + 1] * drag - 60 * dt;
      this.pos[i * 3] += this.vel[i * 2] * dt; this.pos[i * 3 + 1] += this.vel[i * 2 + 1] * dt;
      const t = Math.max(0, this.life[i] / this.max[i]);
      this.alpha[i] = Math.min(1, t * 1.6);
      this.size[i] = this.base[i] * (0.4 + 0.6 * t);
    }
    const g = this.points.geometry;
    for (const n of ["position", "aColor", "aSize", "aAlpha"]) (g.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** 화면 깊이감을 주는 옅은 꽃가루. 카메라가 움직이면 높이에 따라 다르게 흘러 입체감이 난다. */
export function makePollen(colors: string[], count = 110) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), alpha = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 6000;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 4400;
    pos[i * 3 + 2] = -900 + Math.random() * 1000;
    const c = new THREE.Color(colors[i % colors.length]).lerp(new THREE.Color("#ffffff"), 0.35);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    size[i] = 6 + Math.random() * 16;
    alpha[i] = 0.16 + Math.random() * 0.2;
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: pointsVert, fragmentShader: pointsFrag, uniforms: { uPx: { value: 1000 } }, ...NO_DEPTH });
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = -5;
  pts.frustumCulled = false;
  return pts;
}

export function makeGrid() {
  const mat = new THREE.ShaderMaterial({ vertexShader: gridVert, fragmentShader: gridFrag, uniforms: { uZoom: { value: 1 } }, ...NO_DEPTH });
  const m = new THREE.Mesh(quad, mat);
  m.scale.set(60000, 60000, 1);
  m.position.z = -1;
  m.renderOrder = -10;
  return m;
}

export type Ripple = { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; t: number; delay: number; nodeId: number };
export function makeRipple(color: THREE.Color, nodeId: number, delay: number): Ripple {
  const mat = new THREE.ShaderMaterial({
    vertexShader: rippleVert, fragmentShader: rippleFrag,
    uniforms: {
      uSize: { value: new THREE.Vector2(10, 10) }, uPad: { value: 90 }, uDeform: { value: new THREE.Matrix2() },
      uRadius: { value: 5 }, uR: { value: 0 }, uWidth: { value: 3 }, uFade: { value: 0 }, uColor: { value: color },
    },
    ...NO_DEPTH,
  });
  const mesh = new THREE.Mesh(quad, mat);
  mesh.renderOrder = 5;
  return { mesh, mat, t: 0, delay, nodeId };
}

export function makeGoo() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: gooVert, fragmentShader: gooFrag,
    uniforms: {
      uP1: { value: new THREE.Vector2() }, uP2: { value: new THREE.Vector2() },
      uS1: { value: new THREE.Vector2() }, uS2: { value: new THREE.Vector2() },
      uR1: { value: 1 }, uR2: { value: 1 }, uK: { value: 120 },
      uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uAlpha: { value: 1 },
    },
    ...NO_DEPTH,
  });
  const mesh = new THREE.Mesh(quad, mat);
  mesh.renderOrder = 8;
  return { mesh, mat };
}
