// /api 는 여기서, 나머지 화면은 정적 파일(ASSETS)이 처리한다.
// 실시간: 반마다 version 이 있고, 바뀐 행은 ver 에 그 값을 적는다. 화면은 ?since=<마지막 version> 으로
// 1초마다 물어 바뀐 것만 받는다(WebSocket 서버를 둘 수 없는 호스팅이라 짧은 폴링).
import { Hono, type Context } from "hono";
import { mountTeacherAuth, teacherOnly } from "./auth";
import { type Bindings, bad, clean, describeError, intIn, rateLimited } from "./lib";

const MAX_STUDENTS = 30;
const MAX_DEPTH = 4;
const STATUSES = ["open", "paused", "locked", "ended"] as const;
const KINDS = ["clap", "heart", "thumb"] as const; // 박수 · 하트 · 따봉 (nodes 의 열 이름과 같다)
type Kind = (typeof KINDS)[number];
const SHAPES = ["pill", "cloud", "bubble", "note", "hexagon", "burst", "ribbon"] as const; // src/map/shapes.ts 와 같다
const readShape = (v: unknown) => (typeof v === "string" && (SHAPES as readonly string[]).includes(v) ? v : "pill");
const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);

type ClassRow = {
  id: string; code: string; teacher_key: string; name: string; topic: string; status: string;
  vote_limit: number; idea_limit: number; anonymous: number; version: number; ceremony_at: string | null; created_at: string; ended_at: string | null;
};
type NodeRow = {
  id: number; parent_id: number | null; branch_id: number | null; depth: number; text: string; color: number;
  icon: string; shape: string; author_id: number | null; votes: number; clap: number; heart: number; thumb: number; deleted: number; created_at: string;
};
type Ctx = Context<{ Bindings: Bindings }>;

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

app.use("*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
  c.header("x-robots-tag", "noindex");
});
app.use("*", teacherOnly);
mountTeacherAuth(app);

app.get("/health", c => c.json({ ok: true }));

const randomToken = (n = 24) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const VER = "(SELECT version FROM classes WHERE id = ?)";

const publicClass = (c: ClassRow) => ({
  id: c.id, code: c.code, name: c.name, topic: c.topic, status: c.status, voteLimit: c.vote_limit, ideaLimit: c.idea_limit, anonymous: !!c.anonymous,
  ceremonyAt: c.ceremony_at, createdAt: c.created_at, endedAt: c.ended_at,
});
// hideFrom: 익명 반에서 학생에게 보낼 때 그 학생 id. 남의 아이디어는 authorId 를 0(누군가)으로 바꿔 누가 썼는지 숨긴다.
const publicNode = (n: NodeRow, hideFrom?: number) => ({
  id: n.id, parentId: n.parent_id, branchId: n.branch_id, depth: n.depth, text: n.text, color: n.color,
  icon: n.icon, shape: n.shape, authorId: hideFrom && n.author_id != null && n.author_id !== hideFrom ? 0 : n.author_id, votes: n.votes, reactions: { clap: n.clap, heart: n.heart, thumb: n.thumb }, deleted: !!n.deleted, createdAt: n.created_at,
});

async function buildState(db: D1Database, cls: ClassRow, since: number, who: { teacher?: boolean; participantId?: number }) {
  const out: Record<string, unknown> = { version: cls.version, class: publicClass(cls) };
  if (since >= cls.version) out.unchanged = true;
  else {
    const [nodes, people] = await db.batch([
      db.prepare(`SELECT id, parent_id, branch_id, depth, text, color, icon, shape, author_id, votes, clap, heart, thumb, deleted, created_at
        FROM nodes WHERE class_id = ? AND ver > ? ${since === 0 ? "AND deleted = 0" : ""} ORDER BY id`).bind(cls.id, since),
      db.prepare("SELECT id, student_no, name, ideas, hearts FROM participants WHERE class_id = ? AND ver > ? ORDER BY id").bind(cls.id, since),
    ]);
    out.full = since === 0;
    // 익명 반: 학생에게는 다른 친구의 이름·학번을 보내지 않는다(순위에는 개수만 보인다).
    const hide = !who.teacher && cls.anonymous && who.participantId ? who.participantId : undefined;
    out.nodes = (nodes.results as NodeRow[]).map(n => publicNode(n, hide));
    out.participants = (people.results as { id: number; student_no: string; name: string; ideas: number; hearts: number }[])
      .map(p => hide && p.id !== hide
        ? { id: p.id, studentNo: "", name: "", ideas: p.ideas, hearts: p.hearts }
        : { id: p.id, studentNo: p.student_no, name: p.name, ideas: p.ideas, hearts: p.hearts });
  }
  if (who.teacher) {
    const r = await db.prepare("SELECT COUNT(*) AS n FROM participants WHERE class_id = ? AND last_seen > ?").bind(cls.id, Date.now() - 45_000).first<{ n: number }>();
    out.online = r?.n ?? 0;
  }
  if (who.participantId && since === 0) out.myVotes = await myVotes(db, who.participantId);
  return out;
}

async function myVotes(db: D1Database, participantId: number) {
  const { results } = await db.prepare("SELECT v.node_id, v.kind FROM votes v JOIN nodes n ON n.id = v.node_id WHERE v.participant_id = ? AND n.deleted = 0")
    .bind(participantId).all<{ node_id: number; kind: string }>();
  return results.map(r => ({ id: r.node_id, kind: isKind(r.kind) ? r.kind : "heart" }));
}

const sinceOf = (c: Ctx) => intIn(c.req.query("since"), 0, Number.MAX_SAFE_INTEGER, 0);

// ---------- 교사 ----------
// 여기까지 온 요청은 teacherOnly 가 로그인을 확인했다. 로그인한 선생님은 어느 기기에서든 모든 반을 본다.
// teacher_key 는 반을 연 기기 표시로만 남긴다.
const teacherKey = (c: Ctx) => {
  const k = c.req.header("x-teacher-key") ?? "";
  return /^[a-z0-9]{16,64}$/.test(k) ? k : "";
};
async function teacherClass(c: Ctx) {
  return c.env.DB.prepare("SELECT * FROM classes WHERE id = ?").bind(c.req.param("id")).first<ClassRow>();
}
async function freshCode(db: D1Database) {
  for (let i = 0; i < 20; i++) {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    const used = await db.prepare("SELECT 1 FROM classes WHERE code = ? AND status != 'ended'").bind(code).first();
    if (!used) return code;
  }
  throw new Error("no free class code");
}
const readBranch = (b: Record<string, unknown>) => ({
  text: clean(b.text, 20), color: intIn(b.color, 0, 7, 0), icon: clean(b.icon, 30).replace(/[^A-Za-z]/g, ""),
});

app.post("/classes", async c => {
  const key = teacherKey(c);
  if (await rateLimited(c, "class", 120, 3600)) return bad(c, "반을 너무 많이 만들었어요. 잠시 뒤 다시 해 주세요", 429);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const name = clean(b.name, 30), topic = clean(b.topic, 40);
  if (!name || !topic) return bad(c, "반 이름과 대주제를 적어 주세요");
  const branches = (Array.isArray(b.branches) ? b.branches : []).slice(0, 8).map(x => readBranch(x as Record<string, unknown>)).filter(x => x.text);
  const id = crypto.randomUUID();
  const code = await freshCode(c.env.DB);
  const db = c.env.DB;
  await db.batch([
    db.prepare("INSERT INTO classes (id, code, teacher_key, name, topic, vote_limit, idea_limit, anonymous, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)")
      .bind(id, code, key, name, topic, intIn(b.voteLimit, 0, 50, 10), intIn(b.ideaLimit, 1, 50, 10), b.anonymous === true ? 1 : 0),
    ...branches.map(br => db.prepare("INSERT INTO nodes (class_id, depth, text, color, icon, ver) VALUES (?, 1, ?, ?, ?, 1)").bind(id, br.text, br.color, br.icon)),
  ]);
  await db.prepare("UPDATE nodes SET branch_id = id WHERE class_id = ? AND depth = 1").bind(id).run();
  return c.json({ id, code }, 201);
});

app.get("/teacher/classes", async c => {
  const { results } = await c.env.DB.prepare(`SELECT c.id, c.code, c.name, c.topic, c.status, c.created_at, c.ended_at,
      (SELECT COUNT(*) FROM nodes n WHERE n.class_id = c.id AND n.deleted = 0 AND n.depth > 1) AS ideas,
      (SELECT COUNT(*) FROM participants p WHERE p.class_id = c.id) AS students
    FROM classes c ORDER BY c.created_at DESC LIMIT 200`).all();
  return c.json({ rows: results });
});

app.get("/classes/:id/state", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  return c.json(await buildState(c.env.DB, cls, sinceOf(c), { teacher: true }));
});

app.patch("/classes/:id", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const sets: string[] = [], vals: unknown[] = [];
  if (b.name !== undefined) { const v = clean(b.name, 30); if (!v) return bad(c, "반 이름을 적어 주세요"); sets.push("name = ?"); vals.push(v); }
  if (b.topic !== undefined) { const v = clean(b.topic, 40); if (!v) return bad(c, "대주제를 적어 주세요"); sets.push("topic = ?"); vals.push(v); }
  if (b.voteLimit !== undefined) { sets.push("vote_limit = ?"); vals.push(intIn(b.voteLimit, 0, 50, cls.vote_limit)); }
  if (b.ideaLimit !== undefined) { sets.push("idea_limit = ?"); vals.push(intIn(b.ideaLimit, 1, 50, cls.idea_limit)); }
  if (b.ceremony === true) { sets.push("ceremony_at = ?"); vals.push(nowIso()); }
  const anonChanged = typeof b.anonymous === "boolean" && (b.anonymous ? 1 : 0) !== cls.anonymous;
  if (anonChanged) { sets.push("anonymous = ?"); vals.push(b.anonymous ? 1 : 0); }
  if (b.status !== undefined) {
    const s = String(b.status);
    if (!STATUSES.includes(s as (typeof STATUSES)[number])) return bad(c, "알 수 없는 상태예요");
    sets.push("status = ?"); vals.push(s);
    if (s === "ended") { sets.push("ended_at = ?"); vals.push(nowIso()); }
    if (cls.status === "ended" && s !== "ended") {
      const clash = await c.env.DB.prepare("SELECT 1 FROM classes WHERE code = ? AND status != 'ended' AND id != ?").bind(cls.code, cls.id).first();
      if (clash) { sets.push("code = ?"); vals.push(await freshCode(c.env.DB)); }
      sets.push("ended_at = NULL");
    }
  }
  if (!sets.length) return bad(c, "바꿀 내용이 없어요");
  const db = c.env.DB;
  await db.batch([
    db.prepare(`UPDATE classes SET ${sets.join(", ")}, version = version + 1 WHERE id = ?`).bind(...vals, cls.id),
    // 이름 보이기/숨기기를 바꾸면 학생 화면이 모든 아이디어와 학생 목록을 새 방식으로 다시 받게 한다.
    ...(anonChanged ? [
      db.prepare(`UPDATE nodes SET ver = ${VER} WHERE class_id = ? AND deleted = 0`).bind(cls.id, cls.id),
      db.prepare(`UPDATE participants SET ver = ${VER} WHERE class_id = ?`).bind(cls.id, cls.id),
    ] : []),
  ]);
  return teacherReply(c, cls.id);
});

app.delete("/classes/:id", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM votes WHERE class_id = ?").bind(cls.id),
    db.prepare("DELETE FROM nodes WHERE class_id = ?").bind(cls.id),
    db.prepare("DELETE FROM participants WHERE class_id = ?").bind(cls.id),
    db.prepare("DELETE FROM classes WHERE id = ?").bind(cls.id),
  ]);
  return c.json({ ok: true });
});

app.post("/classes/:id/branches", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  const br = readBranch(await c.req.json().catch(() => ({})) as Record<string, unknown>);
  if (!br.text) return bad(c, "소주제 이름을 적어 주세요");
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM nodes WHERE class_id = ? AND depth = 1 AND deleted = 0").bind(cls.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 8) return bad(c, "소주제는 8개까지 만들 수 있어요");
  const db = c.env.DB;
  const res = await db.batch([
    db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(cls.id),
    db.prepare(`INSERT INTO nodes (class_id, depth, text, color, icon, ver) VALUES (?, 1, ?, ?, ?, ${VER})`).bind(cls.id, br.text, br.color, br.icon, cls.id),
  ]);
  await db.prepare("UPDATE nodes SET branch_id = id WHERE id = ?").bind(res[1].meta.last_row_id).run();
  return teacherReply(c, cls.id);
});

app.patch("/classes/:id/nodes/:nodeId", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  const node = await c.env.DB.prepare("SELECT * FROM nodes WHERE id = ? AND class_id = ? AND deleted = 0").bind(Number(c.req.param("nodeId")), cls.id).first<NodeRow>();
  if (!node) return bad(c, "이미 지워진 노드예요", 404);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const text = b.text === undefined ? node.text : clean(b.text, node.depth === 1 ? 20 : 30);
  if (!text) return bad(c, "내용을 적어 주세요");
  const color = node.depth === 1 && b.color !== undefined ? intIn(b.color, 0, 7, node.color) : node.color;
  const icon = node.depth === 1 && b.icon !== undefined ? clean(b.icon, 30).replace(/[^A-Za-z]/g, "") : node.icon;
  const db = c.env.DB;
  await db.batch([
    db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(cls.id),
    db.prepare(`UPDATE nodes SET text = ?, color = ?, icon = ?, ver = ${VER} WHERE id = ?`).bind(text, color, icon, cls.id, node.id),
  ]);
  return teacherReply(c, cls.id);
});

app.delete("/classes/:id/nodes/:nodeId", async c => {
  const cls = await teacherClass(c);
  if (!cls) return bad(c, "이 반을 찾을 수 없어요", 404);
  const db = c.env.DB;
  const { results } = await db.prepare(`WITH RECURSIVE sub(id) AS (
      SELECT id FROM nodes WHERE id = ? AND class_id = ?
      UNION ALL SELECT n.id FROM nodes n JOIN sub ON n.parent_id = sub.id)
    SELECT n.id, n.author_id, n.votes FROM nodes n JOIN sub ON sub.id = n.id WHERE n.deleted = 0`).bind(Number(c.req.param("nodeId")), cls.id).all<{ id: number; author_id: number | null; votes: number }>();
  if (!results.length) return teacherReply(c, cls.id);
  const ids = results.map(r => r.id);
  const marks = ids.map(() => "?").join(",");
  const perAuthor = new Map<number, { ideas: number; hearts: number }>();
  for (const r of results) {
    if (r.author_id == null) continue;
    const a = perAuthor.get(r.author_id) ?? { ideas: 0, hearts: 0 };
    a.ideas += 1; a.hearts += r.votes;
    perAuthor.set(r.author_id, a);
  }
  await db.batch([
    db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(cls.id),
    db.prepare(`UPDATE nodes SET deleted = 1, ver = ${VER} WHERE id IN (${marks})`).bind(cls.id, ...ids),
    db.prepare(`DELETE FROM votes WHERE node_id IN (${marks})`).bind(...ids),
    ...[...perAuthor].map(([pid, d]) => db.prepare(`UPDATE participants SET ideas = MAX(0, ideas - ?), hearts = MAX(0, hearts - ?), ver = ${VER} WHERE id = ?`).bind(d.ideas, d.hearts, cls.id, pid)),
  ]);
  return teacherReply(c, cls.id);
});

async function teacherReply(c: Ctx, id: string) {
  const cls = await c.env.DB.prepare("SELECT * FROM classes WHERE id = ?").bind(id).first<ClassRow>();
  return c.json(await buildState(c.env.DB, cls!, sinceOf(c), { teacher: true }));
}

// ---------- 학생 ----------
app.get("/join/:code", async c => {
  const cls = await c.env.DB.prepare("SELECT * FROM classes WHERE code = ? AND status != 'ended' ORDER BY created_at DESC").bind(c.req.param("code")).first<ClassRow>();
  if (!cls) return bad(c, "이 번호로 열린 반이 없어요. 선생님 화면의 숫자를 다시 확인해 주세요", 404);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM participants WHERE class_id = ?").bind(cls.id).first<{ n: number }>();
  return c.json({ id: cls.id, name: cls.name, topic: cls.topic, status: cls.status, count: n?.n ?? 0, max: MAX_STUDENTS, ideaLimit: cls.idea_limit, voteLimit: cls.vote_limit, anonymous: !!cls.anonymous });
});

app.post("/join/:code", async c => {
  const db = c.env.DB;
  const cls = await db.prepare("SELECT * FROM classes WHERE code = ? AND status != 'ended' ORDER BY created_at DESC").bind(c.req.param("code")).first<ClassRow>();
  if (!cls) return bad(c, "이 번호로 열린 반이 없어요", 404);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const studentNo = clean(b.studentNo, 10).replace(/\s/g, ""), name = clean(b.name, 12);
  if (!studentNo || !name) return bad(c, "학번과 이름을 모두 적어 주세요");
  const same = await db.prepare("SELECT id, name, token FROM participants WHERE class_id = ? AND student_no = ?").bind(cls.id, studentNo).first<{ id: number; name: string; token: string }>();
  if (same) {
    if (same.name !== name) return bad(c, "이미 다른 이름으로 들어온 학번이에요. 학번을 다시 확인해 주세요", 409);
    return c.json({ token: same.token, participantId: same.id, classId: cls.id });
  }
  const n = await db.prepare("SELECT COUNT(*) AS n FROM participants WHERE class_id = ?").bind(cls.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_STUDENTS) return bad(c, `이 반은 ${MAX_STUDENTS}명이 모두 들어왔어요. 선생님께 말씀드려 주세요`, 409);
  const token = randomToken();
  // 인원 확인과 입장을 한 문장으로: 여러 명이 동시에 눌러도 30명을 넘지 않는다.
  const res = await db.batch([
    db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(cls.id),
    db.prepare(`INSERT INTO participants (class_id, student_no, name, token, last_seen, ver)
      SELECT ?, ?, ?, ?, ?, ${VER} WHERE (SELECT COUNT(*) FROM participants WHERE class_id = ?) < ?
      ON CONFLICT (class_id, student_no) DO NOTHING`).bind(cls.id, studentNo, name, token, Date.now(), cls.id, cls.id, MAX_STUDENTS),
  ]);
  if (!res[1].meta.changes) {
    const again = await db.prepare("SELECT id, name, token FROM participants WHERE class_id = ? AND student_no = ?").bind(cls.id, studentNo).first<{ id: number; name: string; token: string }>();
    if (again && again.name === name) return c.json({ token: again.token, participantId: again.id, classId: cls.id });
    if (again) return bad(c, "이미 다른 이름으로 들어온 학번이에요. 학번을 다시 확인해 주세요", 409);
    return bad(c, `이 반은 ${MAX_STUDENTS}명이 모두 들어왔어요. 선생님께 말씀드려 주세요`, 409);
  }
  return c.json({ token, participantId: res[1].meta.last_row_id, classId: cls.id }, 201);
});

type Me = ClassRow & { pid: number; pname: string; pno: string; pideas: number };
async function student(c: Ctx) {
  const token = c.req.header("x-student-token") ?? "";
  if (!/^[a-z0-9]{16,64}$/.test(token)) return null;
  return c.env.DB.prepare("SELECT c.*, p.id AS pid, p.name AS pname, p.student_no AS pno, p.ideas AS pideas FROM participants p JOIN classes c ON c.id = p.class_id WHERE p.token = ?").bind(token).first<Me>();
}
async function studentReply(c: Ctx, me: Me, extra: Record<string, unknown> = {}) {
  const cls = await c.env.DB.prepare("SELECT * FROM classes WHERE id = ?").bind(me.id).first<ClassRow>();
  return c.json({ ...(await buildState(c.env.DB, cls!, sinceOf(c), { participantId: me.pid })), ...extra });
}

app.get("/s/state", async c => {
  const me = await student(c);
  if (!me) return bad(c, "다시 입장해 주세요", 403);
  if (c.req.query("ping")) await c.env.DB.prepare("UPDATE participants SET last_seen = ? WHERE id = ?").bind(Date.now(), me.pid).run();
  const state = await buildState(c.env.DB, me, sinceOf(c), { participantId: me.pid });
  return c.json({ ...state, me: { id: me.pid, name: me.pname, studentNo: me.pno } });
});

app.post("/s/nodes", async c => {
  const me = await student(c);
  if (!me) return bad(c, "다시 입장해 주세요", 403);
  if (me.status !== "open") return bad(c, me.status === "paused" ? "선생님이 잠시 멈췄어요" : "지금은 아이디어를 더할 수 없어요", 409);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const text = clean(b.text, 30);
  if (!text) return bad(c, "아이디어를 적어 주세요");
  const db = c.env.DB;
  const parent = await db.prepare("SELECT * FROM nodes WHERE id = ? AND class_id = ? AND deleted = 0").bind(intIn(b.parentId, 1, Number.MAX_SAFE_INTEGER, 0), me.id).first<NodeRow>();
  if (!parent) return bad(c, "그 가지는 지워졌어요. 다른 곳을 골라 주세요", 404);
  if (parent.depth >= MAX_DEPTH) return bad(c, "여기서는 더 뻗을 수 없어요. 한 단계 위를 골라 주세요");
  const recent = await db.prepare("SELECT created_at FROM nodes WHERE author_id = ? ORDER BY id DESC LIMIT 1").bind(me.pid).first<{ created_at: string }>();
  if (recent && Date.now() - Date.parse(recent.created_at) < 2500) return bad(c, "조금만 천천히 올려 주세요", 429);
  const full = `아이디어는 한 사람당 ${me.idea_limit}개까지 올릴 수 있어요. 이제 친구 아이디어에 지지를 보내 보세요`;
  if (me.pideas >= me.idea_limit) return bad(c, full, 409);
  // 개수 확인과 저장을 한 문장으로: 두 번 빨리 눌러도 정한 개수를 넘지 않는다. ideas 는 지워지지 않은 것만 센다.
  const mineNow = "(SELECT COUNT(*) FROM nodes WHERE author_id = ? AND deleted = 0)";
  const res = await db.batch([
    db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(me.id),
    db.prepare(`INSERT INTO nodes (class_id, parent_id, branch_id, depth, text, color, shape, author_id, ver)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ${VER} WHERE ${mineNow} < ?`)
      .bind(me.id, parent.id, parent.branch_id ?? parent.id, parent.depth + 1, text, parent.color, readShape(b.shape), me.pid, me.id, me.pid, me.idea_limit),
    db.prepare(`UPDATE participants SET ideas = ${mineNow}, ver = ${VER} WHERE id = ?`).bind(me.pid, me.id, me.pid),
  ]);
  if (!res[1].meta.changes) return bad(c, full, 409);
  return studentReply(c, me, { createdId: res[1].meta.last_row_id });
});

// 지지 보내기. 같은 반응을 다시 누르면 취소, 다른 반응을 누르면 바꾸기(남은 지지 수는 그대로).
app.post("/s/votes", async c => {
  const me = await student(c);
  if (!me) return bad(c, "다시 입장해 주세요", 403);
  if (me.status !== "open") return bad(c, me.status === "paused" ? "선생님이 잠시 멈췄어요" : "지금은 지지를 보낼 수 없어요", 409);
  const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
  const kind: Kind = isKind(b.kind) ? b.kind : "heart";
  const db = c.env.DB;
  const node = await db.prepare("SELECT * FROM nodes WHERE id = ? AND class_id = ? AND deleted = 0").bind(intIn(b.nodeId, 1, Number.MAX_SAFE_INTEGER, 0), me.id).first<NodeRow>();
  if (!node || node.author_id == null) return bad(c, "친구의 아이디어에만 지지를 보낼 수 있어요");
  if (node.author_id === me.pid) return bad(c, "내 아이디어에는 지지를 보낼 수 없어요");
  const had = await db.prepare("SELECT kind FROM votes WHERE node_id = ? AND participant_id = ?").bind(node.id, me.pid).first<{ kind: string }>();
  const prev: Kind | null = had ? (isKind(had.kind) ? had.kind : "heart") : null;
  const bump = db.prepare("UPDATE classes SET version = version + 1 WHERE id = ?").bind(me.id);
  let result: "added" | "removed" | "changed";
  if (prev === kind) {
    result = "removed";
    await db.batch([
      bump,
      db.prepare("DELETE FROM votes WHERE node_id = ? AND participant_id = ?").bind(node.id, me.pid),
      db.prepare(`UPDATE nodes SET votes = MAX(0, votes - 1), ${kind} = MAX(0, ${kind} - 1), ver = ${VER} WHERE id = ?`).bind(me.id, node.id),
      db.prepare(`UPDATE participants SET hearts = MAX(0, hearts - 1), ver = ${VER} WHERE id = ?`).bind(me.id, node.author_id),
    ]);
  } else if (prev) {
    result = "changed";
    await db.batch([
      bump,
      db.prepare("UPDATE votes SET kind = ? WHERE node_id = ? AND participant_id = ?").bind(kind, node.id, me.pid),
      db.prepare(`UPDATE nodes SET ${prev} = MAX(0, ${prev} - 1), ${kind} = ${kind} + 1, ver = ${VER} WHERE id = ?`).bind(me.id, node.id),
    ]);
  } else {
    const used = await db.prepare("SELECT COUNT(*) AS n FROM votes v JOIN nodes n ON n.id = v.node_id WHERE v.participant_id = ? AND n.deleted = 0").bind(me.pid).first<{ n: number }>();
    if ((used?.n ?? 0) >= me.vote_limit) return bad(c, "지지를 모두 썼어요. 보낸 지지를 다시 누르면 돌려받을 수 있어요", 409);
    result = "added";
    await db.batch([
      bump,
      db.prepare("INSERT INTO votes (node_id, participant_id, class_id, kind) VALUES (?, ?, ?, ?)").bind(node.id, me.pid, me.id, kind),
      db.prepare(`UPDATE nodes SET votes = votes + 1, ${kind} = ${kind} + 1, ver = ${VER} WHERE id = ?`).bind(me.id, node.id),
      db.prepare(`UPDATE participants SET hearts = hearts + 1, ver = ${VER} WHERE id = ?`).bind(me.id, node.author_id),
    ]);
  }
  return studentReply(c, me, { myVotes: await myVotes(db, me.pid), voteResult: result });
});

app.notFound(c => c.json({ error: "not found" }, 404));
app.onError((err, c) => {
  console.error(`[api] ${c.req.method} ${c.req.path} 500\n${describeError(err)}`);
  return c.json({ error: "잠시 뒤 다시 시도해 주세요" }, 500);
});

export default app;
