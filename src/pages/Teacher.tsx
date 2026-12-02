import { ArrowLeft, KeyRound, LogOut, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Credit, NameModeSwitch, Stepper, Wordmark } from "../components/bits";
import { PasswordDialog, logout } from "../components/TeacherGate";
import IconGlyph from "../components/IconGlyph";
import { api } from "../lib/api";
import { STATUS_LABEL, teacherHeaders, type ClassInfo } from "../lib/classroom";
import { ICON_NAMES, PALETTE, colorOf } from "../map/palette";

type Row = { id: string; code: string; name: string; topic: string; status: ClassInfo["status"]; created_at: string; ended_at: string | null; ideas: number; students: number };
export type BranchDraft = { text: string; color: number; icon: string };

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 소주제 한 줄: 색 · 아이콘 · 이름. 반 만들기와 수업 중 가지 편집에서 같이 쓴다. */
export function BranchEditor({ value, onChange, onRemove, autoFocus }: { value: BranchDraft; onChange: (b: BranchDraft) => void; onRemove?: () => void; autoFocus?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-line bg-white p-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="색과 아이콘 고르기"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-white" style={{ background: colorOf(value.color) }}>
          <IconGlyph name={value.icon} size={20} />
        </button>
        <input value={value.text} maxLength={20} autoFocus={autoFocus} onChange={e => onChange({ ...value, text: e.target.value })}
          placeholder="예: 물 아끼기" aria-label="소주제 이름"
          className="h-11 min-w-0 flex-1 rounded-xl border-0 bg-transparent px-2 text-[16px] font-semibold focus-visible:outline-none" />
        {onRemove && (
          <button type="button" onClick={onRemove} className="grid h-10 w-10 place-items-center rounded-full text-ink-3 hover:bg-paper" aria-label="이 소주제 빼기">
            <X size={18} />
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2 border-t border-line px-1 pt-3 pb-1">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="가지 색">
            {PALETTE.map((p, i) => (
              <button key={p.name} type="button" role="radio" aria-checked={value.color === i} aria-label={p.name} onClick={() => onChange({ ...value, color: i })}
                className={`h-8 w-8 rounded-full ring-offset-2 ${value.color === i ? "ring-2 ring-char" : ""}`} style={{ background: p.base }} />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5" role="radiogroup" aria-label="아이콘">
            {ICON_NAMES.map(n => (
              <button key={n} type="button" role="radio" aria-checked={value.icon === n} aria-label={n} onClick={() => onChange({ ...value, icon: n })}
                className={`grid h-10 place-items-center rounded-xl ${value.icon === n ? "bg-char text-white" : "bg-paper text-ink-2 hover:bg-line"}`}>
                <IconGlyph name={n} size={18} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const STARTER: BranchDraft[] = [
  { text: "", color: 0, icon: "Lightbulb" },
  { text: "", color: 1, icon: "Leaf" },
  { text: "", color: 2, icon: "Globe" },
  { text: "", color: 3, icon: "Star" },
];

export default function Teacher() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [branches, setBranches] = useState<BranchDraft[]>(STARTER);
  const [voteLimit, setVoteLimit] = useState(10);
  const [ideaLimit, setIdeaLimit] = useState(10);
  const [anonymous, setAnonymous] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = () => api<{ rows: Row[] }>("/api/teacher/classes", { headers: teacherHeaders() }).then(r => setRows(r.rows)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!name.trim() || !topic.trim()) { setErr("반 이름과 대주제를 적어 주세요."); return; }
    setBusy(true);
    try {
      const r = await api<{ id: string }>("/api/classes", {
        method: "POST", headers: teacherHeaders(),
        body: JSON.stringify({ name, topic, voteLimit, ideaLimit, anonymous, branches: branches.filter(b => b.text.trim()) }),
      });
      navigate(`/teacher/${r.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "반을 열지 못했어요. 다시 시도해 주세요.");
      setBusy(false);
    }
  };

  const remove = async (row: Row) => {
    if (!confirm(`「${row.name} · ${row.topic}」 기록을 지울까요? 마인드맵과 학생 기록이 모두 사라지고 되돌릴 수 없어요.`)) return;
    await api(`/api/classes/${row.id}`, { method: "DELETE", headers: teacherHeaders() }).catch(() => null);
    load();
  };

  const usedColors = new Set(branches.map(b => b.color));
  const nextColor = PALETTE.findIndex((_, i) => !usedColors.has(i));

  return (
    <main className="min-h-dvh bg-paper">
      <header className="flex items-center gap-2 px-5 pt-6 sm:gap-3 sm:px-6 md:px-10">
        <Link to="/" className="grid h-11 w-11 place-items-center rounded-full bg-white text-ink-2 hover:text-char" aria-label="처음 화면으로">
          <ArrowLeft size={20} />
        </Link>
        <Wordmark className="text-xl text-char sm:text-2xl" />
        <span className="ml-1 hidden font-semibold text-ink-3 sm:inline">교사 대시보드</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setPwOpen(true)} className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 text-sm font-bold text-ink-2 hover:text-char sm:px-4">
            <KeyRound size={16} aria-hidden /> 비밀번호 변경
          </button>
          <button onClick={() => { if (confirm("이 기기에서 로그아웃할까요? 다시 들어올 때 비밀번호가 필요해요.")) logout(); }}
            className="flex h-11 w-11 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-bold text-ink-2 hover:text-char sm:w-auto sm:px-4" aria-label="로그아웃">
            <LogOut size={16} aria-hidden /><span className="hidden sm:inline">로그아웃</span>
          </button>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 px-6 py-6 md:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <form onSubmit={create} className="rounded-[28px] bg-white p-6 md:p-8">
          <h1 className="text-2xl font-black tracking-[-0.02em]">새 반 열기</h1>
          <p className="mt-1 text-ink-2">대주제와 가지를 정하면 바로 반 코드와 QR 코드가 만들어져요.</p>

          <div className="mt-6 grid gap-4 sm:grid-cols-[0.8fr_1.2fr]">
            <div>
              <label htmlFor="cname" className="text-sm font-bold">반 이름 *</label>
              <input id="cname" value={name} maxLength={30} onChange={e => setName(e.target.value)} placeholder="예: 1학년 3반"
                className="mt-1.5 h-12 w-full rounded-xl border-line px-4 text-[16px]" />
            </div>
            <div>
              <label htmlFor="ctopic" className="text-sm font-bold">대주제 *</label>
              <input id="ctopic" value={topic} maxLength={40} onChange={e => setTopic(e.target.value)} placeholder="예: 지구를 지키는 방법"
                className="mt-1.5 h-12 w-full rounded-xl border-line px-4 text-[16px]" />
            </div>
          </div>

          <div className="mt-6">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold">소주제(가지) · 최대 8개</span>
              <span className="text-xs text-ink-3">동그라미를 누르면 색과 아이콘을 바꿔요</span>
            </div>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">
              {branches.map((b, i) => (
                <BranchEditor key={i} value={b} onChange={nb => setBranches(bs => bs.map((x, j) => (j === i ? nb : x)))}
                  onRemove={branches.length > 1 ? () => setBranches(bs => bs.filter((_, j) => j !== i)) : undefined} />
              ))}
              {branches.length < 8 && (
                <button type="button" onClick={() => setBranches(bs => [...bs, { text: "", color: nextColor < 0 ? bs.length % 8 : nextColor, icon: "Sparkles" }])}
                  className="flex h-[62px] items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-bold text-ink-2 hover:border-char hover:text-char">
                  <Plus size={18} /> 소주제 더하기
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 rounded-2xl border border-line px-4 py-3">
              <span className="break-keep">
                <span className="block text-sm font-bold">학생 1명당 아이디어</span>
                <span className="block text-xs text-ink-3">올릴 수 있는 개수</span>
              </span>
              <Stepper value={ideaLimit} onChange={setIdeaLimit} min={1} max={50} what="아이디어 개수" />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 rounded-2xl border border-line px-4 py-3">
              <span className="break-keep">
                <span className="block text-sm font-bold">학생 1명당 지지</span>
                <span className="block whitespace-nowrap text-xs text-ink-3">박수·하트·따봉 합쳐서</span>
              </span>
              <Stepper value={voteLimit} onChange={setVoteLimit} min={0} max={50} what="지지 횟수" />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-line px-4 py-3">
            <span className="break-keep">
              <span className="block text-sm font-bold">학생 화면의 작성자 이름</span>
              <span className="block text-xs text-ink-3">{anonymous ? "학생들은 누가 썼는지 몰라요. 선생님은 볼 수 있어요." : "아이디어마다 쓴 학생 이름이 함께 보여요."}</span>
            </span>
            <div className="w-full sm:w-[220px]"><NameModeSwitch anonymous={anonymous} onChange={setAnonymous} /></div>
          </div>
          <p className="mt-2 text-sm text-ink-3">숫자와 이름 보이기는 수업 중에도 설정에서 바꿀 수 있어요.</p>

          {err && <p className="mt-4 font-semibold text-danger" role="alert">{err}</p>}
          <button disabled={busy} className="mt-6 h-14 w-full rounded-2xl bg-char text-lg font-bold text-white disabled:opacity-50">
            {busy ? "여는 중…" : "반 열기"}
          </button>
        </form>

        <section className="rounded-[28px] bg-white p-6 md:p-8">
          <h2 className="text-2xl font-black tracking-[-0.02em]">반 기록</h2>
          <p className="mt-1 text-ink-2">지금까지 연 반이에요. 눌러서 이어 하거나 결과를 다시 볼 수 있어요.</p>
          <ul className="mt-5 flex flex-col gap-2">
            {rows === null && <li className="py-8 text-center text-ink-3">불러오는 중…</li>}
            {rows?.length === 0 && <li className="rounded-2xl bg-paper px-5 py-8 text-center text-ink-2">아직 연 반이 없어요. 왼쪽에서 첫 반을 열어 보세요.</li>}
            {rows?.map(r => (
              <li key={r.id} className="group flex items-center gap-2 rounded-2xl border border-line pr-2 hover:border-char">
                <Link to={`/teacher/${r.id}`} className="flex min-w-0 flex-1 flex-col px-4 py-3">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-extrabold">{r.name}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${r.status === "ended" ? "bg-paper text-ink-2" : "bg-[#E3F8F1] text-[#0E7C62]"}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </span>
                  <span className="truncate text-[15px] text-ink-2">{r.topic}</span>
                  <span className="mt-0.5 text-xs text-ink-3">{fmtDate(r.created_at)} · 학생 {r.students}명 · 아이디어 {r.ideas}개</span>
                </Link>
                <button onClick={() => remove(r)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-paper hover:text-danger" aria-label={`${r.name} 기록 지우기`}>
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>

          <p className="mt-6 border-t border-line pt-4 text-sm text-ink-3">교사 비밀번호로 들어온 기기라면 어디서든 같은 반 기록이 보여요.</p>
        </section>
      </div>
      <Credit className="px-6 pb-8 text-center text-sm md:px-10" />
      {pwOpen && <PasswordDialog onClose={() => setPwOpen(false)} />}
    </main>
  );
}
