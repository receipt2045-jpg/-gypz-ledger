import type { CapacitorConfig } from '@capacitor/cli'

// 앱은 moabuli.com을 불러온다 — 사이트를 배포하면 앱 화면도 바뀐다 (설계: docs/superpowers/specs/2026-10-31-hybrid-android-shell-design.md)
const config: CapacitorConfig = {
  appId: 'moabuli.app',
  appName: '모아불리',
  webDir: 'android-web',
  server: {
    // 시작 주소에 경로·?src=app·#/를 붙이지 않는다 — 붙어 있으면 기기에 따라 앱 기능(브리지)이
    // 화면 속 다른 페이지(iframe)에도 열릴 수 있었다 (보안 점검 19번, 2026-12-08). 앱 유입 표시는 lib/source.ts가 한다.
    url: 'https://moabuli.com',
    errorPath: 'offline.html',
    // '*.supabase.co'는 남의 Supabase 주소까지 앱 기능을 쓸 수 있는 곳으로 만들었다 — 우리 주소 하나만 (보안 점검 18번)
    allowNavigation: ['moabuli.com', 'www.moabuli.com', 'sygmpteafxlrhfbipkep.supabase.co'],
  },
  android: { backgroundColor: '#F2F4F6' },
  plugins: {
    // 구글 로그인만 쓴다 — facebook을 끄면 Facebook SDK와 광고 ID·AdServices 권한이 앱에 안 들어간다.
    // 이 값은 `npx cap sync` 때 플러그인 쪽 gradle.properties로 옮겨지므로, 빌드 전에 꼭 sync한다.
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
    },
    // 앱을 열어 둔 채로도 알림이 뜨게 한다(기본값은 앱이 켜져 있으면 안 보여 준다)
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}
export default config
