// 노드 글자·아이콘을 캔버스에 그려 텍스처로 쓴다. 모양(원·알약·구름…)은 셰이더가 그리고, 여기서는 안쪽 내용만.
import { DEFAULT_ICON, INK, INK_3, iconImage, mix, reactionImage } from "./palette";
import { topReactions, type Reactions } from "./reactions";
import { DEFAULT_SHAPE, isShape, shapePad, type Shape } from "./shapes";

export const SCALE = 2;
const FONT = `"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
const font = (w: number, s: number) => `${w} ${s}px ${FONT}`;

export const ROOT_D = 224;
export const BRANCH_D = 138;
const LEAF = {
  2: { size: 16, weight: 650, h: 46, dot: 26, icon: 15, maxW: 176, lh: 20, padL: 10 },
  3: { size: 14.5, weight: 600, h: 40, dot: 20, icon: 11, maxW: 158, lh: 18, padL: 10 },
  4: { size: 13.5, weight: 600, h: 35, dot: 9, icon: 0, maxW: 140, lh: 17, padL: 13 },
} as const;
const leafSpec = (depth: number) => LEAF[Math.min(4, Math.max(2, depth)) as 2 | 3 | 4];

let measureCtx: CanvasRenderingContext2D | null = null;
const mctx = () => (measureCtx ??= document.createElement("canvas").getContext("2d")!);

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
    if (cur) lines.push(cur);
    cur = word;
    while (ctx.measureText(cur).width > maxW && cur.length > 1) {
      let i = cur.length - 1;
      while (i > 1 && ctx.measureText(cur.slice(0, i)).width > maxW) i--;
      lines.push(cur.slice(0, i));
      cur = cur.slice(i);
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

export type LabelInput = {
  kind: "root" | "branch" | "leaf";
  depth: number;
  text: string;
  base: string;
  icon: string;
  votes: number;
  reactions: Reactions;
  shape?: string;
  /** 작성자 이름(선생님이 「이름 보이기」로 둔 반에서만). */
  author?: string;
};

const AUTHOR = { size: 11, lh: 14 };

const R_ICON = 16, R_STEP = 11;

export type Measured = {
  w: number; h: number; radius: number; lines: string[]; size: number; badgeW: number;
  shape: Shape; pad: { x: number; top: number; bottom: number }; author: string;
};
const NO_PAD = { x: 0, top: 0, bottom: 0 };

export function measure(n: LabelInput): Measured {
  const ctx = mctx();
  if (n.kind === "root") {
    let size = 27, lines: string[] = [];
    for (; size >= 18; size -= 1) {
      ctx.font = font(800, size);
      lines = wrap(ctx, n.text, 168, 3);
      if (!lines.some(l => l.endsWith("…"))) break;
    }
    return { w: ROOT_D, h: ROOT_D, radius: ROOT_D / 2, lines, size, badgeW: 0, shape: DEFAULT_SHAPE, pad: NO_PAD, author: "" };
  }
  if (n.kind === "branch") {
    let size = 20, lines: string[] = [];
    for (; size >= 14; size -= 1) {
      ctx.font = font(800, size);
      lines = wrap(ctx, n.text, 110, 2);
      if (!lines.some(l => l.endsWith("…"))) break;
    }
    return { w: BRANCH_D, h: BRANCH_D, radius: BRANCH_D / 2, lines, size, badgeW: 0, shape: DEFAULT_SHAPE, pad: NO_PAD, author: "" };
  }
  const s = leafSpec(n.depth);
  ctx.font = font(s.weight, s.size);
  const lines = wrap(ctx, n.text, s.maxW, 2);
  let textW = Math.max(...lines.map(l => ctx.measureText(l).width), 24);
  let author = "";
  if (n.author) {
    ctx.font = font(650, AUTHOR.size);
    author = wrap(ctx, n.author, s.maxW, 1)[0] ?? "";
    textW = Math.max(textW, ctx.measureText(author).width);
  }
  let badgeW = 0;
  if (n.votes > 0) {
    ctx.font = font(800, 12.5);
    const kinds = Math.max(1, topReactions(n.reactions).length);
    badgeW = 4 + R_ICON + (kinds - 1) * R_STEP + 4 + ctx.measureText(String(n.votes)).width + 8;
  }
  const shape: Shape = isShape(n.shape) ? n.shape : DEFAULT_SHAPE;
  const innerW = Math.ceil(s.padL + s.dot + 8 + textW + (badgeW ? 8 + badgeW : 0) + 15);
  const innerH = s.h + (lines.length - 1) * s.lh + (author ? AUTHOR.lh - 2 : 0);
  const pad = shapePad(shape, innerH);
  const w = innerW + pad.x * 2, h = innerH + pad.top + pad.bottom;
  const radius = shape === "bubble" ? Math.min(innerH / 2, 16) : Math.min(h / 2, 22);
  return { w, h, radius, lines, size: s.size, badgeW, shape, pad, author };
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  ctx.fill();
}

function tinted(name: string, color: string) {
  return iconImage(name || DEFAULT_ICON, color) ?? iconImage(DEFAULT_ICON, color);
}

/** 캔버스를 노드 크기(×SCALE)로 맞추고 내용을 그린다. 같은 캔버스를 다시 쓴다. */
export function drawLabel(canvas: HTMLCanvasElement, n: LabelInput, m: Measured) {
  const W = Math.ceil(m.w * SCALE), H = Math.ceil(m.h * SCALE);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, m.w, m.h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (n.kind === "root") {
    ctx.fillStyle = "#ffffff";
    ctx.font = font(800, m.size);
    const lh = m.size * 1.28;
    const top = m.h / 2 - ((m.lines.length - 1) * lh) / 2;
    m.lines.forEach((l, i) => ctx.fillText(l, m.w / 2, top + i * lh));
    return;
  }

  if (n.kind === "branch") {
    const two = m.lines.length > 1;
    const icon = tinted(n.icon, "#ffffff");
    const iy = m.h / 2 - (two ? 30 : 20);
    if (icon?.complete && icon.naturalWidth) ctx.drawImage(icon, m.w / 2 - 17, iy - 17, 34, 34);
    ctx.font = font(800, m.size);
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 0.5;
    ctx.fillStyle = "#ffffff";
    const lh = m.size * 1.22;
    const ty = m.h / 2 + (two ? 10 : 20);
    m.lines.forEach((l, i) => ctx.fillText(l, m.w / 2, ty + i * lh));
    return;
  }

  const s = leafSpec(n.depth);
  // 모양 여백을 뺀 안쪽 상자 기준으로 그린다.
  const iw = m.w - m.pad.x * 2, ih = m.h - m.pad.top - m.pad.bottom;
  ctx.translate(m.pad.x, m.pad.top);
  const cy = ih / 2;
  const dotX = s.padL + s.dot / 2;
  ctx.fillStyle = n.base;
  ctx.beginPath();
  ctx.arc(dotX, cy, s.dot / 2, 0, Math.PI * 2);
  ctx.fill();
  if (s.icon) {
    const icon = tinted(n.icon, "#ffffff");
    if (icon?.complete && icon.naturalWidth) ctx.drawImage(icon, dotX - s.icon / 2, cy - s.icon / 2, s.icon, s.icon);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = font(s.weight, s.size);
  const tx = s.padL + s.dot + 8;
  const block = (m.lines.length - 1) * s.lh + (m.author ? AUTHOR.lh : 0);
  const top = cy - block / 2;
  m.lines.forEach((l, i) => ctx.fillText(l, tx, top + i * s.lh + 0.5));
  if (m.author) {
    ctx.fillStyle = INK_3;
    ctx.font = font(650, AUTHOR.size);
    ctx.fillText(m.author, tx, top + (m.lines.length - 1) * s.lh + AUTHOR.lh + 1);
  }

  if (m.badgeW) {
    const bx = iw - 12 - m.badgeW, bh = 21, by = cy - bh / 2;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.roundRect(bx, by, m.badgeW, bh, bh / 2);
    ctx.fill();
    const kinds = topReactions(n.reactions);
    const list = kinds.length ? kinds : (["heart"] as const);
    // 많이 받은 반응이 맨 앞(위)에 오도록 뒤에서부터 겹쳐 그린다.
    for (let i = list.length - 1; i >= 0; i--) {
      const ix = bx + 4 + i * R_STEP, iy = cy - R_ICON / 2;
      const img = reactionImage(list[i]);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ix + R_ICON / 2, cy, R_ICON / 2 + 1.4, 0, Math.PI * 2);
      ctx.fill();
      if (img) ctx.drawImage(img, ix, iy, R_ICON, R_ICON);
      else { ctx.fillStyle = mix(n.base, "#000000", 0.18); heart(ctx, ix + R_ICON / 2, iy + 3, 12); }
    }
    ctx.fillStyle = mix(n.base, "#000000", 0.25);
    ctx.font = font(800, 12.5);
    ctx.fillText(String(n.votes), bx + 4 + R_ICON + (list.length - 1) * R_STEP + 4, cy + 0.5);
  }
}

/** 인기 아이디어 왕관(지지 5개 이상). */
export function crownCanvas() {
  const c = document.createElement("canvas");
  const w = 44, h = 36;
  c.width = w * SCALE; c.height = h * SCALE;
  const ctx = c.getContext("2d")!;
  ctx.scale(SCALE, SCALE);
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(6, 28);
  ctx.lineTo(4, 10);
  ctx.lineTo(14, 18);
  ctx.lineTo(22, 5);
  ctx.lineTo(30, 18);
  ctx.lineTo(40, 10);
  ctx.lineTo(38, 28);
  ctx.closePath();
  ctx.fillStyle = "#FFC61A";
  ctx.strokeStyle = "#E39500";
  ctx.lineWidth = 2.4;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#E39500";
  ctx.fillRect(7, 29, 30, 4);
  ctx.fillStyle = "#ffffff";
  for (const [x, y] of [[4, 10], [22, 5], [40, 10]]) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#FF6B4A";
  ctx.beginPath(); ctx.arc(22, 21, 3, 0, Math.PI * 2); ctx.fill();
  return c;
}
