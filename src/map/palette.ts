import { REACTIONS, REACTION_META, type Reaction } from "./reactions";
import * as L from "lucide";

export const PALETTE = [
  { name: "코랄", base: "#FF6B4A" },
  { name: "민트", base: "#17C29B" },
  { name: "스카이", base: "#3C9DFF" },
  { name: "옐로", base: "#FFB71A" },
  { name: "퍼플", base: "#9A5BFF" },
  { name: "라임", base: "#7FCB2B" },
  { name: "핑크", base: "#FF5E9E" },
  { name: "인디고", base: "#5767F5" },
] as const;

export const ROOT_COLOR = "#2E3036";
export const INK = "#2B2D33";
export const INK_3 = "#6E7380";

/** 교사가 소주제에 고를 수 있는 아이콘. 이름은 lucide / lucide-react 의 같은 이름. */
export const ICON_NAMES = [
  "Lightbulb", "Leaf", "Droplets", "Zap", "Heart", "Star", "BookOpen", "Globe", "Users", "Music",
  "Palette", "FlaskConical", "Landmark", "Sun", "Recycle", "MessageCircle", "TreePine", "Rocket", "Utensils", "Smile", "Sparkles",
] as const;
export type IconName = (typeof ICON_NAMES)[number];
export const DEFAULT_ICON: IconName = "Sparkles";

export const colorOf = (i: number) => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length].base;

export function mix(hex: string, to: string, t: number) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** 단계별 노드 바탕색: 1차는 진한 원색, 2·3·4차로 갈수록 밝은 파스텔. */
export const fillFor = (base: string, depth: number) =>
  depth <= 1 ? base : mix(base, "#ffffff", depth === 2 ? 0.7 : depth === 3 ? 0.82 : 0.9);

const iconCache = new Map<string, HTMLImageElement>();
const iconKey = (name: string, color: string) => `${name}|${color}`;

function svgOf(name: string, color: string) {
  const node = (L as unknown as Record<string, [string, Record<string, string>][]>)[name] ?? L.Sparkles;
  const inner = (node as [string, Record<string, string>][]).map(([tag, attrs]) =>
    `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

export function iconImage(name: string, color: string) {
  return iconCache.get(iconKey(ICON_NAMES.includes(name as IconName) ? name : DEFAULT_ICON, color));
}

const reactionCache = new Map<Reaction, HTMLCanvasElement>();
/** 지지 반응 그림(박수·하트·따봉)을 96px 캔버스로. 아직 안 불렀으면 undefined. */
export const reactionImage = (k: Reaction) => reactionCache.get(k);

let ready: Promise<void> | null = null;
/** 아이콘 그림과 글꼴을 미리 불러 둔다. 마인드맵 글자는 캔버스에 그리므로 글꼴이 먼저 있어야 한다. */
export function preloadAssets() {
  if (ready) return ready;
  const colors = ["#ffffff", ...PALETTE.map(p => p.base)];
  const jobs: Promise<unknown>[] = [];
  for (const name of ICON_NAMES) for (const color of colors) {
    const img = new Image();
    img.decoding = "async";
    jobs.push(new Promise(r => { img.onload = r; img.onerror = r; }));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOf(name, color))}`;
    iconCache.set(iconKey(name, color), img);
  }
  for (const k of REACTIONS) {
    const img = new Image();
    jobs.push(new Promise(r => {
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = 96;
        c.getContext("2d")!.drawImage(img, 0, 0, 96, 96);
        reactionCache.set(k, c);
        r(null);
      };
      img.onerror = r;
    }));
    img.src = REACTION_META[k].src;
  }
  const fonts = document.fonts
    ? Promise.all(["500", "600", "700", "800"].map(w => document.fonts.load(`${w} 20px "Pretendard Variable"`, "가나다").catch(() => null)))
    : Promise.resolve();
  ready = Promise.race([Promise.all([...jobs, fonts]).then(() => undefined), new Promise<void>(r => setTimeout(r, 2500))]);
  return ready;
}
