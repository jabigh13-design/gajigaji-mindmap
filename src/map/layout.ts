// 방사형 배치: 대주제(0,0) 둘레로 소주제, 그 바깥으로 하위 아이디어. 하위가 많은 가지일수록 넓은 부채꼴을
// 받고, 형제는 반지름을 번갈아 엇갈려 놓은 뒤 겹친 상자를 밀어내 정리한다.
export type LayoutItem = { id: number; parent: number; depth: number; w: number; h: number };

const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

export function layoutRadial(items: LayoutItem[]): Map<number, { x: number; y: number }> {
  const out = new Map<number, { x: number; y: number }>();
  out.set(0, { x: 0, y: 0 });
  const byId = new Map(items.map(i => [i.id, i]));
  const kids = new Map<number, LayoutItem[]>();
  for (const it of items) {
    const p = it.parent === 0 || byId.has(it.parent) ? it.parent : 0;
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p)!.push(it);
  }
  for (const list of kids.values()) list.sort((a, b) => a.id - b.id);

  const weight = new Map<number, number>();
  const W = (id: number): number => {
    let w = 0;
    for (const k of kids.get(id) ?? []) w += W(k.id);
    w = Math.max(1, w);
    weight.set(id, w);
    return w;
  };
  W(0);

  const counts = [0, 0, 0, 0, 0, 0];
  for (const it of items) counts[Math.min(5, it.depth)]++;
  const base = [0, 300, 560, 790, 1000, 1180];
  const R = [0];
  for (let d = 1; d <= 5; d++) R[d] = Math.max(base[d], R[d - 1] + (d === 1 ? 300 : 215), (counts[d] * 66) / (2 * Math.PI));

  const place = (it: LayoutItem, center: number, span: number) => {
    const sibs = kids.get(it.parent) ?? [];
    const idx = sibs.indexOf(it);
    const stagger = it.depth >= 2 && sibs.length > 2 && idx % 2 === 1 ? 52 : 0;
    const r = R[it.depth] + stagger + (hash(it.id) - 0.5) * 26;
    out.set(it.id, { x: Math.cos(center) * r, y: Math.sin(center) * r });
    const ch = kids.get(it.id);
    if (!ch?.length) return;
    const need = Math.max(0.28, (weight.get(it.id)! * 74) / R[Math.min(5, it.depth + 1)]);
    const total = Math.min(span, need);
    let a = center + total / 2;
    const sum = ch.reduce((s, k) => s + weight.get(k.id)!, 0);
    for (const k of ch) {
      const s = (total * weight.get(k.id)!) / sum;
      place(k, a - s / 2, s);
      a -= s;
    }
  };

  const branches = kids.get(0) ?? [];
  const B = branches.length;
  const sumW = branches.reduce((s, b) => s + weight.get(b.id)!, 0) || 1;
  const share = branches.map(b => 0.45 / Math.max(1, B) + (0.55 * weight.get(b.id)!) / sumW);
  let a = Math.PI / 2 + (share[0] ?? 0) * Math.PI;
  branches.forEach((b, i) => {
    const span = share[i] * Math.PI * 2;
    place(b, a - span / 2, span);
    a -= span;
  });

  // 겹친 상자 밀어내기. 소주제는 덜 움직이고 대주제는 고정.
  const boxes = items.map(it => ({ it, p: out.get(it.id)!, mob: it.depth === 1 ? 0.25 : 1 }));
  const gap = 14;
  for (let pass = 0; pass < 14; pass++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      const A = boxes[i];
      const rr = Math.hypot(A.p.x, A.p.y);
      const minR = 112 + Math.max(A.it.w, A.it.h) / 2 + 24;
      if (rr < minR && rr > 0.01) { A.p.x *= minR / rr; A.p.y *= minR / rr; moved = true; }
      for (let j = i + 1; j < boxes.length; j++) {
        const Bx = boxes[j];
        const dx = Bx.p.x - A.p.x, dy = Bx.p.y - A.p.y;
        const ox = (A.it.w + Bx.it.w) / 2 + gap - Math.abs(dx);
        const oy = (A.it.h + Bx.it.h) / 2 + gap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const tot = A.mob + Bx.mob;
        if (ox < oy * 1.6) {
          const push = (ox * (dx >= 0 ? 1 : -1)) / tot;
          A.p.x -= push * A.mob; Bx.p.x += push * Bx.mob;
        } else {
          const push = (oy * (dy >= 0 ? 1 : -1)) / tot;
          A.p.y -= push * A.mob; Bx.p.y += push * Bx.mob;
        }
      }
    }
    if (!moved) break;
  }
  return out;
}
