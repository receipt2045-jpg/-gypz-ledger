import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import App, { preloadPage } from './App'
import { keepColumn, type ColumnBody } from './lib/columns'

/**
 * 배포할 때 화면을 글자까지 미리 그려 둔다 (2027-01-02 검색 개선 S2).
 * 전에는 주소를 열면 빈 칸이었다가 자바스크립트가 글을 불러와서, 검색 로봇이 본문을 못 읽는 일이 있었다.
 * vite.config.ts가 부르고, 앱은 이 글을 그대로 보여 주다가 이어받는다(main.tsx takeOver).
 */
export async function prerender(path: string, body?: ColumnBody): Promise<string> {
  const page = preloadPage(path)
  if (!page) throw new Error(`미리 그릴 수 없는 주소예요: ${path}`)
  await page
  if (body) keepColumn(body)
  return renderToString(
    <StaticRouter location={path}>
      <App />
    </StaticRouter>,
  )
}
