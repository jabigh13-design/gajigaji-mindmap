# 가지가지 · 실시간 협업 마인드맵

수업 시간에 선생님과 학생(한 반 최대 30명)이 각자 기기에서 한 마인드맵을 함께 키우는 웹앱입니다.
만든이: 박장정 선생님

## 들어 있는 것

- `src/` 화면(React). `pages/` 첫 화면·교사·학생 화면, `map/` 마인드맵 그리기, `components/` 팝업·시상식 등
- `worker/` 서버(Cloudflare Worker, Hono). 반·아이디어·지지 저장과 교사 로그인
- `schema.sql` 저장 구조(Cloudflare D1)
- `public/` 가지 캐릭터, 아이콘, 반응 그림(Microsoft Fluent Emoji, MIT, `public/reactions/LICENSE.txt`)
- `AGENTS.md` 화면별 기능과 정해진 규칙 메모

## 내 컴퓨터에서 실행하기

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:5173 을 엽니다. 처음 실행할 때 `schema.sql` 로 로컬 저장소가 만들어집니다.

## 인터넷에 올리기 (Cloudflare 계정이 있을 때)

1. `npx wrangler d1 create app` 으로 저장소를 만들고, 나온 `database_id` 를 `wrangler.jsonc` 에 넣습니다.
2. `npx wrangler d1 execute app --remote --file=schema.sql`
3. `npm run build` 후 `npx wrangler deploy`

## 교사 비밀번호

기본 비밀번호는 코드에 해시로만 들어 있습니다(`worker/auth.ts`). 앱의 교사 대시보드 「비밀번호 변경」에서 바꿀 수 있습니다.
