// moabuli.com/api/auto-log — 키는 Authorization 헤더로 (설계안 원래 방식)
import { forwardAutoLog, getNotAllowed } from '../../_lib/autoLogProxy'

export const onRequestPost = ({ request }: { request: Request }) => forwardAutoLog(request)
export const onRequestGet = getNotAllowed
