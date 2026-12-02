// 반 하나의 실시간 상태. 1초마다 바뀐 것만 받아(version) 합치고, 내가 한 동작의 응답도 같은 방식으로 합친다.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MapNode } from "../map/engine";
import type { Reaction } from "../map/reactions";
import { api, ApiError } from "./api";
import { teacherSession, useTeacherSession } from "./teacherAuth";

export type ClassInfo = {
  id: string; code: string; name: string; topic: string; status: "open" | "paused" | "locked" | "ended";
  voteLimit: number; ideaLimit: number; anonymous: boolean; ceremonyAt: string | null; createdAt: string; endedAt: string | null;
};
export type Node = MapNode & { deleted?: boolean; createdAt: string };
export type Participant = { id: number; studentNo: string; name: string; ideas: number; hearts: number };
export type StateResponse = {
  version: number; class: ClassInfo; unchanged?: boolean; full?: boolean;
  nodes?: Node[]; participants?: Participant[]; online?: number; myVotes?: { id: number; kind: Reaction }[];
  me?: { id: number; name: string; studentNo: string }; createdId?: number; voteResult?: "added" | "removed" | "changed";
};

const rand = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");

export function teacherKey() {
  let k = "";
  try { k = localStorage.getItem("gaji.teacherKey") ?? ""; } catch { /* 저장소가 막힌 브라우저 */ }
  if (!/^[a-z0-9]{16,64}$/.test(k)) {
    k = rand(24);
    try { localStorage.setItem("gaji.teacherKey", k); } catch { /* 메모리로만 */ }
  }
  return k;
}
export function setTeacherKey(k: string) { localStorage.setItem("gaji.teacherKey", k); }
export const teacherHeaders = () => ({ "x-teacher-key": teacherKey(), "x-teacher-session": teacherSession() });

export type StudentSession = { token: string; classId: string };
export const studentSession = (code: string): StudentSession | null => {
  try { return JSON.parse(localStorage.getItem(`gaji.s.${code}`) ?? "null"); } catch { return null; }
};
export const saveStudentSession = (code: string, s: StudentSession | null) => {
  try { if (s) localStorage.setItem(`gaji.s.${code}`, JSON.stringify(s)); else localStorage.removeItem(`gaji.s.${code}`); } catch { /* 무시 */ }
};

type Store = {
  version: number; cls: ClassInfo | null; nodes: Map<number, Node>; people: Map<number, Participant>;
  online: number; myVotes: Map<number, Reaction>; me: StateResponse["me"] | null; seenAt: Map<number, number>;
};
const empty = (): Store => ({ version: 0, cls: null, nodes: new Map(), people: new Map(), online: 0, myVotes: new Map(), me: null, seenAt: new Map() });

export function useClassroom(mode: "teacher" | "student", ident: string | null) {
  const [store, setStore] = useState<Store>(empty);
  const [error, setError] = useState<ApiError | null>(null);
  const ref = useRef(store);
  ref.current = store;

  const session = useTeacherSession();
  const headers = useMemo<Record<string, string>>(
    () => (mode === "teacher" ? teacherHeaders() : { "x-student-token": ident ?? "" }),
    [mode, ident, session], // 로그인 토큰이 바뀌면 다시 만든다
  );
  const statePath = mode === "teacher" ? `/api/classes/${ident}/state` : "/api/s/state";

  const apply = useCallback((r: StateResponse) => {
    setStore(prev => {
      if (r.version < prev.version) return prev;
      const next: Store = { ...prev, version: r.version, cls: r.class };
      if (r.online !== undefined) next.online = r.online;
      if (r.me) next.me = r.me;
      if (r.myVotes) next.myVotes = new Map(r.myVotes.map(v => [v.id, v.kind]));
      if (r.nodes || r.participants) {
        const now = Date.now();
        if (r.nodes?.length || r.full) {
          next.nodes = r.full ? new Map() : new Map(prev.nodes);
          next.seenAt = new Map(prev.seenAt);
          for (const n of r.nodes ?? []) {
            if (n.deleted) { next.nodes.delete(n.id); if (next.myVotes.has(n.id)) { next.myVotes = new Map(next.myVotes); next.myVotes.delete(n.id); } continue; }
            if (!prev.nodes.has(n.id) && !r.full) next.seenAt.set(n.id, now);
            next.nodes.set(n.id, n);
          }
        }
        if (r.participants?.length || r.full) {
          next.people = r.full ? new Map() : new Map(prev.people);
          for (const p of r.participants ?? []) next.people.set(p.id, p);
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!ident) return;
    setStore(empty());
    let stop = false, timer = 0, lastPing = 0;
    const tick = async () => {
      if (stop) return;
      const ping = mode === "student" && Date.now() - lastPing > 15000;
      try {
        const r = await api<StateResponse>(`${statePath}?since=${ref.current.version}${ping ? "&ping=1" : ""}`, { headers });
        if (ping) lastPing = Date.now();
        if (!stop) { apply(r); setError(null); }
      } catch (e) {
        if (!stop) setError(e instanceof ApiError ? e : new ApiError("연결이 잠시 끊겼어요", 0));
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return;
      }
      if (!stop) timer = window.setTimeout(tick, document.hidden ? 4000 : 1000);
    };
    tick();
    const wake = () => { if (!document.hidden) { clearTimeout(timer); tick(); } };
    document.addEventListener("visibilitychange", wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [ident, mode, statePath, headers, apply]);

  /** 동작을 보내고 응답(바뀐 것)을 바로 합친다. */
  const act = useCallback(async (path: string, method: string, body?: unknown) => {
    const sep = path.includes("?") ? "&" : "?";
    const r = await api<StateResponse>(`${path}${sep}since=${ref.current.version}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    apply(r);
    return r;
  }, [apply, headers]);

  const nodes = useMemo(() => [...store.nodes.values()].sort((a, b) => a.id - b.id), [store.nodes]);
  const people = useMemo(() => [...store.people.values()], [store.people]);
  return { ...store, nodes, people, error, act, apply };
}

export type Awards = {
  ideaKings: Participant[]; heartKings: Participant[]; best: (Node & { author?: Participant }) | null;
};
export function awardsOf(nodes: Node[], people: Participant[]): Awards {
  const byNo = (a: Participant, b: Participant) => a.studentNo.localeCompare(b.studentNo);
  const ideaKings = people.filter(p => p.ideas > 0).sort((a, b) => b.ideas - a.ideas || b.hearts - a.hearts || byNo(a, b)).slice(0, 3);
  const heartKings = people.filter(p => p.hearts > 0).sort((a, b) => b.hearts - a.hearts || b.ideas - a.ideas || byNo(a, b)).slice(0, 3);
  const bestNode = nodes.filter(n => n.authorId != null && n.votes > 0).sort((a, b) => b.votes - a.votes || a.id - b.id)[0];
  const best = bestNode ? { ...bestNode, author: people.find(p => p.id === bestNode.authorId) } : null;
  return { ideaKings, heartKings, best };
}

/**
 * 지도에 그릴 작성자 이름을 붙인다. show 가 꺼져 있으면 이름 없이, meId(학생 자신)의 아이디어에는 「나」.
 * 익명 반에서 학생은 친구 이름을 받지 않으므로(서버가 비워 보냄) 저절로 이름이 빠진다.
 */
export function withAuthors(nodes: Node[], people: Participant[], show: boolean, meId?: number): Node[] {
  const byId = new Map(people.map(p => [p.id, p.name]));
  return nodes.map(n => {
    if (n.depth < 2 || n.authorId == null) return n;
    const authorName = meId != null && n.authorId === meId ? "나" : show ? byId.get(n.authorId) ?? "" : "";
    return authorName ? { ...n, authorName } : n;
  });
}

/** 최근 60초 동안 새 아이디어가 가장 많이 붙은 가지(3개 이상일 때만). */
export function activeBranchOf(nodes: Node[], seenAt: Map<number, number>, now: number) {
  const count = new Map<number, number>();
  for (const n of nodes) {
    const t = seenAt.get(n.id);
    if (!t || now - t > 60000 || n.branchId == null || n.depth < 2) continue;
    count.set(n.branchId, (count.get(n.branchId) ?? 0) + 1);
  }
  let best: number | null = null, max = 2;
  for (const [id, c] of count) if (c > max) { max = c; best = id; }
  return best;
}

export const STATUS_LABEL: Record<ClassInfo["status"], string> = { open: "진행 중", paused: "일시정지", locked: "잠금", ended: "저장됨" };
