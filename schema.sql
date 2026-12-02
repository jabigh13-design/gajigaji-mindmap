-- 배포 때 BAZE 가 이 파일을 D1 에 적용한다. 바꿀 때는 기존 표를 지우지 말고 더하기만 한다.
CREATE TABLE IF NOT EXISTS rate_limit (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- 교사가 연 반(수업 한 번). version 은 반 안에서 무엇이 바뀔 때마다 1씩 오른다(실시간 동기화 기준).
-- status: open(진행) / paused(일시정지) / locked(잠금: 보기만) / ended(저장·종료)
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  teacher_key TEXT NOT NULL,
  name TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  vote_limit INTEGER NOT NULL DEFAULT 10,
  idea_limit INTEGER NOT NULL DEFAULT 10,
  -- 1 이면 학생 화면에서 작성자 이름을 숨긴다(선생님 화면은 언제나 보인다).
  anonymous INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  ceremony_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  ended_at TEXT
);
CREATE INDEX IF NOT EXISTS classes_code ON classes (code, status);
CREATE INDEX IF NOT EXISTS classes_teacher ON classes (teacher_key, created_at);

-- 입장한 학생. ideas·hearts 는 등록한 아이디어 수와 받은 지지 수(순위판용 누계).
CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id TEXT NOT NULL,
  student_no TEXT NOT NULL,
  name TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  ideas INTEGER NOT NULL DEFAULT 0,
  hearts INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS participants_student ON participants (class_id, student_no);
CREATE INDEX IF NOT EXISTS participants_ver ON participants (class_id, ver);

-- 마인드맵 노드. depth 1 = 교사가 만든 소주제(가지), 2 이상 = 학생 아이디어. 대주제는 classes.topic.
CREATE TABLE IF NOT EXISTS nodes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id TEXT NOT NULL,
  parent_id INTEGER,
  branch_id INTEGER,
  depth INTEGER NOT NULL,
  text TEXT NOT NULL,
  color INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL DEFAULT '',
  -- 학생이 고른 아이디어 모양: pill 동글, cloud 구름, bubble 말풍선, note 쪽지, hexagon 육각, burst 번쩍, ribbon 리본
  shape TEXT NOT NULL DEFAULT 'pill',
  author_id INTEGER,
  votes INTEGER NOT NULL DEFAULT 0,
  clap INTEGER NOT NULL DEFAULT 0,
  heart INTEGER NOT NULL DEFAULT 0,
  thumb INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  ver INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS nodes_ver ON nodes (class_id, ver);
CREATE INDEX IF NOT EXISTS nodes_author ON nodes (author_id);

-- 지지. 한 학생이 한 노드에 한 번, 반응은 clap(박수) / heart(하트) / thumb(따봉) 중 하나.
-- nodes.votes 는 합계, nodes.clap·heart·thumb 는 반응별 개수.
CREATE TABLE IF NOT EXISTS votes (
  node_id INTEGER NOT NULL,
  participant_id INTEGER NOT NULL,
  class_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'heart',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (node_id, participant_id)
);
CREATE INDEX IF NOT EXISTS votes_participant ON votes (participant_id);

-- 앱 전체 설정. teacher_password: 바꾼 선생님 비밀번호의 해시(없으면 기본 비밀번호).
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 선생님 로그인. token_hash 는 기기에 준 토큰의 SHA-256(토큰 자체는 저장하지 않는다).
CREATE TABLE IF NOT EXISTS teacher_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
