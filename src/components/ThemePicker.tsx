import { useState } from 'react'
import { Check } from 'lucide-react'
import Card from './Card'
import { PALETTES, readTheme, saveTheme, type Theme } from '../lib/theme'

const OPTIONS: [Theme, string][] = [
  ['blue', '파랑'],
  ['pink', '분홍'],
  ['yellow', '노랑'],
  ['purple', '보라'],
]

/** 설정 › 앱 색 (2026-12-24 결영: "분홍색으로 바꿀 수 있게 선택지 주자") */
export default function ThemePicker() {
  const [theme, setTheme] = useState(readTheme)
  return (
    <Card>
      <h2 className="text-[15px] font-bold text-ink">앱 색</h2>
      <p className="mb-3 mt-1 text-[12.5px] text-sub">이 기기에서만 바뀌어요. 부부가 서로 다른 색을 써도 돼요.</p>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={theme === key}
            onClick={() => {
              saveTheme(key)
              setTheme(key)
            }}
            className={`flex items-center gap-2.5 rounded-btn border-2 px-3.5 py-3 text-[14px] font-bold text-ink ${
              theme === key ? 'border-ink' : 'border-line'
            }`}
          >
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full"
              style={{ background: PALETTES[key].fill }}
            >
              {theme === key && <Check size={15} strokeWidth={3} />}
            </span>
            {label}
          </button>
        ))}
      </div>
    </Card>
  )
}
