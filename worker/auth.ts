// 선생님 비밀번호와 로그인. 비밀번호는 PBKDF2 해시로만 다룬다: 기본 비밀번호도 해시만 코드에 두고,
// 바꾼 비밀번호는 app_settings.teacher_password 에 저장한다(그 줄을 지우면 기본 비밀번호로 돌아간다).
// 로그인하면 기기에 무작위 토큰을 주고, 서버에는 그 토큰의 해시만 남긴다(teacher_sessions).
import type { Context, Hono, MiddlewareHandler } from "hono";
import { type Bindings, bad, sameToken, sha256 } from "./lib";

const ITER = 100_000; // Workers 의 PBKDF2 상한
const DEFAULT_HASH = "pbkdf2$100000$51vQw6v9IxNenwDGi5XN5Q==$22ldDaI9VG++oauaFSsSX3YIvut9A3Jn6c/Ks2k/f4w=";
const SESSION_DAYS = 30;
const HEADER = "x-teacher-session";

type Ctx = Context<{ Bindings: Bindings }>;

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256));
}

async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${await pbkdf2(password, salt, ITER)}`;
}

async function verifyPassword(password: string, stored: string) {
  const [kind, iter, salt, hash] = stored.split("$");
  if (kind !== "pbkdf2" || !salt || !hash) return false;
  return sameToken(await pbkdf2(password, unb64(salt), Number(iter)), hash);
}

async function storedHash(db: D1Database) {
  const row = await db.prepare("SELECT value FROM app_settings WHERE key = 'teacher_password'").first<{ value: string }>();
  return row?.value || DEFAULT_HASH;
}

const newToken = () => b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, "");

async function startSession(db: D1Database) {
  const token = newToken();
  const expires = Date.now() + SESSION_DAYS * 86_400_000;
  await db.batch([
    db.prepare("DELETE FROM teacher_sessions WHERE expires_at < ?").bind(Date.now()),
    db.prepare("INSERT INTO teacher_sessions (token_hash, expires_at) VALUES (?, ?)").bind(await sha256(token), expires),
  ]);
  return token;
}

// 수업 화면은 1초마다 묻는다. 같은 토큰은 20초 동안 다시 확인하지 않는다(이 인스턴스 안에서만).
const recent = new Map<string, number>();

async function validSession(c: Ctx) {
  const token = c.req.header(HEADER) ?? "";
  if (!/^[A-Za-z0-9]{20,64}$/.test(token)) return null;
  const h = await sha256(token);
  if ((recent.get(h) ?? 0) > Date.now()) return h;
  const row = await c.env.DB.prepare("SELECT 1 FROM teacher_sessions WHERE token_hash = ? AND expires_at > ?").bind(h, Date.now()).first();
  if (!row) { recent.delete(h); return null; }
  if (recent.size > 500) recent.clear();
  recent.set(h, Date.now() + 20_000);
  return h;
}

// 틀린 비밀번호만 센다: 10분에 10번 틀리면 잠시 막는다(맞게 넣은 로그인은 세지 않는다).
const FAIL_LIMIT = 10, FAIL_WINDOW = 600;
async function failKey(c: Ctx) { return `pwfail:${await sha256(c.req.header("cf-connecting-ip") ?? "local")}`; }
async function tooManyFails(c: Ctx) {
  const now = Math.floor(Date.now() / 1000);
  const row = await c.env.DB.prepare("SELECT count, window_start FROM rate_limit WHERE key = ?").bind(await failKey(c)).first<{ count: number; window_start: number }>();
  return !!row && now - row.window_start < FAIL_WINDOW && row.count >= FAIL_LIMIT;
}
async function noteFail(c: Ctx) {
  const now = Math.floor(Date.now() / 1000);
  await c.env.DB.prepare(`INSERT INTO rate_limit (key, count, window_start) VALUES (?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN ? - window_start >= ? THEN 1 ELSE count + 1 END,
      window_start = CASE WHEN ? - window_start >= ? THEN excluded.window_start ELSE window_start END`)
    .bind(await failKey(c), now, now, FAIL_WINDOW, now, FAIL_WINDOW).run();
}

const OPEN = new Set(["/api/teacher/login"]);
const guarded = (path: string) => !OPEN.has(path) && (path === "/api/classes" || path.startsWith("/api/classes/") || path.startsWith("/api/teacher/"));

/** 선생님 화면이 부르는 곳(/api/classes…, /api/teacher/…)은 로그인한 기기만. 아니면 401. */
export const teacherOnly: MiddlewareHandler<{ Bindings: Bindings }> = async (c, next) => {
  if (guarded(c.req.path) && !(await validSession(c))) return c.json({ error: "선생님 비밀번호로 다시 들어와 주세요", auth: true }, 401);
  await next();
};

export function mountTeacherAuth(app: Hono<{ Bindings: Bindings }>) {
  app.post("/teacher/login", async c => {
    if (await tooManyFails(c)) return bad(c, "비밀번호를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요", 429);
    const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const password = typeof b.password === "string" ? b.password : "";
    if (!password) return bad(c, "비밀번호를 넣어 주세요");
    if (!(await verifyPassword(password, await storedHash(c.env.DB)))) { await noteFail(c); return bad(c, "비밀번호가 맞지 않아요", 403); }
    return c.json({ token: await startSession(c.env.DB) });
  });

  app.get("/teacher/session", c => c.json({ ok: true }));

  app.delete("/teacher/session", async c => {
    const h = await validSession(c);
    if (h) { recent.delete(h); await c.env.DB.prepare("DELETE FROM teacher_sessions WHERE token_hash = ?").bind(h).run(); }
    return c.json({ ok: true });
  });

  // 비밀번호 바꾸기: 지금 비밀번호를 한 번 더 확인한다. 바꾸면 다른 기기는 모두 새 비밀번호로 다시 들어와야 한다.
  app.post("/teacher/password", async c => {
    if (await tooManyFails(c)) return bad(c, "비밀번호를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요", 429);
    const b = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const current = typeof b.current === "string" ? b.current : "";
    const next = typeof b.next === "string" ? b.next : "";
    if (!(await verifyPassword(current, await storedHash(c.env.DB)))) { await noteFail(c); return bad(c, "지금 비밀번호가 맞지 않아요", 403); }
    if (next !== next.trim()) return bad(c, "비밀번호 앞뒤에는 빈칸을 넣을 수 없어요");
    if (next.length < 6 || next.length > 64) return bad(c, "새 비밀번호는 6자 이상 64자 이하로 정해 주세요");
    const db = c.env.DB;
    await db.batch([
      db.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES ('teacher_password', ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
        .bind(await hashPassword(next)),
      db.prepare("DELETE FROM teacher_sessions"),
    ]);
    recent.clear();
    return c.json({ token: await startSession(db) });
  });
}
