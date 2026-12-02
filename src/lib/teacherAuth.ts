// 선생님 로그인 토큰(이 기기). 서버가 401 을 주면 지우고, 선생님 화면은 비밀번호 화면으로 돌아간다.
import { useSyncExternalStore } from "react";

const KEY = "gaji.teacherSession";
const listeners = new Set<() => void>();
let memory = "";

export function teacherSession() {
  try { return localStorage.getItem(KEY) ?? memory; } catch { return memory; }
}

export function setTeacherSession(token: string) {
  memory = token;
  try { if (token) localStorage.setItem(KEY, token); else localStorage.removeItem(KEY); } catch { /* 메모리로만 */ }
  listeners.forEach(f => f());
}

export const signedOut = () => { if (teacherSession()) setTeacherSession(""); };

const subscribe = (f: () => void) => {
  listeners.add(f);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) f(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(f); window.removeEventListener("storage", onStorage); };
};

export const useTeacherSession = () => useSyncExternalStore(subscribe, teacherSession, () => "");
