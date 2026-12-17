# 아이폰 앱 (2026-12-18 시작)

## 방식
- 안드로이드 앱(지금): 앱이 moabuli.com을 불러온다 (`capacitor.config.ts` 기본값).
- 아이폰 앱: 화면 파일(`dist`)을 앱 안에 담는다 (`MOABULI_BUNDLED=1`). 애플은 웹사이트만 띄우는 앱을 반려한다(심사 기준 4.2).
- 주소가 moabuli.com이 아니게 되는 곳은 `src/lib/site.ts`가 맞춘다.
  - 칼럼 본문·사진·썸네일 → moabuli.com에서 받는다(`siteFile`). `/columns/*`는 `public/_headers`에서 CORS를 열어 뒀다.
  - 공유 링크·메일 인증 링크 → moabuli.com으로 만든다(`publicOrigin`).
  - moabuli.com 링크·앱 링크 → 앱 안 화면으로(`appRouteOf`, `nativeShell.ts`). 원팀·달력처럼 따로 만든 페이지는 앱 밖 브라우저로.

## 맥에서 할 일
1. `npm ci` → `npm run ios:sync` (꼭 이 명령으로 — 그냥 `npx cap sync`는 moabuli.com을 불러오는 설정이 들어간다)
2. `npx cap open ios` → Xcode에서 팀(개발자 계정) 고르고 시뮬레이터로 확인
3. 남은 일
   - [ ] 음성 입력 플러그인(`@capacitor-community/speech-recognition` 7.0.1)은 SPM을 지원하지 않아 아이폰 앱에 안 들어간다 → 새 버전으로 바꾸거나 아이폰에선 음성 입력 숨기기(`Confess.tsx`)
   - [ ] Apple로 로그인 (Supabase Apple 공급자 + `@capgo/capacitor-social-login`의 apple 켜기)
   - [ ] 푸시 알림: APNs 키를 Firebase에 등록, Xcode에서 Push Notifications 기능 켜기
   - [ ] 구글 로그인 iOS 클라이언트 ID
   - [ ] 유니버설 링크(apple-app-site-association) — 메일 링크가 앱으로 열리게
   - [ ] 앱 안에서 그로블 결제 링크 숨기기/문구 조정 (심사 3.1)
   - [ ] 아이콘·스플래시, 개인정보 라벨, 심사용 계정
   - [ ] 새 칼럼 목록·머니툰은 빌드에 들어가 있어서 앱 업데이트 전엔 안 보인다 → 라이브 업데이트 붙이기
