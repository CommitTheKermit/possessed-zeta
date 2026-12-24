# 포제스드 제타 (possessed-zeta)

제타 웹에서 대화하다가 상대 캐릭터의 속마음을 보고, 그 캐릭터가 되어 이야기를 이어 쓰는 크롬 확장 프로그램입니다.

캐릭터의 글은 Claude가 씁니다. 속마음 단추를 누르면 그때 화면에 그려져 있는 대화와 프롬프트가 중계 서버를 거쳐 Claude로 전달됩니다. API 키는 중계 서버에만 있습니다.

채팅 화면에는 이런 설명을 띄우지 않습니다. 이야기에 빠져 있는 사람을 깨우지 않으려고, 화면에 나오는 말은 오류까지도 이야기 안의 말로 씁니다.

## 쓰는 법

1. 마지막 답 아래 `이브의 속마음`을 누르면 그 캐릭터가 속으로만 한 생각이 나옵니다.
2. `이브로 계속하기`를 누르면 입력창이 그 캐릭터의 것으로 바뀝니다. 말이나 행동을 쓰면 Claude가 그 캐릭터의 1인칭 글로 옮기고 다음 일을 이어 씁니다.
3. `Guest로 돌아가기`를 누르면 있었던 일이 제타 입력창에 채워집니다. 고쳐서 직접 보내면 제타 대화에 남습니다.

빙의해서 읽은 글은 제타가 아니라 이 브라우저에만 남고, `이브로 있었던 동안`을 누르면 다시 볼 수 있습니다.

## 프롬프트 고치기

툴바의 유령 아이콘을 오른쪽 클릭하고 `옵션`을 누르면(왼쪽 클릭도 같습니다) Claude에게 보내는 부탁 다섯 개가 그대로 보입니다. 고쳐서 저장하면 다음에 쓰는 글부터 쓰입니다. 서버나 대화방을 새로 켤 필요가 없습니다.

고친 글은 이 브라우저에만 남습니다. 하나씩 `기본으로 되돌리기`를 누르거나, 비워 두고 저장하면 기본 글로 돌아갑니다. 기본 글은 `src/prompts.ts`에 있고, 여기를 바꾸면 확장 프로그램을 다시 만들어야 합니다.

## 설치

Node.js 23.6 이상이 필요합니다.

```bash
npm install && npm run build
```

1. 크롬 주소창에 `chrome://extensions`를 엽니다.
2. 오른쪽 위 `개발자 모드`를 켭니다.
3. `압축해제된 확장 프로그램을 로드합니다`를 누르고 이 저장소의 `dist` 폴더를 고릅니다.
4. 제타 대화방을 새로고침합니다.

## 중계 서버

확장 프로그램의 부탁을 받아 Claude를 부르는 서버입니다. 같은 코드를 이 컴퓨터에서도, 수파베이스에서도 돌릴 수 있습니다. 그냥 만든 확장 프로그램은 수파베이스에 올려 둔 서버를 부르므로, 따로 켤 것이 없습니다.

### 이 컴퓨터에서

`.env.example`을 `.env`로 복사해 `ANTHROPIC_API_KEY`를 적고, 쓰는 동안 켜 둡니다. 확장 프로그램은 이 서버를 부르게 다시 만듭니다.

```bash
npm run relay
```

```bash
RELAY_URL=http://127.0.0.1:8787 npm run build
```

| 설정 | 뜻 | 적지 않으면 |
| --- | --- | --- |
| `MODEL` | 글을 쓰는 모델 | `claude-haiku-5-5` |
| `DAILY_USD` | 하루에 쓸 수 있는 돈(달러, 어림값). 넘으면 그날은 Claude를 부르지 않는다 | `1` |
| `PORT` | 서버 포트. 바꾸면 `RELAY_URL=http://127.0.0.1:포트 npm run build`로 다시 만든다 | `8787` |

부를 때마다 `logs/calls.jsonl`에 시각, 한 일, 모델, 토큰 수, 걸린 시간, 어림한 비용, 결과를 한 줄로 남깁니다. 대화 본문은 남기지 않습니다.

### 수파베이스에서

기록은 `calls` 표에 같은 모양으로 쌓이고, 하루 한도는 한국 시간으로 셉니다. 처음 한 번은 이렇게 올립니다.

1. 수파베이스에서 프로젝트를 만들고(지역은 나중에 못 바꾸니 서울 `ap-northeast-2`로), [Edge Function Secrets](https://supabase.com/dashboard/project/_/functions/secrets)에 `ANTHROPIC_API_KEY`를 적습니다. `MODEL`과 `DAILY_USD`도 여기에 적을 수 있습니다.
2. 표와 함수를 올립니다.

   ```bash
   npx supabase login
   npx supabase link --project-ref 프로젝트ID
   npx supabase db push --remote
   npx supabase functions deploy relay
   ```

3. 확장 프로그램이 그 주소를 부르게 다시 만듭니다.

   ```bash
   RELAY_URL=https://프로젝트ID.supabase.co/functions/v1/relay npm run build
   ```

주소는 누구나 알 수 있고 확장 프로그램인 척 부를 수도 있습니다. 그래서 하루 한도를 두고, Claude Console에서도 이 키의 워크스페이스에 월 지출 한도를 겁니다. 하루 한도는 부르기 전에 보므로, 여러 부탁이 한꺼번에 오면 조금 넘을 수 있습니다.

무료 프로젝트는 일주일쯤 DB를 쓰지 않으면 멈출 수 있습니다.

### 글이 나오지 않을 때

화면에 `눈앞이 흐려졌어요`가 나오면 서버의 오류를 봅니다. 이 컴퓨터에서는 서버를 켠 터미널에, 수파베이스에서는 대시보드의 Edge Functions 로그와 `calls` 표의 `result`에 남습니다.

## 코드

| 파일 | 하는 일 |
| --- | --- |
| `src/session.ts` | 지금 누구의 눈으로 보고 있는지와 그 규칙. 화면을 모른다 |
| `src/speech.ts` | `@화자: 글`, `*행동*` 표기 |
| `src/writer.ts` | 캐릭터의 글을 쓰는 쪽의 약속(`Writer`) |
| `src/relay-writer.ts`, `src/background.ts` | 그 약속을 중계 서버에 부탁해서 지킨다 |
| `src/zeta.ts` | 제타 화면을 읽고 만지는 유일한 곳. 제타가 바뀌면 여기만 고친다 |
| `src/view.ts`, `src/style.css` | 끼워 넣는 조각의 모양 |
| `src/store.ts` | 끝난 빙의와 고친 프롬프트를 브라우저에 저장 |
| `src/prompts.ts` | Claude에게 하는 부탁의 기본 글. 글의 맛은 여기서 바꾼다 |
| `static/prompts.html`, `src/prompts-page.ts`, `src/prompts-page.css` | 프롬프트를 고치는 옵션 화면 |
| `static/icons/icon.svg` | 아이콘 원본. 옆의 PNG는 이것을 그 크기로 그린 것 |
| `src/content.ts` | 위를 잇는 흐름. 제타가 다시 그리면 빠진 조각을 다시 붙인다 |
| `server/prompts.ts` | 부탁에 이름과 지금까지의 글을 채운다 |
| `server/claude.ts` | Claude를 불러 `Writer`를 지킨다. 거절과 끊긴 답을 가린다 |
| `server/ledger.ts` | 호출 기록의 모양(`Ledger`)과 비용 어림 |
| `server/file-ledger.ts`, `server/db-ledger.ts` | 기록과 하루 한도. 파일에 적는 것과 수파베이스 표에 적는 것 |
| `server/relay.ts` | `Writer`를 HTTP로 내놓는다. 확장 프로그램에서 온 부탁만 받는다 |
| `server/main.ts`, `server/node.ts` | 위를 이어 이 컴퓨터에서 켠다 |
| `supabase/functions/relay/index.ts` | 위를 이어 수파베이스에서 켠다 |
| `supabase/migrations/` | `calls` 표 |

지키는 것: 제타 서버를 직접 부르지 않고, 메시지를 대신 보내지 않습니다.

## 시험

```bash
npm run check && npm test && npm run e2e
```

시험은 가짜 응답을 써서 Claude를 부르지 않습니다. `e2e`는 확장 프로그램을 시험용 크롬에 띄우고, 제타 주소에 `test/fake-zeta`의 흉내 화면을 돌려줍니다. 시험용 크롬이 없으면 `npx playwright install chromium`으로 받거나, 있는 것의 경로를 `CHROMIUM_PATH`로 줍니다.
