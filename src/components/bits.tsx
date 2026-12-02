import { Crown, Heart, Lightbulb } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { Participant } from "../lib/classroom";
import { REACTIONS, REACTION_META, topReactions, type Reaction, type Reactions } from "../map/reactions";

export function Qr({ text, className }: { text: string; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: 480, color: { dark: "#2E3036", light: "#ffffff" } }).then(setSrc).catch(() => setSrc(""));
  }, [text]);
  return src ? <img src={src} alt={`입장 QR 코드: ${text}`} className={className} /> : <div className={className} />;
}

export const joinUrl = (code: string) => `${location.origin}/c/${code}`;

/** 반 코드 6자리를 3자리씩 띄워 읽기 쉽게. */
export const spacedCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

const MEDAL = ["#FFB71A", "#A9B0BC", "#D98B52"];

/** 순위 목록. anonymous 면 이름 대신 개수만 크게 보이고, meId(학생 자신)의 줄에는 「나」 표시가 붙는다. */
export function KingList({ title, icon, people, metric, unit, empty, anonymous = false, meId }: {
  title: string; icon: "idea" | "heart"; people: Participant[]; metric: (p: Participant) => number; unit: string; empty: string;
  anonymous?: boolean; meId?: number;
}) {
  const what = icon === "idea" ? "아이디어" : "지지";
  const Icon = icon === "idea" ? Lightbulb : Heart;
  return (
    <section>
      <h3 className="flex items-center gap-2 text-[15px] font-extrabold tracking-[-0.01em]">
        <span className={`grid h-7 w-7 place-items-center rounded-full ${icon === "idea" ? "bg-[#FFF1D6] text-[#D98A00]" : "bg-[#FFE4EE] text-[#E5357A]"}`}>
          <Icon size={15} strokeWidth={2.6} aria-hidden />
        </span>
        {title}
      </h3>
      {people.length === 0 ? (
        <p className="mt-2 text-sm text-ink-3">{empty}</p>
      ) : (
        <ol className="mt-2 flex flex-col gap-1.5">
          {people.map((p, i) => (
            <li key={p.id} className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${i === 0 ? "bg-paper" : ""}`}>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-black text-white" style={{ background: MEDAL[i] }}>
                {i === 0 ? <Crown size={13} strokeWidth={2.8} aria-label="1등" /> : i + 1}
              </span>
              {anonymous ? (
                <span className="flex min-w-0 flex-1 items-center gap-2 font-extrabold">
                  <span className="tnum">{what} {metric(p)}{unit}</span>
                  {p.id === meId && <span className="rounded-full bg-gaji px-2 py-0.5 text-xs font-bold text-white">나</span>}
                </span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate font-bold">
                    {p.name}
                    <span className="ml-1.5 text-xs font-medium text-ink-3">{p.studentNo}</span>
                    {p.id === meId && <span className="ml-1.5 rounded-full bg-gaji px-2 py-0.5 text-xs font-bold text-white">나</span>}
                  </span>
                  <span className="tnum font-extrabold">{metric(p)}<span className="ml-0.5 text-xs font-semibold text-ink-3">{unit}</span></span>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** 가지가지의 캐릭터(채소 가지). 장식이라 화면 읽기에서는 건너뛴다. */
export function Gaji({ className = "", big = false }: { className?: string; big?: boolean }) {
  return <img src={big ? "/gaji-512.webp" : "/gaji-192.webp"} alt="" aria-hidden draggable={false} className={`select-none object-contain ${className}`} />;
}

export function Wordmark({ className = "", mark = true }: { className?: string; mark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-[0.18em] font-display leading-none ${className}`}>
      {mark && <Gaji className="h-[1.25em] w-[1.25em] -translate-y-[0.06em]" />}
      가지가지
    </span>
  );
}

export const MAKER = "박장정 선생님";

/** 만든이 표시. 화면마다 한 번씩. */
export function Credit({ className = "text-xs" }: { className?: string }) {
  return (
    <p className={`font-semibold text-ink-3 ${className}`}>
      만든이 <span className="text-ink-2">{MAKER}</span>
    </p>
  );
}

/** − 숫자 + 로 고르는 칸. what 은 화면 읽기용 이름(예: "지지 횟수"). */
export function Stepper({ value, onChange, min, max, what, big = false }: {
  value: number; onChange: (v: number) => void; min: number; max: number; what: string; big?: boolean;
}) {
  const btn = `${big ? "h-11 w-11" : "h-10 w-10"} rounded-full text-xl font-bold hover:bg-white disabled:opacity-30`;
  return (
    <div className="flex items-center rounded-full bg-paper p-1">
      <button type="button" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className={btn} aria-label={`${what} 줄이기`}>−</button>
      <span className={`tnum w-12 text-center font-black ${big ? "text-xl" : "text-lg"}`} aria-live="polite" aria-label={`${what} ${value}`}>{value}</span>
      <button type="button" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={btn} aria-label={`${what} 늘리기`}>+</button>
    </div>
  );
}

export function ReactionIcon({ kind, className = "h-5 w-5" }: { kind: Reaction; className?: string }) {
  return <img src={REACTION_META[kind].src} alt="" aria-hidden draggable={false} className={`select-none ${className}`} />;
}

/** 받은 반응을 그림 + 숫자로(많이 받은 것부터). 하나도 없으면 아무것도 그리지 않는다. */
export function ReactionCounts({ reactions, className = "" }: { reactions: Reactions; className?: string }) {
  const kinds = topReactions(reactions);
  if (!kinds.length) return null;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label={kinds.map(k => `${REACTION_META[k].label} ${reactions[k]}`).join(", ")}>
      {kinds.map(k => (
        <span key={k} className="inline-flex items-center gap-0.5 tnum font-bold">
          <ReactionIcon kind={k} className="h-[1.15em] w-[1.15em]" />{reactions[k]}
        </span>
      ))}
    </span>
  );
}

/** 세 반응 그림을 살짝 겹쳐 한 묶음으로(남은 지지 표시 등). */
export function ReactionStack({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <span className="inline-flex items-center" aria-hidden>
      {REACTIONS.map((k, i) => (
        <span key={k} className={`rounded-full bg-white p-[1px] ${i ? "-ml-1.5" : ""}`} style={{ zIndex: 3 - i }}><ReactionIcon kind={k} className={className} /></span>
      ))}
    </span>
  );
}

/** 작성자 이름을 학생에게 보일지 고르는 두 칸 스위치. */
export function NameModeSwitch({ anonymous, onChange, disabled = false }: { anonymous: boolean; onChange: (anonymous: boolean) => void; disabled?: boolean }) {
  const opt = (on: boolean, label: string, value: boolean) => (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => !on && onChange(value)}
      className={`h-10 flex-1 rounded-full px-3 text-sm font-bold whitespace-nowrap transition ${on ? "bg-char text-white" : "text-ink-2 hover:bg-white"}`}>
      {label}
    </button>
  );
  return (
    <div className="flex rounded-full bg-paper p-1" role="radiogroup" aria-label="학생 화면의 작성자 이름">
      {opt(!anonymous, "이름 보이기", false)}
      {opt(anonymous, "익명", true)}
    </div>
  );
}
