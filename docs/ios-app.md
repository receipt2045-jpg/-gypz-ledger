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
3. 터미널로만 확인하려면: `cd ios/App && xcodebuild -project App.xcodeproj -scheme App -destination 'platform=iOS Simulator,name=iPhone 18 Pro' CODE_SIGNING_ALLOWED=NO build`
   - Node 26에서는 테스트를 `NODE_OPTIONS=--no-webstorage npx vitest run`으로 돌린다(저장소 기준은 `.nvmrc`의 24).

## 한 일 (2026-12-20, 브랜치 `ios/app-remaining`)
- [x] 화면이 시계·다이내믹 아일랜드 밑에 깔리던 것 — `SceneDelegate.swift`의 `SafeTopViewController`가 웹 화면을 시계 아래에서 시작하게 감싼다. 아래 홈 막대 자리는 `nativeShell.ts`가 아이폰에서만 `viewport-fit=cover`를 켜서 탭 막대가 띄운다.
- [x] 음성 입력 — 플러그인을 8.0.0으로 올려 아이폰 앱에도 들어간다. 아이폰은 말이 끝나도 스스로 멈추지 않아 `nativeSpeech.ts`가 1.8초 조용하면 멈춘다. 권한 문구는 `Info.plist`.
  - 안드로이드 앱도 다음 빌드부터 8.0.0이 들어간다(쓰는 방법은 같다). 빌드 뒤 음성 입력을 한 번 눌러 본다.
  - 실제 아이폰에서 말해 보는 확인은 아직 못 했다(시뮬레이터는 마이크 인식이 안 된다).
- [x] 상담 안내(`/consult`)의 그로블 결제 버튼 — 아이폰 앱에서만 숨긴다(`groble.ts`의 `payHidden`).
- [x] 원팀프로젝트 홍보(카드·띠·추천·버튼) — 아이폰 앱에서만 숨긴다(`groble.ts`의 `oneteamHidden`). 누르면 앱 밖 브라우저로 결제 버튼이 있는 원팀 상세가 열려서다. 원팀 이야기(`/story`)로 가는 띠도 같이 숨겼다. 상담 안내의 "여기서 결제"·"이미 결제하셨으면 신청서 쓰러 가기" 글도 2026-12-21부터 아이폰에서 숨긴다(신청 순서는 신청서부터, `ConsultInfo.tsx`의 `FLOW_APP`).
- [x] 카카오 로그인 (2026-12-21) — 아이폰 앱에서만. 앱 안 로그인 창 → `moabuli.com/?code=…` → 그 화면이 `moabuli://auth?code=…`로 앱에 넘김(`appReturn.ts`, `main.tsx`) → 앱이 로그인(`kakaoLogin.ts`, PKCE). 앱 주소 `moabuli://`는 `Info.plist`에 등록. **웹 쪽 넘기는 화면이 moabuli.com에 올라가 있어야 동작한다.** 안드로이드 앱은 아직 숨김.
  - 로그인 창은 아이폰의 로그인 전용 창(`SceneDelegate.swift`의 `WebAuthPlugin`, ASWebAuthenticationSession)을 쓴다. 앱 안 사파리 화면은 로그인 뒤 앱으로 저절로 넘어오지 못했다. 실제 아이폰(13 mini)에서 로그인되는 것을 확인했다(2026-12-21).
- [x] Apple로 로그인 코드 — `appleLogin.ts`, 로그인 화면 버튼. **Supabase에서 Apple 로그인을 켜야 버튼이 보인다.**
- [x] 구글 로그인 아이폰 코드 — `VITE_GOOGLE_IOS_CLIENT_ID`가 있어야 동작한다(없으면 "준비 중" 안내).
- [x] 권한 파일 `ios/App/App/App.entitlements` — 푸시·Apple 로그인·연결된 도메인(moabuli.com).
- [x] 카메라 권한 문구(`NSCameraUsageDescription`)·개인정보 매니페스트(`PrivacyInfo.xcprivacy`, 추적 안 함·수집 항목·UserDefaults/파일 시각 이유) (2026-12-21)
- [x] 아이콘·스플래시 — `scripts/make-icons.py`가 만든다(Pillow 필요).
- [x] 푸시는 아이폰에서 당분간 꺼 둠(`pushNative.ts`의 `pushSupported`) — 아래 2번을 하기 전엔 등록해도 알림이 안 간다.

## 남은 일 — 계정이 있어야 하는 것 (순서대로)
1. ~~Apple 개발자 계정·팀 고르기~~ — 했다(2026-12-21, 팀 ID `RSKNYJ2TU6`). 실제 아이폰에 올리려면 아이폰을 맥에 한 번 연결해 기기를 등록해야 한다(프로비저닝 프로파일이 그때 만들어진다).
2. ~~**Apple로 로그인**~~ — 했다(2026-12-21). Supabase Apple 공급자를 켜고 Client IDs에 `moabuli.app`을 넣었다. 실제 아이폰에서 로그인 확인. Client IDs 값이 번들 ID와 글자 하나라도 다르면 "Unacceptable audience in id_token" 오류가 난다.
   - developer.apple.com › Identifiers › `moabuli.app` › Sign In with Apple 체크
   - Supabase › Authentication › Providers › Apple 켜기 › Client IDs에 `moabuli.app` 입력(앱에서만 쓰면 Secret Key는 비워도 된다)
3. **구글 로그인**
   - 구글 클라우드 콘솔 › 사용자 인증 정보 › OAuth 클라이언트 ID 만들기 › 유형 iOS › 번들 ID `moabuli.app`
   - 받은 ID를 `.env.production`에 `VITE_GOOGLE_IOS_CLIENT_ID=…`로 넣는다
   - `Info.plist`에 `GIDClientID`(그 ID)와 URL 스킴(그 ID를 뒤집은 `com.googleusercontent.apps.…`)을 넣는다
   - Supabase › Providers › Google › Client IDs에 iOS ID를 쉼표로 덧붙인다
4. **푸시**
   - developer.apple.com › Keys › APNs 키(.p8) 만들기 → Firebase 콘솔 › 프로젝트 설정 › 클라우드 메시징 › Apple 앱에 올리기
   - Firebase에 iOS 앱(`moabuli.app`) 추가 → `GoogleService-Info.plist` 받아 `ios/App/App/`에 넣기
   - 그 뒤 코드: Firebase Messaging을 붙여 FCM 토큰을 받게 하고 `pushSupported`의 아이폰 막는 줄을 뺀다. 내보낼 때 `aps-environment`는 Xcode가 production으로 바꾼다.
5. **유니버설 링크** — 파일은 만들었다(2026-12-21): `public/.well-known/apple-app-site-association`, 팀 ID `RSKNYJ2TU6`. **main에 합쳐 moabuli.com에 올라가야** 동작한다.
   - 원팀·원팀 이야기·달력·안내·상담(`/consult`)·파일 주소는 앱으로 열지 않고 브라우저에 둔다. 나머지 moabuli.com 링크는 앱이 깔려 있으면 앱으로 열린다(안드로이드와 같다).
   - 확인: 배포 뒤 `https://moabuli.com/.well-known/apple-app-site-association` 이 JSON으로 열리는지, 실제 아이폰의 메모 앱에 링크를 적고 눌러 앱이 열리는지.
6. **심사 준비** — App Store Connect 개인정보 라벨, 심사용 계정(이메일·비밀번호), 스크린샷(아이폰 6.9인치 + 아이패드 13인치 — 2026-12-21 아이패드도 내기로 함, `TARGETED_DEVICE_FAMILY = "1,2"`, `preferredContentMode: 'mobile'`).

## 남은 일 — 정해야 하는 것
- [x] 새 칼럼 — 목록을 moabuli.com에서 받아 온다(2026-12-21, `lib/columnsLive.ts`, 빌드 때 `/columns/index.json`을 올림). 칼럼은 이제 앱 업데이트 없이 보인다.
- [x] 머니툰은 2026-12-21 모든 버전에서 뺐다(예전 `/money/…` 링크는 자료 목록 `/share`로 간다).
