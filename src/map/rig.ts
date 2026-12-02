// 카메라: 목표값(tx, ty, tzoom)을 향해 부드럽게 따라가고, 움직이는 동안 살짝 기울어져 입체감을 준다.
import * as THREE from "three";

export class CameraRig {
  x = 0; y = 0; zoom = 0.3;
  tx = 0; ty = 0; tzoom = 0.6;
  vx = 0; vy = 0;
  tiltX = 0.55; tiltY = -0.2;
  rate = 2.4;
  W = 1; H = 1;
  readonly fov = 30;
  dragging = false;
  reduced = false;
  minZoom = 0.12; maxZoom = 3;

  get baseDist() { return this.H / 2 / Math.tan((this.fov * Math.PI) / 360); }

  /** 화면 좌표 → 세계 좌표(목표 카메라 기준: 확대 기준점 계산에 쓴다). */
  toWorldTarget(sx: number, sy: number) {
    return { x: this.tx + (sx - this.W / 2) / this.tzoom, y: this.ty - (sy - this.H / 2) / this.tzoom };
  }
  /** 화면 좌표 → 세계 좌표(지금 보이는 카메라 기준: 노드 누르기에 쓴다). */
  toWorld(sx: number, sy: number) {
    return { x: this.x + (sx - this.W / 2) / this.zoom, y: this.y - (sy - this.H / 2) / this.zoom };
  }

  zoomAt(sx: number, sy: number, factor: number) {
    const before = this.toWorldTarget(sx, sy);
    this.tzoom = THREE.MathUtils.clamp(this.tzoom * factor, this.minZoom, this.maxZoom);
    this.tx = before.x - (sx - this.W / 2) / this.tzoom;
    this.ty = before.y + (sy - this.H / 2) / this.tzoom;
  }

  update(dt: number, cam: THREE.PerspectiveCamera) {
    if (!this.dragging && (this.vx || this.vy)) {
      this.tx += this.vx * dt; this.ty += this.vy * dt;
      const f = Math.exp(-dt * 4.5);
      this.vx *= f; this.vy *= f;
      if (Math.hypot(this.vx, this.vy) < 2) this.vx = this.vy = 0;
    }
    const k = 1 - Math.exp(-dt * this.rate);
    const px = this.x, py = this.y;
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(this.tzoom) - Math.log(this.zoom)) * k);
    this.rate += (7 - this.rate) * (1 - Math.exp(-dt * 0.9));

    const sx = ((this.x - px) * this.zoom) / Math.max(dt, 1e-3), sy = ((this.y - py) * this.zoom) / Math.max(dt, 1e-3);
    const lean = this.reduced ? 0 : 0.00016;
    const gx = THREE.MathUtils.clamp(-sy * lean, -0.14, 0.14), gy = THREE.MathUtils.clamp(sx * lean, -0.14, 0.14);
    const tk = 1 - Math.exp(-dt * 3);
    this.tiltX += (gx - this.tiltX) * tk;
    this.tiltY += (gy - this.tiltY) * tk;

    const dist = this.baseDist / this.zoom;
    cam.position.set(
      this.x + Math.sin(this.tiltY) * dist,
      this.y - Math.sin(this.tiltX) * dist,
      Math.cos(this.tiltX) * Math.cos(this.tiltY) * dist,
    );
    cam.up.set(0, 1, 0);
    cam.lookAt(this.x, this.y, 0);
    cam.near = dist * 0.05;
    cam.far = dist * 4 + 4000;
    cam.aspect = this.W / this.H;
    cam.updateProjectionMatrix();
  }
}
