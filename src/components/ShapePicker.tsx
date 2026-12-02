import { SHAPES, SHAPE_LABEL, shapePath, type Shape } from "../map/shapes";
import { mix } from "../map/palette";

/** 아이디어 모양 고르기. color 는 붙일 가지의 색. */
export function ShapeIcon({ shape, color, className = "h-6 w-9" }: { shape: Shape; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 44 30" className={className} aria-hidden>
      <path d={shapePath(shape)} fill={mix(color, "#ffffff", 0.72)} stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}

export default function ShapePicker({ value, onChange, color, disabled = false }: {
  value: Shape; onChange: (s: Shape) => void; color: string; disabled?: boolean;
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-0.5 overflow-x-auto px-1" role="radiogroup" aria-label="아이디어 모양">
      {SHAPES.map(s => {
        const on = value === s;
        return (
          <button key={s} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onChange(s)}
            className={`flex min-w-[42px] flex-1 flex-col items-center gap-0.5 rounded-xl border-2 px-1 pb-1 pt-1.5 transition disabled:opacity-40 ${on ? "bg-white" : "border-transparent hover:bg-paper"}`}
            style={on ? { borderColor: color } : undefined}>
            <ShapeIcon shape={s} color={on ? color : "#A9B0BC"} className="h-[22px] w-[33px]" />
            <span className={`text-[11px] leading-none ${on ? "font-extrabold text-ink" : "font-semibold text-ink-3"}`}>{SHAPE_LABEL[s]}</span>
          </button>
        );
      })}
    </div>
  );
}
