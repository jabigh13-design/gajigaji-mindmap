import confetti from "canvas-confetti";
import { Crown, Heart, Lightbulb, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Awards } from "../lib/classroom";
import { PALETTE, colorOf } from "../map/palette";

const COLORS = PALETTE.map(p => p.base);

/** anonymous 반이면 이름 대신 개수만 크게 보인다. meId 는 학생 자신(「바로 나예요!」 표시). */
export default function Ceremony({ awards, className, onClose, anonymous = false, meId }: {
  awards: Awards; className: string; onClose: () => void; anonymous?: boolean; meId?: number;
}) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = [1, 2, 3].map(i => window.setTimeout(() => {
      setStep(i);
      if (!reduce) {
        confetti({ particleCount: 90, spread: 75, startVelocity: 48, origin: { x: 0.2 + (i - 1) * 0.3, y: 0.62 }, colors: COLORS, zIndex: 80 });
      }
    }, 450 + (i - 1) * 1100));
    const finale = window.setTimeout(() => {
      if (reduce) return;
      confetti({ particleCount: 140, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors: COLORS, zIndex: 80 });
      confetti({ particleCount: 140, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors: COLORS, zIndex: 80 });
    }, 3900);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { timers.forEach(clearTimeout); clearTimeout(finale); window.removeEventListener("keydown", esc); confetti.reset(); };
  }, [onClose]);

  const idea = awards.ideaKings[0], heart = awards.heartKings[0], best = awards.best;
  const secret = (id: number | null | undefined) => (id != null && id === meId ? "바로 나예요!" : "이름은 비밀이에요");
  const cards = anonymous ? [
    { key: "idea", title: "아이디어 왕", Icon: Lightbulb, tint: "#FFB71A", name: idea ? `아이디어 ${idea.ideas}개` : undefined, sub: idea ? secret(idea.id) : "아직 없어요" },
    { key: "heart", title: "공감 왕", Icon: Heart, tint: "#FF5E9E", name: heart ? `지지 ${heart.hearts}개` : undefined, sub: heart ? secret(heart.id) : "아직 없어요" },
    { key: "best", title: "베스트 아이디어", Icon: Crown, tint: best ? colorOf(best.color) : "#9A5BFF", name: best?.text, sub: best ? `지지 ${best.votes}개${best.authorId === meId ? " · 바로 내 의견!" : ""}` : "아직 없어요" },
  ] : [
    { key: "idea", title: "아이디어 왕", Icon: Lightbulb, tint: "#FFB71A", name: idea?.name, sub: idea ? `아이디어 ${idea.ideas}개` : "아직 없어요" },
    { key: "heart", title: "공감 왕", Icon: Heart, tint: "#FF5E9E", name: heart?.name, sub: heart ? `지지 ${heart.hearts}개` : "아직 없어요" },
    { key: "best", title: "베스트 아이디어", Icon: Crown, tint: best ? colorOf(best.color) : "#9A5BFF", name: best?.text, sub: best ? `${best.author?.name ?? "친구"} · 지지 ${best.votes}개` : "아직 없어요" },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center overflow-y-auto bg-[#2E3036]/92 px-5 py-16 text-white [justify-content:safe_center]" role="dialog" aria-modal="true" aria-label="수업 마무리 시상식">
      <button onClick={onClose} className="fixed right-4 top-4 grid h-12 w-12 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="시상식 닫기">
        <X size={22} />
      </button>
      <p className="text-lg font-semibold text-white/70">{className}</p>
      <h2 className="mt-1 font-display text-5xl md:text-7xl">오늘의 시상식</h2>
      <div className="mt-8 grid w-full max-w-5xl gap-3 md:mt-10 md:grid-cols-3 md:gap-4">
        {cards.map((c, i) => (
          <div key={c.key} className={`rounded-[28px] bg-white p-5 text-[#2B2D33] md:p-6 ${step > i ? "pop-in" : "opacity-0"}`}>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-full text-white" style={{ background: c.tint }}>
                <c.Icon size={24} strokeWidth={2.6} aria-hidden />
              </span>
              <span className="text-lg font-extrabold">{c.title}</span>
            </div>
            <p className="mt-3 break-keep text-2xl font-black md:mt-5 leading-tight tracking-[-0.02em] md:text-[2.1rem]">{c.name ?? "—"}</p>
            <p className="mt-2 font-semibold text-ink-2">{c.sub}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
