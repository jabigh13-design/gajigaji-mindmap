import { ArrowLeft, Coffee, Heart, Lightbulb, Lock, Send, Trophy, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Credit, Gaji, KingList, ReactionCounts, ReactionStack, Wordmark } from "../components/bits";
import Ceremony from "../components/Ceremony";
import IdeaPopup from "../components/IdeaPopup";
import ShapePicker, { ShapeIcon } from "../components/ShapePicker";
import IconGlyph from "../components/IconGlyph";
import { api, ApiError } from "../lib/api";
import { activeBranchOf, awardsOf, saveStudentSession, studentSession, useClassroom, withAuthors } from "../lib/classroom";
import MindMap, { type MindMapHandle } from "../map/MindMap";
import { colorOf } from "../map/palette";
import { type Reaction } from "../map/reactions";
import { DEFAULT_SHAPE, isShape, type Shape } from "../map/shapes";

const MAX_DEPTH = 4; // 서버와 같다: 대주제 > 가지 > 아이디어 > 아이디어 > 아이디어

type JoinInfo = { id: string; name: string; topic: string; status: string; count: number; max: number; ideaLimit: number; voteLimit: number; anonymous: boolean };

// 토스트 문장용 조사: 박수를/하트를/따봉을, 박수로/하트로/따봉으로
const OBJ: Record<Reaction, string> = { clap: "박수를", heart: "하트를", thumb: "따봉을" };
const TO: Record<Reaction, string> = { clap: "박수로", heart: "하트로", thumb: "따봉으로" };

function JoinForm({ code, onJoined }: { code: string; onJoined: (token: string, classId: string) => void }) {
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [no, setNo] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<JoinInfo>(`/api/join/${code}`).then(setInfo).catch(e => setLoadErr(e.message)); }, [code]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!no.trim() || !name.trim()) { setErr("학번과 이름을 모두 적어 주세요."); return; }
    setBusy(true);
    try {
      const r = await api<{ token: string; classId: string }>(`/api/join/${code}`, { method: "POST", body: JSON.stringify({ studentNo: no, name }) });
      onJoined(r.token, r.classId);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <main className="flex min-h-dvh flex-col bg-paper px-5 py-6">
      <header className="flex items-center gap-2">
        <Link to="/" className="grid h-11 w-11 place-items-center rounded-full bg-white" aria-label="처음 화면으로"><ArrowLeft size={20} /></Link>
        <Wordmark className="text-xl text-char" />
      </header>
      <div className="mx-auto mt-14 w-full max-w-md">
        {loadErr ? (
          <div className="rounded-[28px] bg-white p-7 text-center">
            <p className="text-lg font-bold">{loadErr}</p>
            <Link to="/" className="mt-5 inline-block rounded-2xl bg-char px-6 py-3 font-bold text-white">반 코드 다시 넣기</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-[28px] bg-white p-7 pt-3">
            <Gaji big className="gaji-bob -mt-14 ml-auto h-24 w-24 drop-shadow-[0_8px_14px_rgba(107,47,160,0.22)]" />
            <p className="-mt-6 text-sm font-bold text-ink-3">{info ? `${info.name} · ${info.count}/${info.max}명 들어옴` : "반을 찾는 중…"}</p>
            <h1 className="mt-1 text-[1.7rem] font-black leading-tight tracking-[-0.02em]">{info?.topic ?? " "}</h1>
            <p className="mt-2 text-ink-2">학번과 이름만 적으면 바로 들어가요.</p>
            <label htmlFor="sno" className="mt-6 block text-sm font-bold">학번 *</label>
            <input id="sno" inputMode="numeric" autoComplete="off" value={no} maxLength={10} onChange={e => setNo(e.target.value.replace(/\s/g, ""))} placeholder="예: 10315"
              className="mt-1.5 h-14 w-full rounded-2xl px-4 text-xl font-bold" />
            <label htmlFor="sname" className="mt-4 block text-sm font-bold">이름 *</label>
            <input id="sname" autoComplete="off" value={name} maxLength={12} onChange={e => setName(e.target.value)} placeholder="예: 김민지"
              className="mt-1.5 h-14 w-full rounded-2xl px-4 text-xl font-bold" />
            {info && (
              <div className="mt-6 break-keep rounded-2xl bg-gaji-soft px-4 py-3.5 text-[15px] leading-relaxed">
                <p className="font-extrabold text-gaji">들어가기 전에 꼭 읽어요</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-ink-2 marker:text-gaji">
                  <li>아이디어는 한 사람당 <b className="text-ink">{info.ideaLimit}개</b>까지만 올릴 수 있어요.</li>
                  <li>올린 아이디어는 친구들이 모두 보고 <span className="whitespace-nowrap">박수·하트·따봉</span>으로 지지를 보내요.</li>
                  <li>{info.anonymous ? <>이 반은 <b className="text-ink">익명</b>이에요. 친구들에게 내 이름은 보이지 않아요(선생님은 볼 수 있어요).</> : <>이 반은 아이디어에 <b className="text-ink">내 이름</b>이 함께 보여요.</>}</li>
                  <li>한 번 더 생각하고, 신중하게 올려 주세요.</li>
                </ul>
              </div>
            )}
            {err && <p className="mt-3 font-semibold text-danger" role="alert">{err}</p>}
            <button disabled={busy || !info} className="mt-6 h-14 w-full rounded-2xl bg-char text-lg font-bold text-white disabled:opacity-40">
              {busy ? "들어가는 중…" : "입장하기"}
            </button>
          </form>
        )}
        <Credit className="mt-6 text-center text-sm" />
      </div>
    </main>
  );
}

export default function Student() {
  const { code = "" } = useParams();
  const [session, setSession] = useState(() => studentSession(code));
  if (!session) return <JoinForm code={code} onJoined={(token, classId) => { const s = { token, classId }; saveStudentSession(code, s); setSession(s); }} />;
  return <StudentMap code={code} token={session.token} onLost={() => { saveStudentSession(code, null); setSession(null); }} />;
}

const SHAPE_KEY = "gaji.shape";
const savedShape = (): Shape => {
  try { const v = localStorage.getItem(SHAPE_KEY); return isShape(v) ? v : DEFAULT_SHAPE; } catch { return DEFAULT_SHAPE; }
};
const MAX_TEXT = 30;

function StudentMap({ code, token, onLost }: { code: string; token: string; onLost: () => void }) {
  const room = useClassroom("student", token);
  const { cls, nodes, people, me, myVotes } = room;
  const map = useRef<MindMapHandle>(null);
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [shape, setShapeState] = useState<Shape>(savedShape);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; bad?: boolean; cheer?: boolean } | null>(null);
  const [board, setBoard] = useState(false);
  const [mineOpen, setMineOpen] = useState(false);
  const [ceremony, setCeremony] = useState(false);
  const [activeBranch, setActiveBranch] = useState<number | null>(null);
  const [popped, setPopped] = useState<{ kind: Reaction; n: number } | null>(null);
  const [cheer, setCheer] = useState(0);
  const toastTimer = useRef(0);
  const say = (msg: string, bad = false, cheer = false) => { setToast({ msg, bad, cheer }); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(null), 2800); };
  const setShape = (v: Shape) => { setShapeState(v); try { localStorage.setItem(SHAPE_KEY, v); } catch { /* 저장소가 막힌 브라우저 */ } };

  useEffect(() => { if (room.error?.status === 403) onLost(); }, [room.error, onLost]);
  useEffect(() => {
    if (selected !== null && selected !== 0 && !room.nodes.find(n => n.id === selected)) setSelected(null);
    if (viewing !== null && !room.nodes.find(n => n.id === viewing)) setViewing(null);
  }, [room.nodes, selected, viewing]);
  useEffect(() => {
    const calc = () => setActiveBranch(activeBranchOf(nodes, room.seenAt, Date.now()));
    calc();
    const t = window.setInterval(calc, 4000);
    return () => clearInterval(t);
  }, [nodes, room.seenAt]);

  const ceremonySeen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!cls) return;
    if (ceremonySeen.current === undefined) {
      ceremonySeen.current = cls.ceremonyAt;
      if (cls.ceremonyAt && Date.now() - Date.parse(cls.ceremonyAt) < 60000) setCeremony(true);
      return;
    }
    if (cls.ceremonyAt && cls.ceremonyAt !== ceremonySeen.current) { ceremonySeen.current = cls.ceremonyAt; setCeremony(true); }
  }, [cls]);

  // 내 아이디어에 지지가 새로 오면 바로 알려 준다.
  const myNodes = useMemo(() => (me ? nodes.filter(n => n.depth > 1 && n.authorId === me.id) : []), [nodes, me?.id]);
  const myGot = myNodes.reduce((a, n) => a + n.votes, 0);
  const votesSeen = useRef<Map<number, number> | null>(null);
  useEffect(() => {
    if (!me) return;
    const prev = votesSeen.current;
    votesSeen.current = new Map(myNodes.map(n => [n.id, n.votes]));
    if (!prev) return;
    const up = myNodes.find(n => n.votes > (prev.get(n.id) ?? 0));
    if (up) { say(`「${up.text}」에 지지가 왔어요! 지금 ${up.votes}개`, false, true); setCheer(c => c + 1); }
  }, [myNodes]); // eslint-disable-line react-hooks/exhaustive-deps

  const anonymous = !!cls?.anonymous;
  const mapNodes = useMemo(() => withAuthors(nodes, people, !anonymous, me?.id), [nodes, people, anonymous, me?.id]);
  const awards = useMemo(() => awardsOf(nodes, people), [nodes, people]);
  const branches = nodes.filter(n => n.depth === 1);
  const sel = selected === null || selected === 0 ? null : nodes.find(n => n.id === selected) ?? null;
  const view = viewing === null ? null : nodes.find(n => n.id === viewing) ?? null;
  const branchOf = (n: { branchId: number | null; id: number }) => nodes.find(b => b.id === (n.branchId ?? n.id)) ?? null;
  const left = Math.max(0, (cls?.voteLimit ?? 0) - myVotes.size);
  const open = cls?.status === "open";
  const myIdeas = people.find(p => p.id === me?.id)?.ideas ?? 0;
  const ideaLimit = cls?.ideaLimit ?? 0;
  const ideasLeft = Math.max(0, ideaLimit - myIdeas);
  const selColor = sel ? colorOf(branchOf(sel)?.color ?? sel.color) : "#9A5BFF";

  const closeView = useCallback(() => { setViewing(null); setSelected(null); }, []);
  const pick = (id: number | null) => {
    setSelected(id);
    const n = id ? nodes.find(x => x.id === id) : null;
    setViewing(n && n.depth > 1 ? n.id : null);
  };
  const attachTo = (id: number) => {
    setViewing(null);
    setSelected(id);
    window.setTimeout(() => input.current?.focus(), 60);
  };
  const attachState = (n: { depth: number }) =>
    n.depth >= MAX_DEPTH ? { ok: false, reason: "여기서는 더 뻗을 수 없어요. 한 단계 위 아이디어에 붙여 보세요." }
    : !open ? { ok: false, reason: "지금은 가지를 붙일 수 없어요." }
    : ideasLeft === 0 ? { ok: false, reason: "아이디어를 모두 올렸어요." }
    : { ok: true, reason: "" };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sel || !text.trim() || busy) return;
    setBusy(true);
    try {
      const r = await room.act("/api/s/nodes", "POST", { parentId: sel.id, text, shape });
      setText("");
      say(ideasLeft - 1 > 0 ? `아이디어를 붙였어요 · ${ideasLeft - 1}개 남았어요` : "아이디어를 붙였어요 · 이제 다 썼어요");
      if (r.createdId) window.setTimeout(() => map.current?.focusNode(r.createdId!), 350);
    } catch (e) { say(e instanceof ApiError ? e.message : "보내지 못했어요. 다시 눌러 주세요", true); }
    setBusy(false);
  };
  const vote = async (nodeId: number, kind: Reaction) => {
    if (busy) return;
    setBusy(true);
    setPopped(p => ({ kind, n: (p?.n ?? 0) + 1 }));
    try {
      const r = await room.act("/api/s/votes", "POST", { nodeId, kind });
      say(r.voteResult === "removed" ? "지지를 돌려받았어요" : r.voteResult === "changed" ? `${TO[kind]} 바꿨어요` : `${OBJ[kind]} 보냈어요`);
    } catch (e) { say(e instanceof ApiError ? e.message : "보내지 못했어요", true); }
    setBusy(false);
  };

  const footer = (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-2.5">
      <span className={`flex items-center gap-1 text-[13px] font-bold ${ideasLeft === 0 ? "text-ink-3" : "text-gaji"}`}>
        <Lightbulb size={14} aria-hidden /> 남은 아이디어 <span className="tnum">{ideasLeft}/{ideaLimit}</span>
      </span>
      <button onClick={() => setMineOpen(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-gaji-soft pl-2.5 pr-3 text-[13px] font-bold text-gaji" aria-label={`내 의견 ${myNodes.length}개, 받은 지지 ${myGot}개 보기`}>
        <Heart size={14} aria-hidden /> 내 의견 · 지지
        <span key={cheer} className={`tnum inline-block font-black ${cheer ? "react-pop" : ""}`}>{myGot}</span>
      </button>
      <Credit className="ml-auto text-xs" />
    </div>
  );

  return (
    <main className="fixed inset-0 overflow-hidden bg-white">
      <MindMap ref={map} topic={cls?.topic ?? ""} nodes={mapNodes} selectedId={selected} activeBranch={activeBranch}
        onSelect={pick} className="absolute inset-0" />

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-3xl bg-white/90 py-1.5 pl-1.5 pr-4 shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur">
          <Gaji className="h-10 w-10 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-ink-3">{cls?.name ?? "불러오는 중…"}{me ? ` · ${me.name}` : ""}{anonymous ? " · 익명" : ""}</p>
            <p className="truncate font-extrabold leading-snug">{cls?.topic}</p>
          </div>
        </div>
        <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">
          <span className="flex h-11 items-center gap-1.5 rounded-full bg-white/90 pl-2.5 pr-4 font-extrabold shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur" aria-label={`남은 지지 ${left}개`}>
            <ReactionStack className="h-[18px] w-[18px]" />
            <span className="tnum">{left}</span><span className="text-sm font-semibold text-ink-3">/{cls?.voteLimit ?? 0}</span>
          </span>
          <button onClick={() => setBoard(true)} className="grid h-11 w-11 place-items-center rounded-full bg-white/90 shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur" aria-label="2관왕 보드 보기">
            <Trophy size={19} />
          </button>
        </div>
      </header>

      {toast && (
        <p className={`toast-in absolute left-1/2 top-24 z-[60] flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-[22px] px-5 py-2.5 font-bold text-white shadow-lg ${toast.bad ? "bg-[#C2410C]" : toast.cheer ? "bg-gaji" : "bg-char"}`} role="status">
          {toast.cheer && <Heart size={17} fill="currentColor" className="shrink-0" aria-hidden />}
          <span className="break-keep">{toast.msg}</span>
        </p>
      )}

      <section className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl rounded-[28px] bg-white p-4 shadow-[0_-4px_30px_rgba(46,48,54,0.14)]">
          {cls?.status === "ended" ? (
            <>
              <p className="py-1 text-center font-bold text-ink-2">수업이 끝났어요. 함께 만든 마인드맵을 둘러보세요.</p>
              {footer}
            </>
          ) : !sel ? (
            <>
              <p className="break-keep px-1 font-bold">{selected === 0 ? "대주제예요. 아래 가지를 골라 아이디어를 붙여요." : "가지를 골라 아이디어를 붙이거나, 친구 아이디어를 눌러 크게 보세요"}</p>
              <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
                {branches.map(b => (
                  <button key={b.id} onClick={() => { attachTo(b.id); map.current?.focusNode(b.id); }}
                    className="flex h-11 shrink-0 items-center gap-2 rounded-full pl-1.5 pr-4 font-bold text-white" style={{ background: colorOf(b.color) }}>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-white/25"><IconGlyph name={b.icon} size={16} /></span>
                    {b.text}
                  </button>
                ))}
              </div>
              {footer}
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: selColor }} />
                <p className="min-w-0 flex-1 break-keep font-extrabold leading-snug">
                  「{sel.text}」<span className="font-bold text-ink-3">{sel.depth === 1 ? " 가지에 붙이기" : "에 이어 붙이기"}</span>
                </p>
                {sel.depth > 1 && (
                  <button onClick={() => setViewing(sel.id)} className="h-9 shrink-0 rounded-full bg-paper px-3 text-[13px] font-bold text-ink-2">의견 보기</button>
                )}
                <button onClick={() => setSelected(null)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-paper" aria-label="고르기 취소"><X size={18} /></button>
              </div>
              {sel.depth < MAX_DEPTH ? (
                <>
                  <form onSubmit={add} className="mt-2.5 flex gap-2">
                    <input ref={input} value={text} maxLength={MAX_TEXT} onChange={e => setText(e.target.value)} disabled={!open || ideasLeft === 0} aria-label="이어 붙일 아이디어" aria-describedby="idea-hint"
                      placeholder={!open ? "지금은 붙일 수 없어요" : ideasLeft === 0 ? "아이디어를 모두 올렸어요" : "여기에 아이디어를 적어요"} className="h-13 min-w-0 flex-1 rounded-2xl px-4 py-3 text-[16px]" />
                    <button disabled={!open || busy || !text.trim() || ideasLeft === 0} className="flex h-13 shrink-0 items-center gap-1.5 rounded-2xl bg-char px-5 font-bold text-white disabled:opacity-30">
                      <Send size={17} aria-hidden /> 붙이기
                    </button>
                  </form>
                  <div className="mt-2.5">
                    <p className="mb-1 px-1 text-[13px] font-bold text-ink-2">모양 고르기</p>
                    <ShapePicker value={shape} onChange={setShape} color={selColor} disabled={!open || ideasLeft === 0} />
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-3 px-1 text-[13px] leading-snug text-ink-3">
                    <p id="idea-hint" className="break-keep">
                      {ideasLeft === 0 ? "정한 개수를 모두 올렸어요. 이제 친구 아이디어에 지지를 보내 보세요." : `${ideaLimit}개까지 올릴 수 있고 친구들이 보고 지지를 보내요. 한 번 더 생각하고 올려요.`}
                    </p>
                    <span className={`tnum shrink-0 font-bold ${text.length >= MAX_TEXT ? "text-[#C2410C]" : ""}`} aria-label={`${MAX_TEXT}자 중 ${text.length}자`}>{text.length}/{MAX_TEXT}자</span>
                  </div>
                </>
              ) : (
                <p className="mt-3 rounded-2xl bg-paper px-4 py-3 text-sm text-ink-2">여기서는 더 뻗을 수 없어요. 한 단계 위 아이디어를 골라 보세요.</p>
              )}
              {footer}
            </>
          )}
        </div>
      </section>

      {cls?.status === "locked" && (
        <p className="absolute inset-x-0 top-[5.2rem] z-10 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-[#FFF1D6] px-4 py-1.5 text-sm font-bold text-[#9A6200]">
          <Lock size={14} aria-hidden /> 지금은 보기만 할 수 있어요
        </p>
      )}
      {room.error && room.error.status !== 403 && cls && (
        <p className="absolute left-3 top-[5.2rem] z-10 rounded-full bg-paper px-3 py-1 text-xs font-semibold text-ink-2">연결을 다시 잇는 중…</p>
      )}

      {view && (
        <IdeaPopup node={view} branch={branchOf(view)} parent={nodes.find(n => n.id === view.parentId) ?? null}
          childCount={nodes.filter(n => n.parentId === view.id).length}
          mine={!!me && view.authorId === me.id}
          authorName={anonymous ? null : people.find(p => p.id === view.authorId)?.name || null}
          myKind={myVotes.get(view.id)} left={left} open={open} busy={busy} popped={popped}
          attach={attachState(view)} onVote={k => vote(view.id, k)} onClose={closeView} onAttach={() => attachTo(view.id)} />
      )}

      {mineOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-char/40 sm:items-center" onClick={() => setMineOpen(false)}>
          <div className="pop-in flex max-h-[85dvh] w-full max-w-md flex-col rounded-t-[28px] bg-white p-6 sm:rounded-[28px]" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="내 의견">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-black">내 의견 {myNodes.length}개</h2>
                <p className="mt-0.5 text-sm text-ink-3">받은 지지 모두 <b className="tnum text-gaji">{myGot}개</b> · 친구가 보내면 바로 바뀌어요</p>
              </div>
              <button onClick={() => setMineOpen(false)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-paper" aria-label="닫기"><X size={20} /></button>
            </div>
            {myNodes.length === 0 ? (
              <p className="mt-5 rounded-2xl bg-paper px-4 py-4 text-sm text-ink-2">아직 올린 아이디어가 없어요. 가지를 골라 첫 아이디어를 붙여 보세요.</p>
            ) : (
              <ul className="-mx-2 mt-4 flex flex-col gap-1 overflow-y-auto px-2" aria-live="polite">
                {[...myNodes].sort((a, b) => b.votes - a.votes || a.id - b.id).map(n => {
                  const c = colorOf(branchOf(n)?.color ?? n.color);
                  return (
                    <li key={n.id}>
                      <button onClick={() => { setMineOpen(false); setSelected(n.id); setViewing(n.id); map.current?.focusNode(n.id); }}
                        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-paper">
                        <ShapeIcon shape={isShape(n.shape) ? n.shape : DEFAULT_SHAPE} color={c} className="h-[22px] w-[33px] shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{n.text}</span>
                          <span className="block text-xs text-ink-3">{branchOf(n)?.text}{n.votes > 0 ? "" : " · 아직 지지가 없어요"}</span>
                        </span>
                        {n.votes > 0 && <ReactionCounts reactions={n.reactions} className="text-sm text-ink-2" />}
                        <span className="tnum w-10 shrink-0 text-right text-xl font-black" style={{ color: n.votes ? c : "var(--color-ink-3)" }}>{n.votes}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {board && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-char/40 sm:items-center" onClick={() => setBoard(false)}>
          <div className="pop-in w-full max-w-md rounded-t-[28px] bg-white p-6 sm:rounded-[28px]" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="2관왕 보드">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black">실시간 2관왕 보드</h2>
              <button onClick={() => setBoard(false)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper" aria-label="닫기"><X size={20} /></button>
            </div>
            {anonymous && <p className="mt-1 text-sm text-ink-3">익명 반이라 이름 대신 개수만 보여요.</p>}
            <div className="mt-4 flex flex-col gap-5">
              <KingList title="아이디어 왕" icon="idea" people={awards.ideaKings} metric={p => p.ideas} unit="개" empty="첫 아이디어의 주인공이 되어 보세요." anonymous={anonymous} meId={me?.id} />
              <KingList title="공감 왕" icon="heart" people={awards.heartKings} metric={p => p.hearts} unit="개" empty="아직 지지를 받은 친구가 없어요." anonymous={anonymous} meId={me?.id} />
            </div>
            {me && <p className="mt-5 rounded-2xl bg-paper px-4 py-3 text-sm text-ink-2">나는 아이디어 {myIdeas}개 · 지지 {people.find(p => p.id === me.id)?.hearts ?? 0}개를 받았어요.</p>}
          </div>
        </div>
      )}
      {cls?.status === "paused" && (
        <div className="absolute inset-0 z-[55] flex flex-col items-center justify-center bg-white/92 p-8 text-center backdrop-blur-sm">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-char text-white"><Coffee size={34} aria-hidden /></span>
          <p className="mt-6 text-3xl font-black tracking-[-0.02em]">잠깐 멈춤</p>
          <p className="mt-2 text-lg text-ink-2">선생님을 봐 주세요. 곧 다시 이어서 해요.</p>
        </div>
      )}
      {ceremony && cls && <Ceremony awards={awards} className={`${cls.name} · ${cls.topic}`} onClose={() => setCeremony(false)} anonymous={anonymous} meId={me?.id} />}
      <span className="sr-only">반 코드 {code}</span>
    </main>
  );
}
