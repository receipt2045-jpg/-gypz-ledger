/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 구글 로그인(앱)용 웹 OAuth 클라이언트 ID — Supabase Google provider와 같은 값 */
  readonly VITE_GOOGLE_WEB_CLIENT_ID: string
  /** 아이폰 앱용 구글 클라이언트 ID (구글 클라우드 콘솔에서 iOS 유형으로 만든 것) */
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string
}
