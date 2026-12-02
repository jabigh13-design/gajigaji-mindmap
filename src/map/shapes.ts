// 학생 아이디어(잎 노드)의 모양. 셰이더(uShape)가 같은 순서의 번호로 그린다.
// pad 는 모양 때문에 안쪽 글자가 밀려나는 만큼(글자 영역 바깥에 더하는 여백, px).
export const SHAPES = ["pill", "cloud", "bubble", "note", "hexagon", "burst", "ribbon"] as const;
export type Shape = (typeof SHAPES)[number];
export const DEFAULT_SHAPE: Shape = "pill";
export const isShape = (v: unknown): v is Shape => typeof v === "string" && (SHAPES as readonly string[]).includes(v);
export const shapeIndex = (s: string | undefined) => Math.max(0, SHAPES.indexOf((s ?? DEFAULT_SHAPE) as Shape));

export const SHAPE_LABEL: Record<Shape, string> = {
  pill: "동글", cloud: "구름", bubble: "말풍선", note: "쪽지", hexagon: "육각", burst: "번쩍", ribbon: "리본",
};

export const BUBBLE_TAIL = 9;

/** 글자 영역(w×h)에 더할 여백: 왼쪽·오른쪽 x, 위 top, 아래 bottom. */
export function shapePad(s: Shape, h: number) {
  switch (s) {
    case "cloud": return { x: 11, top: 6, bottom: 6 };
    case "bubble": return { x: 0, top: 0, bottom: BUBBLE_TAIL };
    case "note": return { x: 3, top: 0, bottom: 0 };
    case "hexagon": return { x: Math.round(h * 0.28), top: 0, bottom: 0 };
    case "burst": return { x: 10, top: 8, bottom: 8 };
    case "ribbon": return { x: Math.round(h * 0.25) + 3, top: 0, bottom: 0 };
    default: return { x: 0, top: 0, bottom: 0 };
  }
}

/** 모양 고르기 버튼에 쓰는 작은 그림(SVG path, 44×30 상자). 모든 조각을 시계 방향으로 그려 겹치면 합쳐진다. */
export function shapePath(s: Shape): string {
  switch (s) {
    case "cloud": {
      const circle = (x: number, y: number, r: number) => `M${x - r} ${y} a${r} ${r} 0 1 1 ${2 * r} 0 a${r} ${r} 0 1 1 ${-2 * r} 0 Z`;
      return [circle(13, 17, 6), circle(20.5, 12, 7.5), circle(29.5, 11.5, 7), circle(35, 17.5, 5.5), "M13 14.5 H33 a5.25 5.25 0 0 1 0 10.5 H13 a5.25 5.25 0 0 1 0 -10.5 Z"].join(" ");
    }
    case "bubble":
      return "M8 3 H36 a6 6 0 0 1 6 6 V17 a6 6 0 0 1 -6 6 H17 L9 29 L11 23 H8 a6 6 0 0 1 -6 -6 V9 a6 6 0 0 1 6 -6 Z";
    case "note":
      return "M4 3 H32 L41 12 V27 H4 Z";
    case "hexagon":
      return "M11 3 H33 L42 15 L33 27 H11 L2 15 Z";
    case "burst": {
      const n = 14;
      let d = "";
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 0.74 : 1;
        d += `${i ? "L" : "M"}${(22 + Math.cos(a) * 20 * r).toFixed(1)} ${(15 + Math.sin(a) * 13 * r).toFixed(1)} `;
      }
      return `${d}Z`;
    }
    case "ribbon":
      return "M2 4 H42 L36 15 L42 26 H2 L8 15 Z";
    default:
      return "M15 4 H29 a11 11 0 0 1 0 22 H15 a11 11 0 0 1 0 -22 Z";
  }
}
