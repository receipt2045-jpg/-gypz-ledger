import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/**
 * 다른 화면으로 가면 맨 위부터 보이게 (2027-01-02 점검: 홈을 내려 본 채 설정을 누르면 설정 중간이 열렸다).
 * 뒤로·앞으로 가기는 브라우저가 보던 자리로 되돌려 주니 건드리지 않는다.
 * 같은 화면 안에서 바뀌는 것(자료 나눔 분류 등)은 주소의 앞부분이 그대로라 그 화면이 알아서 한다.
 */
export default function ScrollReset() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useLayoutEffect(() => {
    // 앱 알림·링크는 주소의 #만 바꿔서 라우터엔 '뒤로 가기'로 보인다 — 그때는 기록 칸이 비어 있다
    if (type === 'POP' && window.history.state) return
    window.scrollTo(0, 0)
    // 주소가 바뀔 때만 — 같은 화면에서 이동 종류만 바뀐 건 아니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  return null
}
