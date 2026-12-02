import { ArrowLeft, Eye, EyeOff, KeyRound, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Link, Outlet } from "react-router";
import { api, ApiError } from "../lib/api";
import { setTeacherSession, teacherSession, useTeacherSession } from "../lib/teacherAuth";
import { Credit, Gaji } from "./bits";

/** 비밀번호 칸: 보기/숨기기 버튼이 붙어 있다. */
function PasswordField({ label, value, onChange, autoFocus, autoComplete }: {
  label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; autoComplete: string;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <div className="relative mt-1.5">
        <input id={id} type={show ? "text" : "password"} value={value} autoFocus={autoFocus} autoComplete={autoComplete} maxLength={64}
          onChange={e => onChange(e.target.value)} spellCheck={false} autoCapitalize="off"
          className="h-14 w-full rounded-2xl pl-4 pr-14 text-lg font-semibold" />
        <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "비밀번호 숨기기" : "비밀번호 보기"} aria-pressed={show}
          className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-ink-3 hover:bg-paper hover:text-char">
          {show ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
}

function TeacherLogin() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) { setErr("비밀번호를 넣어 주세요."); return; }
    setBusy(true); setErr("");
    try {
      const r = await api<{ token: string }>("/api/teacher/login", { method: "POST", body: JSON.stringify({ password: pw }) });
      setTeacherSession(r.token);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "들어가지 못했어요. 다시 시도해 주세요.");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col bg-paper px-5 py-6">
      <header>
        <Link to="/" className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-4 font-semibold text-ink-2 hover:text-char">
          <ArrowLeft size={18} aria-hidden /> 처음 화면
        </Link>
      </header>
      <div className="mx-auto my-auto w-full max-w-sm py-8">
        <form onSubmit={submit} className="rounded-[32px] bg-white px-7 pb-7 pt-4 shadow-[0_10px_40px_rgba(46,48,54,0.06)]">
          <Gaji big className="gaji-bob mx-auto -mt-16 h-32 w-32 drop-shadow-[0_10px_16px_rgba(107,47,160,0.25)]" />
          <h1 className="mt-2 text-center text-[1.7rem] font-black tracking-[-0.02em]">교사 접속</h1>
          <p className="mt-1 text-center text-ink-2">선생님 비밀번호를 넣어 주세요.</p>
          <div className="mt-6">
            <PasswordField label="비밀번호" value={pw} onChange={setPw} autoFocus autoComplete="current-password" />
          </div>
          {err && <p className="mt-3 font-semibold text-danger" role="alert">{err}</p>}
          <button disabled={busy} className="mt-5 h-14 w-full rounded-2xl bg-char text-lg font-bold text-white disabled:opacity-50">
            {busy ? "확인하는 중…" : "들어가기"}
          </button>
        </form>
        <Credit className="mt-6 text-center text-sm" />
      </div>
    </main>
  );
}

/** 선생님 화면 앞의 문. 로그인한 기기만 안쪽(반 기록·수업 화면)을 본다. */
export default function TeacherGate() {
  const session = useTeacherSession();
  const [checked, setChecked] = useState<string | null>(null);

  // 저장된 토큰이 아직 유효한지 한 번 확인한다(만료됐으면 401 → 토큰이 지워진다).
  useEffect(() => {
    if (!session || checked === session) return;
    api("/api/teacher/session", { headers: { "x-teacher-session": session } })
      .then(() => setChecked(session))
      .catch(e => { if (!(e instanceof ApiError) || e.status !== 401) setChecked(session); });
  }, [session, checked]);

  if (!session) return <TeacherLogin />;
  if (checked !== session) return <main className="grid min-h-dvh place-items-center bg-paper"><Gaji big className="gaji-bob h-24 w-24 opacity-80" /></main>;
  return <Outlet />;
}

/** 비밀번호 바꾸기 창. 바꾸면 다른 기기는 새 비밀번호로 다시 들어와야 한다. */
export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!current || !next) { setErr("칸을 모두 채워 주세요."); return; }
    if (next.length < 6) { setErr("새 비밀번호는 6자 이상으로 정해 주세요."); return; }
    if (next !== again) { setErr("새 비밀번호 두 칸이 서로 달라요."); return; }
    if (next === current) { setErr("지금 비밀번호와 다른 것으로 정해 주세요."); return; }
    setBusy(true);
    try {
      const r = await api<{ token: string }>("/api/teacher/password", {
        method: "POST", headers: { "x-teacher-session": teacherSession() }, body: JSON.stringify({ current, next }),
      });
      setTeacherSession(r.token);
      setDone(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "바꾸지 못했어요. 다시 시도해 주세요.");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-char/40 sm:items-center" onClick={onClose}>
      <div className="pop-in w-full max-w-md rounded-t-[28px] bg-white p-6 sm:rounded-[28px]" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="pw-title">
        <div className="flex items-center justify-between">
          <h2 id="pw-title" className="flex items-center gap-2 text-xl font-black">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gaji-soft text-gaji"><KeyRound size={18} aria-hidden /></span>
            비밀번호 변경
          </h2>
          <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-paper" aria-label="닫기"><X size={20} /></button>
        </div>
        {done ? (
          <div className="mt-5">
            <p className="rounded-2xl bg-[#E3F8F1] px-4 py-4 font-semibold text-[#0E7C62]">비밀번호를 바꿨어요. 다른 기기에서는 새 비밀번호로 다시 들어와 주세요.</p>
            <button onClick={onClose} className="mt-5 h-13 w-full rounded-2xl bg-char py-3.5 font-bold text-white">확인</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 flex flex-col gap-4">
            <PasswordField label="지금 비밀번호" value={current} onChange={setCurrent} autoFocus autoComplete="current-password" />
            <PasswordField label="새 비밀번호 (6자 이상)" value={next} onChange={setNext} autoComplete="new-password" />
            <PasswordField label="새 비밀번호 한 번 더" value={again} onChange={setAgain} autoComplete="new-password" />
            {err && <p className="font-semibold text-danger" role="alert">{err}</p>}
            <button disabled={busy} className="h-14 rounded-2xl bg-char text-lg font-bold text-white disabled:opacity-50">{busy ? "바꾸는 중…" : "바꾸기"}</button>
          </form>
        )}
      </div>
    </div>
  );
}

export async function logout() {
  await api("/api/teacher/session", { method: "DELETE", headers: { "x-teacher-session": teacherSession() } }).catch(() => null);
  setTeacherSession("");
}
