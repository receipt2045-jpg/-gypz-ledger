// 증권사 화면 캡처 → 종목·수량·가격 읽기 — Supabase Edge Function (2026-10-25)
//
// 앱이 { image: base64, mediaType }를 보낸다. Claude가 읽은 결과만 돌려주고 사진은 저장하지 않는다.
// 로그인한 사람만(Verify JWT 켬), 한 사람 하루 20번까지 — 비용이 나가는 호출이라.
// 설정(Secrets): ANTHROPIC_API_KEY (이미 있음)
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js'

const DAILY_LIMIT = 20
const MAX_BASE64 = 7_000_000 // 약 5MB 사진

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// 모르는 칸은 null 대신 ""·0으로 — 스키마를 단순하게 둔다
const SCHEMA = {
  type: 'object',
  properties: {
    screen: { type: 'string', enum: ['holdings', 'trades', 'unknown'] },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          code: { type: 'string' },
          market: { type: 'string', enum: ['KR', 'US'] },
          qty: { type: 'number' },
          price: { type: 'number' },
          current_price: { type: 'number' },
          value: { type: 'number' },
          cost: { type: 'number' },
          pnl: { type: 'number' },
          has_pnl: { type: 'boolean' },
          side: { type: 'string', enum: ['buy', 'sell', ''] },
          traded_on: { type: 'string' },
          confident: { type: 'boolean' },
        },
        required: [
          'name',
          'code',
          'market',
          'qty',
          'price',
          'current_price',
          'value',
          'cost',
          'pnl',
          'has_pnl',
          'side',
          'traded_on',
          'confident',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['screen', 'items'],
  additionalProperties: false,
}

const PROMPT = `증권사 앱 화면 캡처예요. 보이는 주식(국내·미국 주식, ETF)을 읽어 주세요.

- screen: 보유 잔고·포트폴리오 화면이면 "holdings", 체결·주문·거래 내역이면 "trades", 둘 다 아니면 "unknown"
- name: 화면에 보이는 종목명 그대로 (예: SK하이닉스, 애플, TIGER 미국S&P500). 이름 끝이 잘려 있으면 뒤를 짐작해서 채우지 말고 보이는 데까지 쓰고 끝에 "..."를 붙이세요
- code: 종목코드(6자리)나 티커(AAPL)가 화면에 보이면 그대로, 안 보이면 ""
- market: 한국 상장이면 "KR", 미국 상장이면 "US"
- qty: 보유 수량 또는 체결 수량. 소수점 주식이면 소수 그대로
- price: holdings면 평균단가(매입가), trades면 체결 단가. 미국 주식은 달러 금액(원화 환산 금액이 같이 있으면 달러를 쓰세요)
- current_price: 화면에 현재가가 보이면 그 값, 없으면 0
- price와 current_price가 화면에 안 적혀 있으면 계산하지 말고 0으로 두세요
- value: holdings에서 그 종목의 평가금액이 보이면 그 값, 없으면 0
- cost: holdings에서 그 종목의 매입금액(총액)이 보이면 그 값, 없으면 0
- pnl: holdings에서 그 종목의 평가손익 금액이 보이면 그 값(손실이면 마이너스), 없으면 0. 수익률(%)은 손익 금액이 아니에요
- has_pnl: pnl을 화면에서 읽었으면 true, 안 보여서 0으로 뒀으면 false
- 미국 주식의 value·cost·pnl은 달러로 보일 때만 적고, 원화로만 보이면 0(has_pnl은 false)
- side: trades일 때 매수 "buy" / 매도 "sell", holdings면 ""
- traded_on: trades일 때 체결 날짜 YYYY-MM-DD(연도가 없으면 올해), 아니면 ""
- confident: 숫자가 잘리거나 흐려서 확실하지 않으면 false. 숫자가 또렷하면 종목명이 잘려 있어도 true

계좌번호·이름·예수금·총 자산 같은 건 읽지 마세요. 주식이 하나도 안 보이면 items는 빈 배열로.`

interface ReadItem {
  market: string
  qty: number
  price: number
  current_price: number
  value: number
  cost: number
  pnl: number
  has_pnl: boolean
}

/** 평균단가·현재가가 화면에 없는 증권사가 있다 — AI는 읽기만 하고 나눗셈은 여기서 한다 */
function fillPrices({ value, cost, pnl, has_pnl, ...it }: ReadItem, screen: string) {
  if (screen !== 'holdings' || !(it.qty > 0)) return it
  const unit = it.market === 'US' ? 10000 : 100
  const per = (total: number) => Math.round((total / it.qty) * unit) / unit
  const paid = cost > 0 ? cost : has_pnl && value > 0 ? value - pnl : 0
  return {
    ...it,
    price: it.price > 0 ? it.price : paid > 0 ? per(paid) : 0,
    current_price: it.current_price > 0 ? it.current_price : value > 0 ? per(value) : 0,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: auth } = await db.auth.getUser(token)
    const user = auth?.user
    if (!user) return json({ error: 'login' }, 401)

    const { image, mediaType } = await req.json().catch(() => ({}))
    if (typeof image !== 'string' || !image || image.length > MAX_BASE64) {
      return json({ error: 'image' }, 400)
    }
    const media = ['image/jpeg', 'image/png', 'image/webp'].includes(mediaType)
      ? mediaType
      : 'image/jpeg'

    // 세기와 적기를 DB에서 한 번에 — 동시에 여러 번 보내면 한도를 넘던 것 (2026-12-08 보안 점검 16번).
    // 확인이 안 되면 AI를 부르지 않는다(비용이 나가는 호출)
    const { data: allowed, error: quotaErr } = await db.rpc('take_capture_quota', {
      p_user: user.id,
      p_limit: DAILY_LIMIT,
    })
    if (quotaErr) {
      console.error('[capture] quota', quotaErr)
      return json({ error: 'failed' }, 500)
    }
    if (allowed !== true) return json({ error: 'limit' }, 429)

    const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') })
    // deno-lint-ignore no-explicit-any
    const params: any = {
      // 2026-12-24 비용을 줄이려고 하이쿠로. 하이쿠는 fallbacks를 받지 않아 뺐다
      model: 'claude-haiku-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: media, data: image } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    }
    const res = await client.messages.create(params)
    if (res.stop_reason === 'refusal') return json({ screen: 'unknown', items: [] })
    const text = res.content.find((b: { type: string }) => b.type === 'text') as
      { text: string } | undefined
    const parsed = JSON.parse(text?.text ?? '{}')
    const screen = parsed.screen ?? 'unknown'
    return json({
      screen,
      items: (parsed.items ?? []).map((it: ReadItem) => fillPrices(it, screen)),
    })
  } catch (err) {
    console.error('[stock-capture]', err)
    return json({ error: 'failed' }, 500)
  }
})
