// moabuli.com/api/auto-log/<내 전용 키> — 단축어에서 주소 하나만 붙여 넣으면 되게
import { forwardAutoLog, getNotAllowed } from '../../_lib/autoLogProxy'

interface Ctx {
  request: Request
  params: { key?: string | string[] }
}

export const onRequestPost = ({ request, params }: Ctx) => {
  const key = String(Array.isArray(params.key) ? params.key[0] : (params.key ?? ''))
  return forwardAutoLog(request, key)
}
export const onRequestGet = getNotAllowed
