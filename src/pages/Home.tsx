import { ArrowLeft, Backpack, ChevronRight, Presentation } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Credit, Gaji, Wordmark } from "../components/bits";
import type { MapNode } from "../map/engine";
import { REACTIONS } from "../map/reactions";
import MindMap from "../map/MindMap";
import type { Shape } from "../map/shapes";

const NONE = { clap: 0, heart: 0, thumb: 0 };
const BR = (id: number, text: string, color: number, icon: string): MapNode => ({ id, parentId: null, branchId: id, depth: 1, text, color, icon, authorId: null, votes: 0, reactions: NONE });
const LF = (id: number, parentId: number, branchId: number, depth: number, text: string, shape: Shape, votes = 0): MapNode =>
  ({ id, parentId, branchId, depth, text, color: 0, icon: "", authorId: 1, votes, reactions: { clap: 0, heart: votes, thumb: 0 }, shape });

const START: MapNode[] = [
  BR(1, "물 아끼기", 2, "Droplets"), BR(2, "숲 지키기", 1, "TreePine"), BR(3, "에너지", 3, "Zap"),
  BR(4, "쓰레기 줄이기", 0, "Recycle"), BR(5, "동물 친구", 4, "Heart"),
  LF(11, 1, 1, 2, "양치컵 쓰기", "bubble", 2), LF(12, 2, 2, 2, "나무 심기", "cloud"), LF(13, 4, 4, 2, "분리배출", "hexagon"),
];
const LATER: MapNode[] = [
  LF(14, 3, 3, 2, "불 끄고 나가기", "burst"), LF(15, 11, 1, 3, "샤워 5분", "pill"), LF(16, 5, 5, 2, "새 모이통", "note"),
  LF(17, 13, 4, 3, "우유갑 펴서 버리기", "ribbon"), LF(18, 2, 2, 2, "종이 아껴 쓰기", "note"), LF(19, 4, 4, 2, "장바구니", "cloud"),
  LF(20, 14, 3, 3, "계단 이용하기", "bubble"), LF(21, 12, 2, 3, "학교 화단 가꾸기", "burst"),
];

export default function Home() {
  const [code, setCode] = useState("");
  const [student, setStudent] = useState(false);
  const [nodes, setNodes] = useState(START);
  const navigate = useNavigate();

  useEffect(() => {
    let i = 0;
    const id = window.setInterval(() => {
      setNodes(prev => {
        if (i < LATER.length) return [...prev, LATER[i++]];
        const leaves = prev.filter(n => n.depth > 1);
        const pick = leaves[Math.floor(Math.random() * leaves.length)];
        const kind = REACTIONS[Math.floor(Math.random() * 3)];
        return prev.map(n => (n.id === pick.id ? { ...n, votes: n.votes + 1, reactions: { ...n.reactions, [kind]: n.reactions[kind] + 1 } } : n));
      });
    }, 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <main className="flex min-h-dvh flex-col bg-white lg:h-dvh lg:flex-row">
      <section className="relative h-[46vh] min-h-[320px] flex-1 lg:h-auto">
        <MindMap topic="지구를 지키는 방법" nodes={nodes} autoFit className="absolute inset-0" label="예시 마인드맵: 지구를 지키는 방법" />
        <p className="pointer-events-none absolute bottom-4 left-5 rounded-full bg-white/85 px-3 py-1 text-sm font-semibold text-ink-3">
          예시 화면 · 친구들이 아이디어를 붙이면 이렇게 자라요
        </p>
      </section>

      <section className="flex flex-col justify-center gap-8 border-line px-7 py-10 lg:w-[460px] lg:border-l lg:px-10">
        <div>
          <div className="flex items-end gap-3">
            <Gaji big className="gaji-bob h-24 w-24 shrink-0 drop-shadow-[0_8px_14px_rgba(107,47,160,0.25)]" />
            <h1><Wordmark mark={false} className="pb-2 text-[2.5rem] text-char" /></h1>
          </div>
          <p className="mt-4 text-lg leading-relaxed text-ink-2">
            선생님이 반을 열면, 친구들이 각자 기기에서 아이디어를 붙이고 서로 지지를 보내며 함께 마인드맵을 키워요.
          </p>
        </div>

        {!student ? (
          <div className="flex flex-col gap-3">
            <button onClick={() => setStudent(true)} className="group flex items-center gap-4 rounded-[24px] bg-char px-5 py-5 text-left text-white transition hover:bg-black">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/12"><Backpack size={28} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-extrabold">학생 접속</span>
                <span className="block text-[15px] text-white/70">반 코드 6자리로 들어가요</span>
              </span>
              <ChevronRight className="shrink-0 transition group-hover:translate-x-1" aria-hidden />
            </button>
            <Link to="/teacher" className="group flex items-center gap-4 rounded-[24px] border-2 border-line px-5 py-5 transition hover:border-gaji">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gaji-soft text-gaji"><Presentation size={28} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-extrabold">교사 접속</span>
                <span className="block text-[15px] text-ink-3">비밀번호로 반을 열고 관리해요</span>
              </span>
              <ChevronRight className="shrink-0 text-ink-3 transition group-hover:translate-x-1" aria-hidden />
            </Link>
          </div>
        ) : (
          <form
            className="pop-in flex flex-col gap-3"
            onSubmit={e => { e.preventDefault(); if (code.length === 6) navigate(`/c/${code}`); }}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="code" className="text-lg font-extrabold">학생 접속 · 반 코드</label>
              <button type="button" onClick={() => setStudent(false)} className="flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-2 hover:bg-paper">
                <ArrowLeft size={16} aria-hidden /> 뒤로
              </button>
            </div>
            <input
              id="code"
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="선생님 화면의 숫자 6자리"
              className="h-16 rounded-2xl border-2 border-line px-5 font-display text-3xl tracking-[0.25em] placeholder:font-sans placeholder:text-base placeholder:font-medium placeholder:tracking-normal focus:border-char focus-visible:outline-none"
            />
            <button disabled={code.length !== 6} className="h-14 rounded-2xl bg-char text-lg font-bold text-white transition disabled:opacity-35">
              입장하기
            </button>
            <p className="text-sm text-ink-3">QR 코드를 찍었다면 바로 입장 화면이 열려요.</p>
          </form>
        )}

        <Credit className="border-t border-line pt-5 text-sm" />
      </section>
    </main>
  );
}
