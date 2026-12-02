// 부모→자식 가지: 굵기가 점점 가늘어지는 부드러운 곡선 리본. 모든 가지를 버퍼 하나에 매 프레임 다시 쓴다.
import * as THREE from "three";
import { edgeFrag, edgeVert } from "./shaders";

const SEG = 22;
const VPE = (SEG + 1) * 2;

export type EdgeSpec = {
  px: number; py: number; cx: number; cy: number; // 부모, 자식 위치
  ox: number; oy: number; // 부모가 뻗어 나가는 방향(단위 벡터)
  ix: number; iy: number; // 자식이 들어오는 방향(단위 벡터)
  w0: number; w1: number; color: THREE.Color; alpha: number; active: number;
};

export class Edges {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private cap = 0;
  private geo = new THREE.BufferGeometry();
  private pos!: Float32Array; private col!: Float32Array; private along!: Float32Array; private alpha!: Float32Array; private active!: Float32Array;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: edgeVert, fragmentShader: edgeFrag, uniforms: { uTime: { value: 0 } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.grow(64);
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.renderOrder = 0;
    this.mesh.frustumCulled = false;
  }

  private grow(n: number) {
    this.cap = n;
    const v = n * VPE;
    this.pos = new Float32Array(v * 3); this.col = new Float32Array(v * 3);
    this.along = new Float32Array(v); this.alpha = new Float32Array(v); this.active = new Float32Array(v);
    const idx = new Uint32Array(n * SEG * 6);
    let k = 0;
    for (let e = 0; e < n; e++) for (let s = 0; s < SEG; s++) {
      const a = e * VPE + s * 2;
      idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2;
      idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2;
    }
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlong", new THREE.BufferAttribute(this.along, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aActive", new THREE.BufferAttribute(this.active, 1).setUsage(THREE.DynamicDrawUsage));
  }

  update(list: EdgeSpec[]) {
    if (list.length > this.cap) this.grow(Math.max(list.length, this.cap * 2));
    let v = 0;
    for (const e of list) {
      const dist = Math.hypot(e.cx - e.px, e.cy - e.py);
      const k = dist * 0.42;
      const c1x = e.px + e.ox * k, c1y = e.py + e.oy * k;
      const c2x = e.cx - e.ix * k * 0.55, c2y = e.cy - e.iy * k * 0.55;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG, u = 1 - t;
        const bx = u * u * u * e.px + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * e.cx;
        const by = u * u * u * e.py + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * e.cy;
        let tx = 3 * u * u * (c1x - e.px) + 6 * u * t * (c2x - c1x) + 3 * t * t * (e.cx - c2x);
        let ty = 3 * u * u * (c1y - e.py) + 6 * u * t * (c2y - c1y) + 3 * t * t * (e.cy - c2y);
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const w = (e.w0 + (e.w1 - e.w0) * Math.pow(t, 0.8)) / 2;
        for (let side = 0; side < 2; side++) {
          const sg = side ? -1 : 1;
          this.pos[v * 3] = bx - ty * w * sg; this.pos[v * 3 + 1] = by + tx * w * sg; this.pos[v * 3 + 2] = 0;
          this.col[v * 3] = e.color.r; this.col[v * 3 + 1] = e.color.g; this.col[v * 3 + 2] = e.color.b;
          this.along[v] = t; this.alpha[v] = e.alpha; this.active[v] = e.active;
          v++;
        }
      }
    }
    this.geo.setDrawRange(0, list.length * SEG * 6);
    for (const n of ["position", "aColor", "aAlong", "aAlpha", "aActive"]) (this.geo.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
  }
}
