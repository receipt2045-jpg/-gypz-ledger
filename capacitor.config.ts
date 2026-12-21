import type { CapacitorConfig } from '@capacitor/cli'

// 두 가지로 만든다 (2026-12-18)
//  - 기본: 앱이 moabuli.com을 불러온다 — 사이트를 배포하면 앱 화면도 바뀐다. 지금 안드로이드 앱
//    (설계: docs/superpowers/specs/2026-10-31-hybrid-android-shell-design.md)
//  - MOABULI_BUNDLED=1: 화면 파일(dist)을 앱에 담는다 — 아이폰 앱. 애플은 웹사이트만 띄우는 앱을 반려한다(4.2).
//    `npm run build` 뒤에 `MOABULI_BUNDLED=1 npx cap sync ios`. 주소가 바뀌는 곳은 src/lib/site.ts가 맞춘다.
const bundled = process.env.MOABULI_BUNDLED === '1'

const remoteServer: CapacitorConfig['server'] = {
  // 시작 주소에 경로·?src=app·#/를 붙이지 않는다 — 붙어 있으면 기기에 따라 앱 기능(브리지)이
  // 화면 속 다른 페이지(iframe)에도 열릴 수 있었다 (보안 점검 19번, 2026-12-08). 앱 유입 표시는 lib/source.ts가 한다.
  url: 'https://moabuli.com',
  errorPath: 'offline.html',
  // '*.supabase.co'는 남의 Supabase 주소까지 앱 기능을 쓸 수 있는 곳으로 만들었다 — 우리 주소 하나만 (보안 점검 18번)
  allowNavigation: ['moabuli.com', 'www.moabuli.com', 'sygmpteafxlrhfbipkep.supabase.co'],
}

// 앱에 담은 화면: moabuli.com으로 넘어가지 않는다(넘어가면 앱 밖 브라우저로) — 링크는 nativeShell이 앱 안 화면으로 돌린다
const bundledServer: CapacitorConfig['server'] = {
  allowNavigation: ['sygmpteafxlrhfbipkep.supabase.co'],
}

const config: CapacitorConfig = {
  appId: 'moabuli.app',
  appName: '모아불리',
  webDir: bundled ? 'dist' : 'android-web',
  server: bundled ? bundledServer : remoteServer,
  android: { backgroundColor: '#F2F4F6' },
  // 아이패드도 낸다(2026-12-21 결영 "아이패드도 해야지"). 아이패드는 기본값이면 맥 사파리인 척(데스크톱 모드)해서
  // 아이폰과 다르게 동작할 수 있다 — 모바일 모드로 맞춘다. 화면 너비로 나뉘는 배치(1024px부터 PC 왼쪽 메뉴)는 그대로.
  ios: { backgroundColor: '#F2F4F6', preferredContentMode: 'mobile' },
  plugins: {
    // 구글 로그인(아이폰 앱은 Apple도)만 쓴다 — facebook을 끄면 Facebook SDK와 광고 ID·AdServices 권한이 앱에 안 들어간다.
    // 이 값은 `npx cap sync` 때 플러그인 쪽 gradle.properties로 옮겨지므로, 빌드 전에 꼭 sync한다.
    // apple은 아이폰 앱을 만들 때만 켠다(2026-12-20) — 안드로이드 앱에는 넣지 않는다.
    SocialLogin: {
      providers: { google: true, facebook: false, apple: bundled, twitter: false },
    },
    // 앱을 열어 둔 채로도 알림이 뜨게 한다(기본값은 앱이 켜져 있으면 안 보여 준다)
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}
export default config
