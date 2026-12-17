# 모아불리 가계부 (moabuli.com)

Vite + React + TypeScript. `main`에 푸시하면 Cloudflare Pages가 1~2분 안에 moabuli.com에 올린다.
사용자와는 한국어(해요체)로 이야기한다. 결영(아내)과 머니그랩(남편) 두 사람이 이 저장소를 쓴다.

## 칼럼 올리기 — 원고를 받으면 (2026-12-02~)

"칼럼 올려줘"·"원고"라는 말과 함께 글·사진을 받으면 **`scripts/columns/README.md`의 A 순서대로** 올린다.

1. 시작 전에 꼭 최신본을 받는다: `git pull --rebase --autostash` (두 PC에서 같이 쓴다)
2. 원고에서 제목·게시판(부동산·주식·부자 마인드·절약·부수입)·쓴 사람·썸네일 큰 글씨 2줄을 확인한다.
   빠진 게 있으면 물어보고, 썸네일 글씨는 제목에서 뽑아 보여 주고 확인받는다.
   목록 썸네일에 들어갈 짧은 한 줄(제목을 되풀이하지 않는 10자 안팎, **띄어쓰기 포함 12자 넘으면 사이트 빌드가 깨진다**)과 파란 단어도 지어서 같이 확인받는다.
3. 원고 문장은 고치지 않는다(인사말·"렛츠고"·해시태그만 뺀다, 맞춤법을 고쳤으면 알려 준다).
4. 칼럼 파일만 바꾼다: `public/columns/`, `public/og/column/`, `public/thumbs/`, `src/lib/columns.json`,
   `scripts/columns/thumb-photos.json`(썸네일 한 줄 `tags`: `["짧은 한 줄", "파란 단어"]`). 다른 파일은 건드리지 않는다.
5. 확인: `npx vitest run src/lib/columns.test.ts src/lib/thumbs.test.ts` 가 통과해야 한다.
6. 그 파일들만 커밋해서 푸시한다 → 2분 뒤 `https://moabuli.com/column/<번호>` 를 열어 보고 링크를 알려 준다.
   커밋 메시지 예: `칼럼: 세제 개편안 단독 처리, 앞으로 집값 떨어질까? (머니그랩)`

### 클라우드(☁ 결영이네 - 자동화)에서 올릴 때 (2026-12-04~)

클라우드에는 크롬이 없어 썸네일·미리보기 그림(`og-cards.cjs`)을 못 만들고, main에 바로 푸시할 수도 없다. 그래서:

- 5번 확인은 `COLUMN_OG_LATER=1 npx vitest run src/lib/columns.test.ts src/lib/thumbs.test.ts` 로 한다(그림 검사만 건너뜀). 그림은 만들지 않는다.
- 6번은 지금 작업 중인 `claude/...` 브랜치에 푸시한다(main에 푸시하려고 애쓰지 않는다).
  GitHub의 `column-publish`가 그림을 만들고 테스트한 뒤 main에 합친다. 푸시하고 3~4분 뒤 링크를 열어 본다.
- 사진은 대화에 첨부된 걸 `public/columns/img/<번호>/`에 파일로 저장한다. 파일로 저장할 수 없으면
  사진 없이 올리고 "사진은 결영 PC에서 넣어야 해요"라고 알려 준다.

막히면(테스트 실패, 푸시 거절 등) 억지로 고치지 말고 무엇이 막혔는지 쉬운 말로 알려 준다.
