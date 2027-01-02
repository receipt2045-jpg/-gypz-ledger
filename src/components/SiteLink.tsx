import type { MouseEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { SITE, appRouteOf, bundledApp } from '../lib/site'

/**
 * 진짜 주소(href)가 있는 링크 (2027-01-02 검색 개선 S3).
 * 버튼으로 옮기면 검색 로봇이 따라갈 주소가 없어서 칼럼끼리 이어지지 않는다.
 * 누르면 앱 안에서 바로 바뀌고(새로고침 없음), 새 탭으로 열기·주소 복사도 된다.
 */

/** 검색엔진에 알려 준 주소와 같게 끝에 /를 붙인다 — 없으면 한 번 더 넘어간다 */
export const withSlash = (path: string) => (path.endsWith('/') ? path : `${path}/`)

export default function SiteLink({
  to,
  onOpen,
  className,
  children,
}: {
  /** 우리 사이트 경로 — /column/100003, /book/ */
  to: string
  /** 앱 안에서 여는 법을 따로 정할 때 */
  onOpen?: () => void
  className?: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const route = appRouteOf(SITE + to)
  const open = (e: MouseEvent) => {
    // 새 탭·새 창으로 여는 누름은 브라우저에 맡긴다
    if (route === null || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    if (onOpen) return onOpen()
    navigate(route.length > 1 ? route.replace(/\/+$/, '') : route)
    window.scrollTo(0, 0)
  }
  return (
    <a
      // 책·원팀처럼 따로 만든 페이지는 앱에 담겨 있지 않다
      href={route === null && bundledApp() ? SITE + to : withSlash(to)}
      onClick={open}
      className={className}
    >
      {children}
    </a>
  )
}
