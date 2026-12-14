import { useMemo } from 'react'
import { encode } from 'uqr'
import { inviteLink } from '../lib/invite'

/**
 * 초대 링크 QR — 배우자가 옆에 있으면 폰 카메라로 찍기만 하면 참여 화면으로 간다 (2026-12-14).
 * 코드를 받아 적는 단계가 병목이라(invite.ts 실측), 같이 있을 땐 그 단계를 아예 없앤다.
 */
export default function InviteQr({ code, size = 176 }: { code: string; size?: number }) {
  const { path, n } = useMemo(() => {
    const qr = encode(inviteLink(code), { ecc: 'M', border: 2 })
    let d = ''
    qr.data.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) d += `M${x} ${y}h1v1h-1z`
      }),
    )
    return { path: d, n: qr.size }
  }, [code])

  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label="초대 링크 QR 코드"
      className="rounded-btn bg-white"
    >
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#111" />
    </svg>
  )
}
