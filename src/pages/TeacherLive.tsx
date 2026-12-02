import { ArrowLeft, Crown, Download, Expand, Eye, EyeOff, Lock, Maximize, Minus, Pause, Pencil, Play, Plus, RotateCcw, Square, Trash2, Trophy, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Credit, Gaji, Qr, ReactionCounts, joinUrl, spacedCode } from "../components/bits";
import Ceremony from "../components/Ceremony";
import { BranchPanel, SettingsPanel, StatsPanel } from "../components/TeacherPanels";
import { STATUS_LABEL, activeBranchOf, awardsOf, useClassroom, withAuthors, type ClassInfo } from "../lib/classroom";
import MindMap, { type MindMapHandle } from "../map/MindMap";
import { colorOf } from "../map/palette";

type Tab = "stats" | "branches" | "settings";
const STATUS_BTNS: { s: ClassInfo["status"]; label: string; Icon: typeof Play }[] = [
  { s: "open", label: "진행", Icon: Play }, { s: "paused", label: "일시정지", Icon: Pause }, { s: "locked", label: "잠금", Icon: Lock },
];

export default function TeacherLive() {
  const { id = "" } = useParams();
  const room = useClassroom("teacher", id);
  const { cls, nodes, people } = room;
  const map = useRef<MindMapHandle>(null);
  const [tab, setTab] = useState<Tab>("stats");
  const [selected, setSelected] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [bigQr, setBigQr] = useState(false);
  const [autoFit, setAutoFit] = useState(true);
  const [ceremony, setCeremony] = useState(false);
  const [toasts, setToasts] = useState<{ key: number; text: string; who: string }[]>([]);
  const [activeBranch, setActiveBranch] = useState<number | null>(null);
  // 익명 반에서 선생님이 작성자 이름을 잠깐 펼쳐 보는 스위치(화면을 띄워 둘 때를 생각해 처음에는 꺼 둔다).
  const [reveal, setReveal] = useState(false);

  const act = useCallback((path: string, method: string, body?: unknown) => room.act(path.replace("{id}", id), method, body), [room.act, id]);
  const awards = useMemo(() => awardsOf(nodes, people), [nodes, people]);
  const ended = cls?.status === "ended";
  const anonymous = !!cls?.anonymous;
  const showNames = !anonymous || reveal;
  const mapNodes = useMemo(() => withAuthors(nodes, people, showNames), [nodes, people, showNames]);

  // 인기 아이디어(지지 5개) 축하 알림
  const votesSeen = useRef<Map<number, number> | null>(null);
  useEffect(() => {
    if (!cls) return;
    const prev = votesSeen.current;
    const next = new Map(nodes.map(n => [n.id, n.votes]));
    if (prev) for (const n of nodes) {
      if (n.votes >= 5 && (prev.get(n.id) ?? 0) < 5 && n.authorId != null) {
        const key = Date.now() + n.id;
        const who = people.find(p => p.id === n.authorId)?.name ?? "";
        setToasts(t => [...t.slice(-2), { key, text: n.text, who }]);
        window.setTimeout(() => setToasts(t => t.filter(x => x.key !== key)), 4500);
      }
    }
    votesSeen.current = next;
  }, [nodes, people, cls]);

  // 시상식: 이 화면을 연 뒤에 버튼을 눌렀을 때만
  const ceremonySeen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!cls) return;
    if (ceremonySeen.current === undefined) { ceremonySeen.current = cls.ceremonyAt; return; }
    if (cls.ceremonyAt && cls.ceremonyAt !== ceremonySeen.current) { ceremonySeen.current = cls.ceremonyAt; setCeremony(true); }
  }, [cls]);

  // 활발한 가지
  useEffect(() => {
    const calc = () => setActiveBranch(activeBranchOf(nodes, room.seenAt, Date.now()));
    calc();
    const t = window.setInterval(calc, 4000);
    return () => clearInterval(t);
  }, [nodes, room.seenAt]);

  useEffect(() => { if (selected !== null && selected !== 0 && !room.nodes.find(n => n.id === selected)) setSelected(null); }, [room.nodes, selected]);

  if (room.error && !cls) {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper p-6 text-center">
        <div>
          <p className="text-xl font-bold">{room.error.message}</p>
          <p className="mt-2 text-ink-2">다른 기기에서 만든 반이라면 반 기록 화면에서 선생님 코드를 불러와 주세요.</p>
          <Link to="/teacher" className="mt-6 inline-block rounded-2xl bg-char px-6 py-3 font-bold text-white">반 기록으로</Link>
        </div>
      </main>
    );
  }

  const sel = selected === null ? null : selected === 0 ? "root" : nodes.find(n => n.id === selected) ?? null;
  const selNode = sel && sel !== "root" ? sel : null;
  const author = selNode ? people.find(p => p.id === selNode.authorId) : null;
  const under = selNode ? nodes.filter(n => n.parentId === selNode.id || (selNode.depth === 1 && n.branchId === selNode.id && n.depth > 1)).length : 0;

  const exportPng = () => {
    if (!cls) return;
    const d = new Date(cls.endedAt ?? Date.now());
    const url = map.current?.exportPNG(`${cls.name} · ${cls.topic}`, `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 · 학생 ${people.length}명 · 아이디어 ${nodes.filter(n => n.depth > 1).length}개`);
    if (!url) return;
    const bin = atob(url.split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const href = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = `${cls.name}-${cls.topic}.png`.replace(/[\\/:*?"<>|]/g, "");
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  };

  const setStatus = (s: ClassInfo["status"]) => act(`/api/classes/{id}`, "PATCH", { status: s }).catch(e => alert(e.message));
  const saveEdit = async () => {
    if (!editing?.trim() || !sel) return;
    try {
      if (sel === "root") await act(`/api/classes/{id}`, "PATCH", { topic: editing });
      else await act(`/api/classes/{id}/nodes/${sel.id}`, "PATCH", { text: editing });
      setEditing(null);
    } catch (e) { alert((e as Error).message); }
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-white lg:flex-row">
      <section className="relative min-h-[58vh] flex-1">
        <MindMap ref={map} topic={cls?.topic ?? ""} nodes={mapNodes} selectedId={selected} activeBranch={activeBranch} autoFit={autoFit}
          onSelect={id => { setSelected(id); setEditing(null); }} onInteract={() => setAutoFit(false)} className="absolute inset-0" />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start gap-3 p-4">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/90 py-1.5 pl-1.5 pr-4 shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur">
            <Link to="/teacher" className="grid h-10 w-10 place-items-center rounded-full hover:bg-paper" aria-label="반 기록으로"><ArrowLeft size={20} /></Link>
            <Gaji className="-ml-1 h-9 w-9" />
            <span className="text-lg font-extrabold tracking-[-0.01em]">{cls?.name ?? "불러오는 중…"}</span>
            {cls && <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${cls.status === "open" ? "bg-[#E3F8F1] text-[#0E7C62]" : cls.status === "ended" ? "bg-paper text-ink-2" : "bg-[#FFF1D6] text-[#9A6200]"}`}>{STATUS_LABEL[cls.status]}</span>}
          </div>
          {anonymous && (
            <button onClick={() => setReveal(r => !r)} aria-pressed={reveal}
              className={`pointer-events-auto flex h-[52px] items-center gap-2 rounded-full px-4 text-sm font-bold shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur ${reveal ? "bg-gaji text-white" : "bg-white/90 text-ink-2 hover:text-ink"}`}>
              {reveal ? <Eye size={17} aria-hidden /> : <EyeOff size={17} aria-hidden />}
              {reveal ? "이름 보는 중 · 숨기기" : "익명 · 이름 보기"}
            </button>
          )}
          {cls && !ended && (
            <div className="pointer-events-auto ml-auto flex rounded-full bg-white/90 p-1 shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur" role="radiogroup" aria-label="수업 상태">
              {STATUS_BTNS.map(({ s, label, Icon }) => (
                <button key={s} role="radio" aria-checked={cls.status === s} onClick={() => setStatus(s)}
                  className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold ${cls.status === s ? "bg-char text-white" : "text-ink-2 hover:bg-paper"}`}>
                  <Icon size={15} aria-hidden /> {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {toasts.map((t, i) => (
          <div key={t.key} className="toast-in absolute left-1/2 z-20 flex items-center gap-3 rounded-full bg-char py-2.5 pl-2.5 pr-5 text-white shadow-lg" style={{ top: 76 + i * 58 }} role="status">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#FFC61A] text-char"><Crown size={18} strokeWidth={2.6} aria-hidden /></span>
            <span className="font-semibold">인기 아이디어! 「{t.text}」{t.who && showNames && <span className="text-white/70"> · {t.who}</span>}</span>
          </div>
        ))}

        <div className="absolute bottom-4 left-4 flex flex-col gap-1 rounded-2xl bg-white/90 p-1 shadow-[0_2px_14px_rgba(46,48,54,0.1)] backdrop-blur">
          <button onClick={() => map.current?.zoomBy(1.3)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-paper" aria-label="크게 보기"><Plus size={20} /></button>
          <button onClick={() => map.current?.zoomBy(1 / 1.3)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-paper" aria-label="작게 보기"><Minus size={20} /></button>
          <button onClick={() => { map.current?.fitAll(); setAutoFit(true); }} className={`grid h-11 w-11 place-items-center rounded-xl ${autoFit ? "bg-char text-white" : "hover:bg-paper"}`} aria-label="전체 보기(새 아이디어가 붙으면 자동으로 맞춤)" aria-pressed={autoFit}><Maximize size={18} /></button>
        </div>

        {sel && (
          <div className="pop-in absolute bottom-4 left-1/2 z-10 w-[min(560px,calc(100%-7rem))] -translate-x-1/2 rounded-3xl bg-white p-4 shadow-[0_8px_30px_rgba(46,48,54,0.16)]">
            {editing !== null ? (
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); saveEdit(); }}>
                <input autoFocus value={editing} maxLength={sel === "root" ? 40 : 30} onChange={e => setEditing(e.target.value)} aria-label="내용 고치기" className="h-11 min-w-0 flex-1 rounded-xl px-3 text-[16px]" />
                <button className="h-11 rounded-xl bg-char px-4 font-bold text-white">저장</button>
                <button type="button" onClick={() => setEditing(null)} className="h-11 rounded-xl px-3 font-semibold text-ink-2 hover:bg-paper">취소</button>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: sel === "root" ? "#2E3036" : colorOf(nodes.find(n => n.id === (sel.branchId ?? sel.id))?.color ?? sel.color) }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-extrabold">{sel === "root" ? cls?.topic : sel.text}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
                    {sel === "root" ? "대주제" : sel.depth === 1 ? `소주제 · 아이디어 ${under}개` : `${!showNames ? "작성자 숨김" : author ? `${author.name} (${author.studentNo})` : "학생"} · 지지 ${sel.votes}개`}
                    {sel !== "root" && sel.depth > 1 && <ReactionCounts reactions={sel.reactions} className="text-ink-2" />}
                  </p>
                </div>
                {!ended && (
                  <>
                    <button onClick={() => setEditing(sel === "root" ? cls?.topic ?? "" : sel.text)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper" aria-label="고치기"><Pencil size={18} /></button>
                    {sel !== "root" && (
                      <button onClick={() => { if (confirm(`「${sel.text}」을(를) 지울까요?${under ? ` 아래 아이디어 ${under}개도 함께 지워져요.` : ""}`)) act(`/api/classes/{id}/nodes/${sel.id}`, "DELETE").then(() => setSelected(null)).catch(e => alert(e.message)); }}
                        className="grid h-11 w-11 place-items-center rounded-full text-ink-2 hover:bg-paper hover:text-danger" aria-label="지우기"><Trash2 size={18} /></button>
                    )}
                  </>
                )}
                <button onClick={() => setSelected(null)} className="grid h-11 w-11 place-items-center rounded-full text-ink-3 hover:bg-paper" aria-label="선택 닫기"><X size={18} /></button>
              </div>
            )}
          </div>
        )}

        {cls?.status === "paused" && <p className="pointer-events-none absolute inset-x-0 top-20 mx-auto w-fit rounded-full bg-[#FFF1D6] px-4 py-1.5 text-sm font-bold text-[#9A6200]">일시정지 중 · 학생 화면이 멈춰 있어요</p>}
      </section>

      <aside className="flex max-h-[42vh] flex-col border-line bg-white lg:max-h-none lg:w-[380px] lg:border-l">
        <div className="flex-1 overflow-y-auto">
          {cls && !ended && (
            <div className="flex items-center gap-4 border-b border-line p-5">
              <button onClick={() => setBigQr(true)} className="relative shrink-0 rounded-2xl border border-line p-1.5 hover:border-char" aria-label="QR 코드 크게 보기">
                <Qr text={joinUrl(cls.code)} className="h-[104px] w-[104px]" />
                <span className="absolute -right-2 -bottom-2 grid h-8 w-8 place-items-center rounded-full bg-char text-white"><Expand size={14} aria-hidden /></span>
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink-3">반 코드</p>
                <p className="font-display text-[2.6rem] leading-none tracking-[0.04em]">{spacedCode(cls.code)}</p>
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ink-2">
                  <Users size={15} aria-hidden /> {people.length}/30명 들어옴
                  <span className="ml-1 inline-flex items-center gap-1 text-[#0E7C62]"><span className="h-2 w-2 rounded-full bg-[#17C29B]" />{room.online}명 접속 중</span>
                </p>
              </div>
            </div>
          )}
          {cls && ended && (
            <div className="border-b border-line p-5">
              <p className="text-sm font-bold text-ink-3">저장된 기록</p>
              <p className="mt-1 text-xl font-extrabold">{cls.topic}</p>
              <p className="mt-1 text-sm text-ink-2">학생 {people.length}명 · 아이디어 {nodes.filter(n => n.depth > 1).length}개</p>
              <button onClick={() => { if (confirm("이 반을 다시 열까요? 학생들이 다시 들어와 이어서 붙일 수 있어요.")) setStatus("open"); }}
                className="mt-3 flex h-10 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-bold hover:border-char">
                <RotateCcw size={15} aria-hidden /> 다시 열기
              </button>
            </div>
          )}

          <div className="sticky top-0 z-[1] flex gap-1 border-b border-line bg-white px-3 pt-2" role="tablist">
            {([["stats", "현황"], ["branches", "가지 편집"], ["settings", "설정"]] as [Tab, string][]).filter(([t]) => !ended || t === "stats").map(([t, label]) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`h-11 border-b-[3px] px-3 font-bold ${tab === t ? "border-char text-char" : "border-transparent text-ink-3 hover:text-ink"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="p-5">
            {cls && (tab === "stats" || ended) && <StatsPanel awards={awards} nodes={nodes} people={people} activeBranch={activeBranch} showNames={showNames} />}
            {cls && tab === "branches" && !ended && <BranchPanel cls={cls} nodes={nodes} act={act} />}
            {cls && tab === "settings" && !ended && <SettingsPanel cls={cls} act={act} />}
          </div>
          <Credit className="px-5 pb-5 text-xs" />
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-line p-3">
          <button onClick={() => (ended ? setCeremony(true) : act(`/api/classes/{id}`, "PATCH", { ceremony: true }).catch(e => alert(e.message)))}
            className="flex h-14 flex-col items-center justify-center rounded-2xl bg-[#FFB71A] text-sm font-extrabold text-char">
            <Trophy size={18} aria-hidden /> 시상식
          </button>
          <button onClick={exportPng} className="flex h-14 flex-col items-center justify-center rounded-2xl bg-paper text-sm font-bold hover:bg-line">
            <Download size={18} aria-hidden /> 그림 저장
          </button>
          {!ended ? (
            <button onClick={() => { if (confirm("수업을 끝내고 결과를 저장할까요? 학생 화면은 보기만 할 수 있어요.")) setStatus("ended"); }}
              className="flex h-14 flex-col items-center justify-center rounded-2xl bg-char text-sm font-bold text-white">
              <Square size={16} aria-hidden /> 끝내고 저장
            </button>
          ) : (
            <Link to="/teacher" className="flex h-14 flex-col items-center justify-center rounded-2xl bg-char text-sm font-bold text-white">
              <ArrowLeft size={18} aria-hidden /> 반 기록
            </Link>
          )}
        </div>
      </aside>

      {bigQr && cls && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6" role="dialog" aria-modal="true" aria-label="입장 QR 코드">
          <button onClick={() => setBigQr(false)} className="absolute right-5 top-5 grid h-12 w-12 place-items-center rounded-full bg-paper" aria-label="닫기"><X size={22} /></button>
          <p className="text-2xl font-extrabold">{cls.name} · {cls.topic}</p>
          <Qr text={joinUrl(cls.code)} className="h-[min(56vh,56vw)] w-[min(56vh,56vw)]" />
          <p className="font-display text-7xl tracking-[0.06em]">{spacedCode(cls.code)}</p>
          <p className="text-lg text-ink-2">휴대폰 카메라로 찍거나, 처음 화면에서 숫자 6자리를 넣어요 · {location.host}</p>
        </div>
      )}
      {ceremony && cls && <Ceremony awards={awards} className={`${cls.name} · ${cls.topic}`} onClose={() => setCeremony(false)} anonymous={anonymous} />}
    </main>
  );
}
