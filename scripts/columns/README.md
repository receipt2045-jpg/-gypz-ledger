# 결영이네 칼럼 올리기 (moabuli.com/column/<번호>)

칼럼 목록은 `src/lib/columns.json`, 본문은 `public/columns/<번호>.json`, 카톡 미리보기 그림은
`public/og/column/<번호>.jpg`, 자료 나눔 목록 표지는 `public/thumbs/column-<번호>.jpg`(2026-12-08~ 사진 + 페이퍼로지 한 줄, 단어 하나 파란색). 화면은 `src/pages/Column.tsx`, 본문 모양(블록)은 `src/lib/columns.ts`의 `ColumnBlock`.

## A. 원고를 받아 모아불리에 바로 올리기 (2026-12-02~, 결영: "원고를 주면 너가 대신 올려줘")

카페를 거치지 않는다. 카페에는 올리지 않는다(크롬 연결 도구가 네이버 카페를 막고, 대신 게시하는 건 결영 몫).

1. 원고에서 받을 것: 제목, 게시판(부동산·주식·부자 마인드·절약·부수입), 쓴 사람(결영이네·머니그랩),
   썸네일 큰 글씨 2줄(없으면 제목에서 뽑아 확인받기), 본문, 사진(대화에 첨부된 파일).
2. 번호: `columns.json`에서 `source: "moabuli"`인 글 중 가장 큰 번호 + 1, 첫 글은 **100001**.
3. `public/columns/<번호>.json` — `{ id, title, blocks }`. 블록 규칙(카페 글과 같은 틀):
   - 번호 소제목 `{ t: 'h', no, text }` — "1. ○○" 줄
   - 문단 `{ t: 'p', s: ['보통', '굵게', '보통', …] }` (짝수 칸 보통·홀수 칸 굵게), 강조 문장은 `em: true`
   - 끝의 "정리하면" + 번호 목록 → `{ t: 'sum', title: '정리하면', items: [...] }`
   - 표 `{ t: 'table', rows }`, 설명 상자 `{ t: 'box', lines }`, 흐름(↓) `{ t: 'flow', steps }`
   - 사진 `{ t: 'img', src: '/columns/img/<번호>/<n>.jpg', cap? }` — 첨부 사진은 `public/columns/img/<번호>/`에 넣는다
     (사이트 보안 설정상 우리 주소 사진은 그냥 열린다)
   - 인사말·"렛츠고"·해시태그는 뺀다. 원고 문장은 고치지 않는다(맞춤법만, 고치면 결영에게 알린다).
4. `columns.json`에 한 줄 더하기: `{ id, title, sub(첫 문단 90자), date, board, category, writer, minutes, coverText, source: "moabuli" }`
   - category: 부동산 → 내집마련, 주식·부자 마인드 → 재테크, 절약·부수입 → 짠테크
5. 썸네일·미리보기 그림: `node scripts/columns/og-cards.cjs <번호>` (크롬이 있는 PC에서. 글꼴은 저장소에 있다)
   - 글씨는 `scripts/columns/thumb-photos.json`의 `tags`에 `"<번호>": ["짧은 한 줄", "파란 단어"]`로 적는다.
     아래 제목을 되풀이하지 않는 10자 안팎 한 줄(예: `["엔비디아 31.5%", "31.5%"]`), 파란 단어는 그 줄 안에 그대로 있는 말. 지어서 결영에게 확인받는다
   - 사진은 제목 주제로 알아서 고른다. 바꾸려면 같은 파일 `columns`에 `"<번호>": "photo-…"`(Unsplash 무료 사진 주소)
6. `npx vitest run src/lib/columns.test.ts` → 커밋·푸시 → moabuli.com/column/<번호> 열리는지·카톡 카드 확인 → 결영에게 링크.

## B. 카페에 올라온 글 옮기기

```
node scripts/columns/fetch-cafe.cjs      # 새 글을 .cache/cafe에 받고 cafe-ids.txt에 더한다
node scripts/columns/cafe-import.cjs     # 카페 HTML → public/columns·columns.json (moabuli 글·표지 글씨는 그대로)
node scripts/columns/cover-text.cjs      # 썸네일 큰 글씨 — 새 글은 카페 표지 사진을 보고 cover-text.cjs의 T 표에 적어 준다
node scripts/columns/og-cards.cjs 1648   # 새 글 미리보기 그림
```

`.cache`가 비어 있으면(다른 PC) `cafe-ids.txt`의 번호로 fetch-cafe를 다시 돌리면 된다 — 지금은 목록에 없는 글만 받으니,
처음부터 다시 만들 땐 `.cache/cafe/<번호>.json`을 카페 글 API로 받아야 한다(fetch-cafe.cjs 안 주소 참고).
`arts.json`(귀여운 그림 SVG)이 바뀌면 `npx esbuild scripts/columns/arts-entry.tsx --bundle --platform=node --jsx=automatic`로 다시 뽑는다.

## C. 노션 「모아불리 칼럼 원고함」에서 자동으로 올리기 (2026-12-14~, 결영: "남편이 쉽게 쓸 수 있게")

남편(머니그랩)은 지피티로 원고를 쓰고 노션 원고함에 붙여넣은 뒤 상태를 **올려줘**로 바꾼다.
클라우드 예약 작업 「모아불리 · 칼럼 원고함 올리기」가 매시 정각(08~23시)에 이 순서를 그대로 한다.

- 원고함 페이지: https://app.notion.com/p/43645262f37a81758c80ca561f2f8067
- 원고 표(데이터 소스): `collection://43645262-f37a-81ac-912a-000b910263cf`
- 칸: 제목 · 상태(쓰는 중/올려줘/올리는 중/올라감/확인 필요) · 게시판 · 쓴 사람 · 썸네일 큰 글씨 · 목록 한 줄 · 링크 · 칼럼 번호 · 메모

1. 원고 표에서 상태가 **올려줘**인 줄을 모두 찾는다. 없으면 아무것도 하지 않고 끝낸다(커밋·푸시도 없음).
2. 한 줄씩: 먼저 상태를 **올리는 중**으로 바꾼다(다음 회차가 같은 원고를 또 집지 않게).
3. 페이지 본문을 읽는다. 칸이 비어 있으면 본문 맨 위 줄에서 채운다:
   `제목:` → 제목, `게시판:` → 게시판, `썸네일 큰 글씨:` → 다음 두 줄. 이 머리 줄과 `---` 줄은 본문에서 뺀다.
   - 쓴 사람이 비어 있으면 **머니그랩**.
   - 게시판이 없거나 다섯 개(부동산·주식·부자 마인드·절약·부수입) 중 하나가 아니면 → 상태 **확인 필요**, 메모 "게시판을 골라 주세요". 다음 줄로.
   - 본문이 300자보다 짧으면 → **확인 필요**, 메모 "본문이 너무 짧아요".
   - 썸네일 큰 글씨가 없으면 제목에서 두 줄을 뽑고, 목록 한 줄(10자 안팎, 파란 단어 하나)도 지어서 그 칸에 적어 둔다.
4. 번호: 노션 줄에 **칼럼 번호**가 이미 있으면 그 번호로 덮어쓴다(고쳐서 다시 올린 경우 — 그 번호의 `public/og/column/<번호>.jpg`,
   `public/thumbs/column-<번호>.jpg`를 지워서 그림을 새로 만들게 한다). 없으면 A-2 규칙(`source: "moabuli"` 최대 번호 + 1, 첫 글 100001).
5. A-3·A-4 규칙대로 `public/columns/<번호>.json`과 `src/lib/columns.json` 한 줄을 만든다. 노션 본문 → 블록:
   - `1. ○○`처럼 번호로 시작하는 짧은 줄, 또는 노션 제목 블록 → `{ t: 'h', no, text }`
   - 문단 → `{ t: 'p', s: [...] }` (노션의 **굵게**를 홀수 칸으로)
   - 끝의 "정리하면" + 목록 → `sum`, 노션 표 → `table`, 콜아웃 → `box`
   - 사진 (2026-12-14~): 클라우드는 노션 사진을 직접 받지 못한다(로그인 필요). 사진 파일은 만들지 말고
     **받을 목록** `public/columns/img/<번호>/_fetch.json`만 남긴다. GitHub `column-publish`가
     `scripts/columns/fetch-photos.cjs`로 받아 1200px jpg로 줄이고(위치 정보 지움) 목록을 지운다.
     목록 모양: `[{ "file": "1.jpg", "notion": "<사진 블록 id>" }, { "file": "2.jpg", "unsplash": "photo-…" }]`
     본문에는 그 자리에 `{ t: 'img', src: '/columns/img/<번호>/<n>.jpg', cap? }` 블록을 넣는다(번호는 1부터 본문 순서).
     - 노션에 붙인 사진 → `notion`: fetch 결과의 `notion-file-block://<페이지>/<블록 id>?…`에서 블록 id.
       `[사진 N: …]`·`[사진: …]` 줄 바로 아래 사진(대개 지피티가 만든 그림)이면 `cap`은 넣지 않는다.
       `[내 사진: …]` 줄 바로 아래 사진이면 그 줄의 설명을 `cap`으로(짧게, 원고 말 그대로).
     - `[사진 N: 설명]`·`[사진: 설명]` 줄인데 아래에 붙인 사진이 없으면 → `unsplash`: `thumb-photos.json`의 `topics`에서 설명에 가장 맞는 묶음의 사진 하나.
       같은 칼럼 썸네일 사진(`tags`·번호 순번으로 정해짐)과 겹치지 않게, 한 칼럼 안에서도 겹치지 않게. 얼굴 나온 사진은 쓰지 않는다. `cap`은 넣지 않는다.
     - `[내 사진: …]` 줄인데 아래에 사진이 없으면 그 자리는 비우고 메모에 "내 사진 자리 N곳이 비어 있어요".
     - `[사진 N: …]`·`[사진: …]`·`[내 사진: …]` 줄 자체는 **본문 글로 올리지 않는다.**
     - `[사진]` 줄이 하나도 없고 붙인 사진도 없으면, 첫 소제목 앞에 `unsplash` 사진 한 장을 넣는다.
   - **원고 문장은 고치지 않는다.** 인사말·"렛츠고"·해시태그·이모지 줄만 뺀다. 맞춤법을 고쳤으면 메모에 적는다.
   - date는 올리는 날(한국 시간), minutes는 글자 수 ÷ 500 올림.
6. `scripts/columns/thumb-photos.json`의 `tags`에 `"<번호>": ["목록 한 줄", "파란 단어"]`.
7. `COLUMN_OG_LATER=1 npx vitest run src/lib/columns.test.ts` 통과 확인. vitest가 없다고 나오면 먼저
   `npm ci --include=dev`(클라우드는 개발용 도구를 빼고 설치할 때가 있다). 실패하면 고치지 말고 **확인 필요** + 메모에 실패 이유 한 줄.
8. 칼럼 파일만 커밋해 `claude/column-<번호>` 브랜치로 푸시한다(main에 직접 푸시하지 않는다). GitHub `column-publish`가 그림을 만들고 main에 합친다.
   커밋 메시지: `칼럼: <제목> (<쓴 사람>, 노션 원고함)`
9. 1분마다 `git fetch -q origin main` 해서 `git cat-file -e origin/main:public/og/column/<번호>.jpg`가 되면(그림까지 만들어 main에 합쳐진 것) 노션 줄을 고친다:
   상태 **올라감**, 링크 `https://moabuli.com/column/<번호>`, 칼럼 번호, 메모 "올렸어요 (날짜 시각)". moabuli.com에는 그 뒤 1~2분 안에 뜬다.
   10분이 지나도 안 합쳐지면 상태는 **올리는 중**으로 두고 칼럼 번호를 적고, 메모에 "GitHub 자동 올리기(column-publish) 확인 필요".
10. 이 순서 밖의 일은 하지 않는다. 칼럼 파일 말고 다른 파일은 건드리지 않는다. 노션에서 원고함 밖의 페이지는 고치지 않는다.
