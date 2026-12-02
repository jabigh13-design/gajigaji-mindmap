// 마인드맵 엔진: 노드 만들기·배치·스프링 움직임·세포 분열·지지 파동·카메라·입력·PNG 내보내기.
import * as THREE from "three";
import { Edges, type EdgeSpec } from "./edges";
import { Particles, makeGoo, makeGrid, makePollen, makeRipple, quad, type Ripple } from "./effects";
import { crownCanvas, drawLabel, measure, type LabelInput } from "./labels";
import { layoutRadial } from "./layout";
import { REACTIONS, REACTION_META, type Reactions } from "./reactions";
import { shapeIndex } from "./shapes";
import { PALETTE, ROOT_COLOR, colorOf, fillFor, mix, preloadAssets } from "./palette";
import { CameraRig } from "./rig";
import { nodeFrag, nodeVert } from "./shaders";

THREE.ColorManagement.enabled = false;

export type MapNode = {
  id: number; parentId: number | null; branchId: number | null; depth: number; text: string;
  color: number; icon: string; authorId: number | null; votes: number; reactions: Reactions;
  /** 잎 노드 모양(shapes.ts). 없으면 알약. */
  shape?: string;
  /** 지도에 함께 적을 작성자 이름. 비워 두면 이름을 그리지 않는다. */
  authorName?: string;
};
export type EngineOptions = {
  onSelect?: (id: number | null) => void;
  onInteract?: () => void;
  interactive?: boolean;
};

type Birth = { parent: number; snapped: boolean; age: number; goo: ReturnType<typeof makeGoo> | null };
type VNode = {
  id: number; parent: number; depth: number; kind: LabelInput["kind"]; data: MapNode | null;
  base: string; w: number; h: number; radius: number; sig: string; votes: number;
  mesh: THREE.Mesh; mat: THREE.ShaderMaterial; tex: THREE.CanvasTexture; canvas: HTMLCanvasElement;
  px: number; py: number; vx: number; vy: number; tx: number; ty: number; k: number; c: number;
  s: number; sv: number; sq: number; sqv: number; sqT: number; sqDir: number;
  glow: number; sel: number; delay: number; edgeA: number; removing: boolean; hash: number;
  birth: Birth | null; crown: { mesh: THREE.Mesh; s: number; sv: number } | null;
};

const EDGE_W: Record<number, [number, number]> = { 1: [17, 8], 2: [8, 4.5], 3: [5, 3], 4: [3.5, 2.2] };
const NO_DEPTH = { transparent: true, depthTest: false, depthWrite: false } as const;
const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export class MindMapEngine {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 10000);
  readonly rig = new CameraRig();
  private edges = new Edges();
  private particles = new Particles();
  private pollen = makePollen(PALETTE.map(p => p.base));
  private grid = makeGrid();
  private nodes = new Map<number, VNode>();
  private ripples: Ripple[] = [];
  private crownTex = new THREE.CanvasTexture(crownCanvas());
  private seq = 0;
  private t = 0;
  private last = performance.now();
  private raf = 0;
  private ro: ResizeObserver;
  private ready = false;
  private pending: [string, MapNode[]] | null = null;
  private hasData = false;
  private lastData: [string, MapNode[]] | null = null;
  private glyphs = new Set<string>();
  private glyphRedraw = 0;
  private selected: number | null = null;
  private activeBranch: number | null = null;
  private reduced = reducedMotion();
  private lastInteract = -Infinity;
  autoFit = false;
  private disposed = false;

  constructor(private container: HTMLElement, private opts: EngineOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor("#ffffff", 1);
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.touchAction = "none";
    el.setAttribute("aria-hidden", "true");
    container.appendChild(el);
    this.rig.reduced = this.reduced;
    if (this.reduced) { this.rig.tiltX = this.rig.tiltY = 0; this.rig.rate = 7; }
    this.scene.add(this.grid, this.pollen, this.edges.mesh, this.particles.points);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    if (opts.interactive !== false) this.bindInput(el);
    preloadAssets().then(() => {
      if (this.disposed) return;
      this.ready = true;
      if (this.pending) this.setData(...this.pending);
    });
    this.loop();
  }

  private resize() {
    const r = this.container.getBoundingClientRect();
    const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
    const changed = W !== this.rig.W || H !== this.rig.H;
    this.rig.W = W; this.rig.H = H;
    this.renderer.setSize(W, H, true);
    // 아직 아무도 만지지 않았으면 바뀐 크기에 맞춰 다시 한눈에 보이게.
    if (changed && this.hasData && this.lastInteract === -Infinity) this.fitAll(true);
  }

  // ---------- 데이터 ----------
  setData(topic: string, list: MapNode[]) {
    if (!topic && list.length === 0) return; // 아직 불러오는 중
    if (!this.ready) { this.pending = [topic, list]; return; }
    this.lastData = [topic, list];
    const initial = !this.hasData;
    this.hasData = true;
    const byId = new Map(list.map(n => [n.id, n]));
    let root = this.nodes.get(0);
    if (!root) root = this.createNode(0, null, initial);
    this.refresh(root, { id: 0, parentId: null, branchId: null, depth: 0, text: topic || "대주제", color: 0, icon: "", authorId: null, votes: 0, reactions: { clap: 0, heart: 0, thumb: 0 } }, byId);

    for (const v of this.nodes.values()) if (v.id !== 0 && !byId.has(v.id) && !v.removing) this.remove(v);
    // 부모가 먼저 생기도록 깊이 순서대로.
    const sorted = [...list].sort((a, b) => a.depth - b.depth || a.id - b.id);
    let order = 0;
    for (const n of sorted) {
      let v = this.nodes.get(n.id);
      if (!v || v.removing) {
        if (v) this.disposeNode(v);
        v = this.createNode(n.id, n, initial, order++);
      }
      this.refresh(v, n, byId);
    }
    this.relayout();
    if (initial) this.fitAll(false);
    else if (this.lastInteract === -Infinity && !this.autoFit) this.fitAll(true);
  }

  private createNode(id: number, n: MapNode | null, initial: boolean, order = 0): VNode {
    const canvas = document.createElement("canvas");
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    const mat = new THREE.ShaderMaterial({
      vertexShader: nodeVert, fragmentShader: nodeFrag, ...NO_DEPTH,
      uniforms: {
        uSize: { value: new THREE.Vector2(10, 10) }, uPad: { value: 44 }, uDeform: { value: new THREE.Matrix2() },
        uRadius: { value: 5 }, uFill: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uEdgeA: { value: 0 },
        uGlowColor: { value: new THREE.Color() }, uGlow: { value: 0 }, uSel: { value: 0 }, uAlpha: { value: 1 },
        uOrbit: { value: id === 0 ? 1 : 0 }, uTime: { value: 0 }, uTex: { value: tex }, uShape: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.renderOrder = id === 0 ? 100 : 100 + ++this.seq;
    this.scene.add(mesh);
    const parentId = n ? (n.parentId ?? 0) : 0;
    const parent = this.nodes.get(parentId);
    const v: VNode = {
      id, parent: parentId, depth: n?.depth ?? 0, kind: id === 0 ? "root" : n!.depth === 1 ? "branch" : "leaf", data: n,
      base: ROOT_COLOR, w: 10, h: 10, radius: 5, sig: "", votes: n?.votes ?? 0, mesh, mat, tex, canvas,
      px: parent?.px ?? 0, py: parent?.py ?? 0, vx: 0, vy: 0, tx: 0, ty: 0, k: 55, c: 11,
      s: 0, sv: 0, sq: 0, sqv: 0, sqT: 0, sqDir: 0, glow: 0, sel: 0,
      delay: initial ? Math.min(1.8, 0.25 + (n?.depth ?? 0) * 0.2 + order * 0.012) : 0,
      edgeA: 0, removing: false, hash: Math.random(), birth: null, crown: null,
    };
    this.nodes.set(id, v);
    if (!initial && n && parent && !parent.removing && !this.reduced) {
      v.birth = { parent: parent.id, snapped: false, age: 0, goo: makeGoo() };
      this.scene.add(v.birth.goo!.mesh);
      v.s = 0.35; v.k = 13; v.c = 9.5;
    }
    if (id === 0) v.s = initial ? 0 : 1;
    return v;
  }

  private refresh(v: VNode, n: MapNode, byId: Map<number, MapNode>) {
    const before = v.data?.reactions;
    v.data = n;
    v.parent = n.parentId ?? 0;
    v.depth = n.depth;
    v.kind = v.id === 0 ? "root" : n.depth <= 1 ? "branch" : "leaf";
    const branch = n.depth === 1 ? n : byId.get(n.branchId ?? -1);
    v.base = v.id === 0 ? ROOT_COLOR : colorOf(branch?.color ?? n.color);
    const label: LabelInput = { kind: v.kind, depth: n.depth, text: n.text, base: v.base, icon: branch?.icon ?? n.icon, votes: n.votes, reactions: n.reactions,
      ...(v.kind === "leaf" ? { shape: n.shape, author: n.authorName || undefined } : {}) };
    const sig = JSON.stringify(label);
    if (sig !== v.sig) {
      v.sig = sig;
      this.ensureGlyphs(label.text + (label.author ?? ""));
      const m = measure(label);
      v.w = m.w; v.h = m.h; v.radius = m.radius;
      drawLabel(v.canvas, label, m);
      v.tex.dispose();
      v.tex.needsUpdate = true;
      const u = v.mat.uniforms;
      u.uSize.value.set(v.w, v.h);
      u.uRadius.value = v.radius;
      u.uShape.value = v.kind === "leaf" ? shapeIndex(m.shape) : 0;
      u.uFill.value.setStyle(fillFor(v.base, v.kind === "root" ? 1 : n.depth));
      u.uEdge.value.setStyle(v.base);
      u.uEdgeA.value = v.kind === "leaf" ? 0.4 : 0;
      u.uGlowColor.value.setStyle(v.kind === "leaf" ? v.base : mix(v.base, "#ffffff", 0.2));
    }
    if (this.hasData && n.votes > v.votes && v.s > 0.2) {
      const kind = before ? REACTIONS.find(k => n.reactions[k] > before[k]) : undefined;
      this.cheer(v, n.votes >= 5 && v.votes < 5, kind ? REACTION_META[kind].color : v.base);
    }
    v.votes = n.votes;
    if (v.votes >= 5 && !v.crown) this.addCrown(v, false);
    if (v.votes < 5 && v.crown) { this.scene.remove(v.crown.mesh); (v.crown.mesh.material as THREE.Material).dispose(); v.crown = null; }
  }

  /** 글꼴은 글자 묶음별로 나뉘어 받아진다. 아직 없는 글자가 있으면 받은 뒤 다시 그린다. */
  private ensureGlyphs(text: string) {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts || this.glyphs.has(text)) return;
    this.glyphs.add(text);
    if (fonts.check(`800 20px "Pretendard Variable"`, text)) return;
    Promise.all(["600", "700", "750", "800"].map(w => fonts.load(`${w} 20px "Pretendard Variable"`, text).catch(() => null))).then(() => {
      if (this.disposed) return;
      clearTimeout(this.glyphRedraw);
      this.glyphRedraw = window.setTimeout(() => {
        if (this.disposed || !this.lastData) return;
        for (const v of this.nodes.values()) v.sig = "";
        this.setData(...this.lastData);
      }, 60);
    });
  }

  private addCrown(v: VNode, pop: boolean) {
    const mat = new THREE.MeshBasicMaterial({ map: this.crownTex, ...NO_DEPTH });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.renderOrder = 2000;
    this.scene.add(mesh);
    v.crown = { mesh, s: pop ? 0 : 1, sv: pop ? 0 : 0 };
  }

  /** 긍정 지지를 받았을 때: 빛 + 파동 + 살짝 커지기(+ 5개째면 왕관). */
  private cheer(v: VNode, crowned: boolean, spark: string) {
    v.glow = 1;
    v.sv += this.reduced ? 0 : 2.6;
    const col = new THREE.Color(v.base);
    for (const delay of [0, 0.22]) {
      const r = makeRipple(col, v.id, delay);
      this.ripples.push(r);
      this.scene.add(r.mesh);
    }
    if (!this.reduced) this.particles.burst(v.px, v.py + v.h / 2, spark, 12, 170, Math.PI / 2);
    if (crowned) {
      if (!v.crown) this.addCrown(v, true); else v.crown.s = 0;
      if (!this.reduced) this.particles.burst(v.px, v.py, "#FFC61A", 34, 320);
    }
  }

  private remove(v: VNode) {
    v.removing = true;
    v.birth?.goo && this.scene.remove(v.birth.goo.mesh);
    v.birth = null;
  }

  private disposeNode(v: VNode) {
    this.scene.remove(v.mesh);
    v.mat.dispose();
    v.tex.dispose();
    if (v.crown) { this.scene.remove(v.crown.mesh); (v.crown.mesh.material as THREE.Material).dispose(); }
    if (v.birth?.goo) { this.scene.remove(v.birth.goo.mesh); v.birth.goo.mat.dispose(); }
    if (this.nodes.get(v.id) === v) this.nodes.delete(v.id);
  }

  private relayout() {
    const items = [...this.nodes.values()].filter(v => v.id !== 0 && !v.removing).map(v => ({ id: v.id, parent: v.parent, depth: v.depth, w: v.w, h: v.h }));
    const pos = layoutRadial(items);
    for (const v of this.nodes.values()) {
      const p = pos.get(v.id);
      if (p) { v.tx = p.x; v.ty = p.y; }
    }
    if (this.autoFit && performance.now() - this.lastInteract > 7000) this.fitAll(true);
  }

  // ---------- 외부에서 부르는 것 ----------
  /** 노드가 지금 화면 어디에 보이는지(캔버스 기준 px). 자동 점검에서 노드를 누를 때 쓴다. */
  screenOf(id: number) {
    const v = this.nodes.get(id);
    if (!v) return null;
    return { x: (v.px - this.rig.x) * this.rig.zoom + this.rig.W / 2, y: -(v.py - this.rig.y) * this.rig.zoom + this.rig.H / 2 };
  }
  setSelected(id: number | null) { this.selected = id; }
  setActiveBranch(id: number | null) { this.activeBranch = id; }

  private bounds(useTargets = true) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of this.nodes.values()) {
      if (v.removing) continue;
      const x = useTargets ? v.tx : v.px, y = useTargets ? v.ty : v.py;
      x0 = Math.min(x0, x - v.w / 2); x1 = Math.max(x1, x + v.w / 2);
      y0 = Math.min(y0, y - v.h / 2); y1 = Math.max(y1, y + v.h / 2 + 30);
    }
    if (!Number.isFinite(x0)) return { x0: -200, y0: -200, x1: 200, y1: 200 };
    return { x0, y0, x1, y1 };
  }

  fitAll(animate = true) {
    const b = this.bounds();
    const pad = Math.min(80, this.rig.W * 0.06);
    const z = Math.min((this.rig.W - pad * 2) / (b.x1 - b.x0), (this.rig.H - pad * 2) / (b.y1 - b.y0));
    this.rig.tzoom = THREE.MathUtils.clamp(z, 0.16, 1.15);
    this.rig.tx = (b.x0 + b.x1) / 2;
    this.rig.ty = (b.y0 + b.y1) / 2;
    this.rig.vx = this.rig.vy = 0;
    if (!animate) { this.rig.zoom = this.rig.tzoom * (this.reduced ? 1 : 0.42); this.rig.x = this.rig.tx; this.rig.y = this.rig.ty - (this.reduced ? 0 : 160); }
  }

  focusNode(id: number, minZoom = 0.95) {
    const v = this.nodes.get(id);
    if (!v) return;
    this.rig.tx = v.tx; this.rig.ty = v.ty;
    this.rig.tzoom = Math.max(this.rig.tzoom, minZoom);
    this.rig.vx = this.rig.vy = 0;
    this.lastInteract = performance.now();
  }

  zoomBy(f: number) { this.rig.zoomAt(this.rig.W / 2, this.rig.H / 2, f); this.lastInteract = performance.now(); }

  // ---------- 매 프레임 ----------
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private step(dt: number) {
    this.rig.update(dt, this.camera);
    const t = this.t;
    const removed: VNode[] = [];
    for (const v of this.nodes.values()) {
      if (v.delay > 0) { v.delay -= dt; v.mat.uniforms.uAlpha.value = 0; v.mesh.visible = false; continue; }
      v.mesh.visible = true;
      // 위치 스프링
      v.vx += (v.k * (v.tx - v.px) - v.c * v.vx) * dt;
      v.vy += (v.k * (v.ty - v.py) - v.c * v.vy) * dt;
      v.px += v.vx * dt; v.py += v.vy * dt;
      // 크기 스프링
      const sT = v.removing ? 0 : 1 + Math.min(v.votes, 12) * 0.022;
      v.sv += (90 * (sT - v.s) - 10 * v.sv) * dt;
      v.s = Math.max(0, v.s + v.sv * dt);
      // 말랑한 늘어남 스프링
      v.sqv += (320 * (v.sqT - v.sq) - 9 * v.sqv) * dt;
      v.sq += v.sqv * dt;
      v.glow *= Math.exp(-dt * 1.4);
      v.sel += ((this.selected === v.id ? 1 : 0) - v.sel) * (1 - Math.exp(-dt * 14));
      if (v.birth) this.stepBirth(v, dt);
      v.edgeA += ((v.removing ? 0 : v.birth && !v.birth.snapped ? 0 : 1) - v.edgeA) * (1 - Math.exp(-dt * 7));
      if (v.removing && v.s < 0.04) removed.push(v);
    }
    for (const v of removed) this.disposeNode(v);
    if (removed.length) this.relayout();

    const edges: EdgeSpec[] = [];
    for (const v of this.nodes.values()) {
      if (!v.mesh.visible) continue;
      const ox = v.id === 0 ? 0 : Math.sin(t * 0.9 + v.hash * 6.28) * 1.8;
      const oy = v.id === 0 ? 0 : Math.cos(t * 0.75 + v.hash * 6.28) * 1.8;
      const x = v.px + ox, y = v.py + oy;
      v.mesh.position.set(x, y, 0);
      v.mesh.scale.set(v.s, v.s, 1);
      const c = Math.cos(v.sqDir), s = Math.sin(v.sqDir);
      const a = 1 + v.sq, b = 1 - v.sq * 0.35;
      v.mat.uniforms.uDeform.value.set(c * c * a + s * s * b, c * s * (a - b), c * s * (a - b), s * s * a + c * c * b);
      const active = this.activeBranch !== null && (v.id === this.activeBranch || v.data?.branchId === this.activeBranch);
      const u = v.mat.uniforms;
      u.uGlow.value = v.glow * 0.9 + Math.min(v.votes, 8) * 0.045 + (v.crown ? 0.18 + 0.08 * Math.sin(t * 2.2) : 0)
        + (active && v.kind === "branch" ? 0.35 + 0.25 * Math.sin(t * 3) : 0);
      u.uSel.value = v.sel;
      u.uAlpha.value = Math.min(1, v.s * 3);
      u.uTime.value = t;
      if (v.crown) {
        const cr = v.crown;
        cr.sv += (260 * (1 - cr.s) - 11 * cr.sv) * dt;
        cr.s += cr.sv * dt;
        const cx = v.kind === "branch" ? x + v.w * 0.32 * v.s : x - (v.w / 2) * v.s + 12;
        const cy = v.kind === "branch" ? y + v.h * 0.4 * v.s : y + (v.h / 2) * v.s + 4 + Math.sin(t * 2.4 + v.hash * 6) * 2;
        cr.mesh.position.set(cx, cy, 0);
        cr.mesh.rotation.z = -0.32 + Math.sin(t * 1.7) * 0.05;
        cr.mesh.scale.set(38 * cr.s * v.s, 31 * cr.s * v.s, 1);
      }
      if (v.id === 0) continue;
      const p = this.nodes.get(v.parent);
      if (!p || !p.mesh.visible) continue;
      const pd = Math.hypot(p.px, p.py) || 1, cd = Math.hypot(v.px, v.py) || 1;
      let dx = x - p.mesh.position.x, dy = y - p.mesh.position.y;
      const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      let ux: number, uy: number;
      if (p.id === 0) { const r = 0.42; ux = dx * Math.cos(r) - dy * Math.sin(r); uy = dx * Math.sin(r) + dy * Math.cos(r); }
      else { ux = (p.px / pd) * 0.6 + dx * 0.4; uy = (p.py / pd) * 0.6 + dy * 0.4; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l; }
      let ix = (v.px / cd) * 0.5 + dx * 0.5, iy = (v.py / cd) * 0.5 + dy * 0.5;
      const il = Math.hypot(ix, iy) || 1; ix /= il; iy /= il;
      const [w0, w1] = EDGE_W[Math.min(4, v.depth)] ?? EDGE_W[4];
      edges.push({
        px: p.mesh.position.x, py: p.mesh.position.y, cx: x, cy: y, ox: ux, oy: uy, ix, iy,
        w0: w0 * Math.min(1, p.s), w1: w1 * Math.min(1, v.s),
        color: new THREE.Color(mix(v.base, "#ffffff", [0, 0, 0.12, 0.26, 0.38][Math.min(4, v.depth)])),
        alpha: v.edgeA * Math.min(1, p.s), active: active ? 1 : 0,
      });
    }
    this.edges.update(edges);
    this.edges.mat.uniforms.uTime.value = t;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      const v = this.nodes.get(r.nodeId);
      if (r.delay > 0) { r.delay -= dt; r.mesh.visible = false; continue; }
      r.t += dt;
      const k = r.t / 1.2;
      if (!v || k >= 1) { this.scene.remove(r.mesh); r.mat.dispose(); this.ripples.splice(i, 1); continue; }
      r.mesh.visible = true;
      r.mesh.position.copy(v.mesh.position);
      r.mesh.scale.set(v.s, v.s, 1);
      const u = r.mat.uniforms;
      u.uSize.value.set(v.w, v.h);
      u.uRadius.value = v.radius;
      u.uR.value = 4 + (1 - Math.pow(1 - k, 3)) * 80;
      u.uWidth.value = 3.2 * (1 - k) + 0.8;
      u.uFade.value = (1 - k) * 0.75;
    }

    this.particles.update(dt);
    const px = (this.renderer.getPixelRatio() * this.rig.H) / 2 / Math.tan((this.rig.fov * Math.PI) / 360);
    this.particles.mat.uniforms.uPx.value = px;
    (this.pollen.material as THREE.ShaderMaterial).uniforms.uPx.value = px;
    if (!this.reduced) this.pollen.rotation.z = Math.sin(t * 0.05) * 0.03;
    this.grid.material.uniforms.uZoom.value = this.rig.zoom;
  }

  /** 세포 분열: 부모가 늘어나며 점성 있게 붙어 있다가, 일정 거리에서 '톡' 끊어지고 탄성 있게 자리 잡는다. */
  private stepBirth(v: VNode, dt: number) {
    const b = v.birth!;
    b.age += dt;
    const p = this.nodes.get(b.parent);
    if (!p || p.removing) { if (b.goo) this.scene.remove(b.goo.mesh); v.birth = null; v.k = 55; v.c = 11; return; }
    const dx = v.px - p.px, dy = v.py - p.py;
    const dist = Math.hypot(dx, dy) || 0.001;
    const ux = dx / dist, uy = dy / dist;
    const ext = (n: VNode) => Math.min(Math.abs(ux) * n.w / 2 + Math.abs(uy) * n.h / 2, Math.hypot(n.w, n.h) / 2) * n.s;
    const K = 120;
    const gap = dist - ext(p) - ext(v);
    if (!b.snapped) {
      const ang = Math.atan2(dy, dx);
      const pull = THREE.MathUtils.clamp((gap + ext(v)) / (K * 0.5 + ext(v)), 0, 1);
      p.sqDir = ang; p.sqT = 0.1 + 0.16 * pull;
      v.sqDir = ang; v.sqT = 0.26 * (1 - pull * 0.4);
      if (b.goo) {
        const u = b.goo.mat.uniforms;
        u.uP1.value.set(p.mesh.position.x, p.mesh.position.y);
        u.uP2.value.set(v.px, v.py);
        u.uS1.value.set(p.w * p.s, p.h * p.s); u.uR1.value = p.radius * p.s;
        u.uS2.value.set(v.w * v.s, v.h * v.s); u.uR2.value = v.radius * v.s;
        u.uK.value = K;
        u.uC1.value.copy(p.mat.uniforms.uFill.value);
        u.uC2.value.copy(v.mat.uniforms.uFill.value);
        const minX = Math.min(p.px - p.w, v.px - v.w) - K, maxX = Math.max(p.px + p.w, v.px + v.w) + K;
        const minY = Math.min(p.py - p.h, v.py - v.h) - K, maxY = Math.max(p.py + p.h, v.py + v.h) + K;
        b.goo.mesh.position.set((minX + maxX) / 2, (minY + maxY) / 2, 0);
        b.goo.mesh.scale.set(maxX - minX, maxY - minY, 1);
      }
      if (gap >= K * 0.5 || b.age > 2.4) {
        b.snapped = true;
        b.age = 0;
        if (b.goo) { this.scene.remove(b.goo.mesh); b.goo.mat.dispose(); b.goo = null; }
        const mx = p.px + ux * (ext(p) + gap * 0.5), my = p.py + uy * (ext(p) + gap * 0.5);
        this.particles.burst(mx, my, v.base, 26, 300);
        this.particles.burst(mx, my, p.kind === "root" ? "#9AA0AA" : p.base, 10, 200);
        p.sqT = 0; p.sqv -= 3.2;
        v.sqT = 0; v.sqv -= 3.8;
        v.k = 170; v.c = 7.5;
        v.sv += 1.5;
      }
    } else if (b.age > 1.3) {
      v.birth = null;
      v.k = 55; v.c = 11;
    }
  }

  // ---------- 입력 ----------
  private bindInput(el: HTMLCanvasElement) {
    const pts = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; t: number; cx: number; cy: number } | null = null;
    let pinch: { d: number; z: number; mx: number; my: number } | null = null;
    let moved = false;
    let lastTap = { t: 0, x: 0, y: 0 };
    let hist: { x: number; y: number; t: number }[] = [];
    const local = (e: PointerEvent | WheelEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const touch = () => { this.lastInteract = performance.now(); this.opts.onInteract?.(); };

    el.addEventListener("pointerdown", e => {
      el.setPointerCapture(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, p);
      touch();
      this.rig.vx = this.rig.vy = 0;
      if (pts.size === 1) {
        start = { ...p, t: performance.now(), cx: this.rig.tx, cy: this.rig.ty };
        moved = false; hist = [{ ...p, t: performance.now() }];
        this.rig.dragging = true;
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.rig.tzoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        moved = true;
      }
    });
    el.addEventListener("pointermove", e => {
      const p = local(e);
      if (!pts.has(e.pointerId)) {
        if (e.pointerType === "mouse") el.style.cursor = this.hit(p.x, p.y) !== null ? "pointer" : "grab";
        return;
      }
      pts.set(e.pointerId, p);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const before = this.rig.toWorldTarget(pinch.mx, pinch.my);
        this.rig.tzoom = THREE.MathUtils.clamp((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d, this.rig.minZoom, this.rig.maxZoom);
        this.rig.tx = before.x - (mx - this.rig.W / 2) / this.rig.tzoom;
        this.rig.ty = before.y + (my - this.rig.H / 2) / this.rig.tzoom;
        pinch.mx = mx; pinch.my = my;
        this.rig.x = this.rig.tx; this.rig.y = this.rig.ty; this.rig.zoom = this.rig.tzoom;
        touch();
        return;
      }
      if (!start || pts.size !== 1) return;
      const dx = p.x - start.x, dy = p.y - start.y;
      if (!moved && Math.hypot(dx, dy) > 7) moved = true;
      if (moved) {
        this.rig.tx = start.cx - dx / this.rig.tzoom;
        this.rig.ty = start.cy + dy / this.rig.tzoom;
        this.rig.x += (this.rig.tx - this.rig.x) * 0.6; this.rig.y += (this.rig.ty - this.rig.y) * 0.6;
        hist.push({ ...p, t: performance.now() });
        if (hist.length > 6) hist.shift();
        el.style.cursor = "grabbing";
        touch();
      }
    });
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      const p = local(e);
      if (pts.size === 1 && pinch) {
        pinch = null;
        const [rest] = [...pts.values()];
        start = { ...rest, t: performance.now(), cx: this.rig.tx, cy: this.rig.ty };
        return;
      }
      if (pts.size > 0) return;
      this.rig.dragging = false;
      pinch = null;
      if (!start) return;
      const now = performance.now();
      if (!moved && now - start.t < 400) {
        const id = this.hit(p.x, p.y);
        if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) {
          if (id !== null) this.focusNode(id, 1.1); else this.rig.zoomAt(p.x, p.y, 1.6);
          lastTap = { t: 0, x: 0, y: 0 };
        } else lastTap = { t: now, ...p };
        this.opts.onSelect?.(id);
      } else if (moved && hist.length > 1) {
        const a = hist[0], b = hist[hist.length - 1];
        const dtm = Math.max(16, b.t - a.t) / 1000;
        if (now - b.t < 80) { this.rig.vx = -(b.x - a.x) / dtm / this.rig.tzoom; this.rig.vy = (b.y - a.y) / dtm / this.rig.tzoom; }
      }
      start = null;
      el.style.cursor = "grab";
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", e => {
      e.preventDefault();
      const p = local(e);
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016));
      this.rig.zoomAt(p.x, p.y, f);
      touch();
    }, { passive: false });
  }

  private hit(sx: number, sy: number): number | null {
    const w = this.rig.toWorld(sx, sy);
    const list = [...this.nodes.values()].filter(v => v.mesh.visible && !v.removing).sort((a, b) => b.mesh.renderOrder - a.mesh.renderOrder);
    const tol = 8 / this.rig.zoom;
    for (const v of list) {
      const lx = (w.x - v.mesh.position.x) / v.s, ly = (w.y - v.mesh.position.y) / v.s;
      if (v.kind === "leaf") { if (Math.abs(lx) <= v.w / 2 + tol && Math.abs(ly) <= v.h / 2 + tol) return v.id; }
      else if (Math.hypot(lx, ly) <= v.w / 2 + tol) return v.id;
    }
    return null;
  }

  // ---------- PNG ----------
  exportPNG(title: string, subtitle: string): string {
    const b = this.bounds();
    const pad = 90;
    const bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2;
    const scale = Math.min(2, 4000 / Math.max(bw, bh));
    const outW = Math.round(bw * scale), outH = Math.round(bh * scale);
    const saved = { ...this.rig, pr: this.renderer.getPixelRatio() };
    const hidden = [this.particles.points, this.pollen, ...this.ripples.map(r => r.mesh)];
    hidden.forEach(o => (o.visible = false));
    const sel = this.selected;
    this.selected = null;
    for (const v of this.nodes.values()) { v.mat.uniforms.uSel.value = 0; }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(outW, outH, false);
    Object.assign(this.rig, { W: outW, H: outH, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, tx: (b.x0 + b.x1) / 2, ty: (b.y0 + b.y1) / 2, zoom: scale, tzoom: scale, tiltX: 0, tiltY: 0, vx: 0, vy: 0 });
    this.rig.update(0, this.camera);
    this.grid.visible = false;
    this.renderer.render(this.scene, this.camera);
    const out = document.createElement("canvas");
    const f = Math.max(1, scale * 0.8);
    const head = Math.round(150 * f);
    out.width = outW; out.height = outH + head;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(this.renderer.domElement, 0, head, outW, outH);
    ctx.fillStyle = "#2B2D33";
    ctx.font = `800 ${46 * f}px "Pretendard Variable", Pretendard, sans-serif`;
    ctx.fillText(title, 56 * f, 80 * f);
    ctx.fillStyle = "#6A6F7A";
    ctx.font = `500 ${26 * f}px "Pretendard Variable", Pretendard, sans-serif`;
    ctx.fillText(subtitle, 56 * f, 122 * f);

    this.grid.visible = true;
    hidden.forEach(o => (o.visible = true));
    this.selected = sel;
    Object.assign(this.rig, { x: saved.x, y: saved.y, tx: saved.tx, ty: saved.ty, zoom: saved.zoom, tzoom: saved.tzoom });
    this.renderer.setPixelRatio(saved.pr);
    this.resize();
    return out.toDataURL("image/png");
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    for (const v of [...this.nodes.values()]) this.disposeNode(v);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
