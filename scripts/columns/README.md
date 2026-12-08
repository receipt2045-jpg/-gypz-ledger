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
