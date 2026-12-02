import { ChevronRight, GitBranchPlus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Node } from "../lib/classroom";
import { colorOf, mix } from "../map/palette";
import { REACTIONS, REACTION_META, type Reaction } from "../map/reactions";
import { isShape, SHAPE_LABEL } from "../map/shapes";
import { ReactionIcon } from "./bits";
import IconGlyph from "./IconGlyph";
import { ShapeIcon } from "./ShapePicker";

const OBJ: Record<Reaction, string> = { clap: "박수를", heart: "하트를", thumb: "따봉을" };

type Props = {
  node: Node; branch: Node | null; parent: Node | null; childCount: number;
  mine: boolean; authorName: string | null;
  myKind: Reaction | undefined; left: number; open: boolean; busy: boolean;
  popped: { kind: Reaction; n: number } | null;
  attach: { ok: boolean; reason: string };
  onVote: (k: Reaction) => void; onClose: () => void; onAttach: () => void;
};

/** 친구(또는 내) 아이디어를 화면 가운데 크게 보여 주는 창. 여기서 지지를 고르거나 그냥 닫는다. */
export default function IdeaPopup({ node, branch, parent, childCount, mine, authorName, myKind, left, open, busy, popped, attach, onVote, onClose, onAttach }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const base = colorOf(branch?.color ?? node.color);
  const shape = isShape(node.shape) ? node.shape : "pill";

  useEffect(() => {
    box.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const who = mine ? "내 의견" : authorName ? `${authorName}의 의견` : "친구의 의견 · 이름은 비밀";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-char/45 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`「${node.text}」 ${who}`} onClick={e => e.stopPropagation()}
        className="pop-in w-full max-w-[440px] overflow-hidden rounded-[32px] bg-white shadow-[0_24px_60px_rgba(46,48,54,0.28)] outline-none">
        <div className="relative px-6 pb-6 pt-5" style={{ background: mix(base, "#ffffff", 0.84) }}>
          <div className="flex items-start gap-2 pr-12">
            <p className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 text-sm font-bold">
              {branch && (
                <span className="inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-white" style={{ background: base }}>
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-white/25"><IconGlyph name={branch.icon} size={13} /></span>
                  {branch.text}
                </span>
              )}
              {parent && parent.id !== branch?.id && (
                <>
                  <ChevronRight size={15} className="text-ink-3" aria-hidden />
                  <span className="max-w-[12em] truncate text-ink-2">{parent.text}</span>
                </>
              )}
            </p>
          </div>
          <button onClick={onClose} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white/70 text-ink-2 hover:bg-white" aria-label="닫기">
            <X size={20} />
          </button>
          <p className="mt-5 break-keep text-[28px] font-black leading-[1.25] tracking-[-0.02em] text-ink">{node.text}</p>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-ink-2">
            <span className="inline-flex items-center gap-1" title={`${SHAPE_LABEL[shape]} 모양`}>
              <ShapeIcon shape={shape} color={base} className="h-[18px] w-[27px]" />
              {who}
            </span>
            {childCount > 0 && <span className="text-ink-3">· 붙은 가지 {childCount}개</span>}
          </p>
        </div>

        <div className="p-5">
          {mine ? (
            <div className="rounded-3xl bg-paper px-4 pb-4 pt-3.5 text-center" aria-live="polite">
              <p className="text-sm font-bold text-ink-3">지금까지 받은 지지</p>
              <p className="mt-0.5 font-black leading-none tracking-[-0.03em]">
                <span key={node.votes} className={`tnum inline-block text-[56px] ${node.votes ? "react-pop" : ""}`}>{node.votes}</span>
                <span className="ml-1 text-xl text-ink-2">개</span>
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {REACTIONS.map(k => (
                  <span key={k} className="flex items-center justify-center gap-1.5 rounded-2xl bg-white py-2 font-extrabold">
                    <ReactionIcon kind={k} className="h-6 w-6" />
                    <span className="tnum">{node.reactions[k]}</span>
                  </span>
                ))}
              </div>
              <p className="mt-3 break-keep text-[13px] text-ink-3">친구가 지지를 보내면 여기 숫자가 바로 늘어나요.</p>
            </div>
          ) : (
            <>
              <p className="text-center text-lg font-extrabold">이 의견을 지지할까요?</p>
              <div className="mt-3 grid grid-cols-3 gap-2.5" role="group" aria-label="지지 보내기">
                {REACTIONS.map(k => {
                  const m = REACTION_META[k], on = myKind === k;
                  return (
                    <button key={k} onClick={() => onVote(k)} disabled={busy || !open || (!myKind && left === 0)} aria-pressed={on}
                      aria-label={`${m.label} 보내기${on ? " (보냄, 다시 누르면 취소)" : ""}`}
                      className="flex h-[96px] flex-col items-center justify-center gap-1 rounded-3xl border-2 font-extrabold transition active:scale-95 disabled:opacity-40"
                      style={on ? { background: m.soft, borderColor: m.color, color: m.ink } : { background: "#fff", borderColor: "var(--color-line)", color: "var(--color-ink-2)" }}>
                      <span key={popped?.kind === k ? popped.n : 0} className={popped?.kind === k ? "react-pop" : ""}><ReactionIcon kind={k} className="h-10 w-10" /></span>
                      <span className="flex items-center gap-1">{m.label}<span className="tnum text-sm font-bold opacity-70">{node.reactions[k]}</span></span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 break-keep text-center text-[13px] text-ink-3">
                {!open ? "지금은 지지를 보낼 수 없어요."
                  : myKind ? `${OBJ[myKind]} 보냈어요. 다시 누르면 취소, 다른 것을 누르면 바뀌어요.`
                  : left === 0 ? "지지를 모두 썼어요. 보낸 지지를 돌려받으면 다시 쓸 수 있어요."
                  : `남은 지지 ${left}개 · 마음에 들면 하나를 골라요.`}
              </p>
            </>
          )}

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {attach.ok && (
              <button onClick={onAttach} className="flex h-13 w-full items-center justify-center gap-1.5 rounded-2xl border-2 font-bold sm:flex-1" style={{ borderColor: base, color: mix(base, "#2B2D33", 0.35) }}>
                <GitBranchPlus size={18} aria-hidden /> 여기에 가지 붙이기
              </button>
            )}
            <button onClick={onClose} className="h-13 w-full rounded-2xl bg-char font-bold text-white sm:flex-1">
              {mine || myKind ? "닫기" : "지지 안 하고 닫기"}
            </button>
          </div>
          {!attach.ok && attach.reason && <p className="mt-2 break-keep text-center text-[13px] text-ink-3">{attach.reason}</p>}
        </div>
      </div>
    </div>
  );
}
