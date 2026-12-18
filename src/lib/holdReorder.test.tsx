import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { HOLD_MS, stepFor, useHoldToReorder } from './holdReorder'

describe('stepFor', () => {
  const centers = [50, 150, 250]
  it('옆 항목 가운데를 넘어야 한 칸 옮긴다', () => {
    expect(stepFor(120, 1, centers)).toBe(0)
    expect(stepFor(40, 1, centers)).toBe(-1)
    expect(stepFor(260, 1, centers)).toBe(1)
    expect(stepFor(-10, 0, centers)).toBe(0) // 맨 위에서 더 위로는 없음
    expect(stepFor(400, 2, centers)).toBe(0)
  })
})

function List({ onDone }: { onDone: () => void }) {
  const [ids, setIds] = useState(['a', 'b', 'c'])
  const { dragging, bind } = useHoldToReorder({
    ids,
    onMove: (id, dir) =>
      setIds((prev) => {
        const i = prev.indexOf(id)
        const next = [...prev]
        ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
        return next
      }),
    onDone,
  })
  return (
    <ul>
      {ids.map((id) => (
        <li key={id} {...bind(id)} data-testid={id} data-dragging={dragging === id || undefined}>
          {id}
          <input aria-label={`${id} 금액`} />
        </li>
      ))}
      <p data-testid="order">{ids.join('')}</p>
    </ul>
  )
}

// jsdom엔 레이아웃이 없어서 줄마다 100px 높이로 둔다
function layout(container: HTMLElement) {
  container.querySelectorAll('li').forEach((li) => {
    li.getBoundingClientRect = () => {
      const idx = [...li.parentElement!.querySelectorAll('li')].indexOf(li)
      return { top: idx * 100, height: 100, bottom: idx * 100 + 100 } as DOMRect
    }
  })
}

afterEach(() => vi.useRealTimers())

describe('useHoldToReorder', () => {
  it('꾹 누른 뒤 끌면 순서가 바뀌고, 놓으면 onDone', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    const { getByTestId, container } = render(<List onDone={onDone} />)
    layout(container)
    fireEvent.pointerDown(getByTestId('a'), { button: 0, clientX: 10, clientY: 50 })
    act(() => vi.advanceTimersByTime(HOLD_MS))
    expect(getByTestId('a').dataset.dragging).toBe('true')
    layout(container)
    fireEvent.pointerMove(window, { clientX: 10, clientY: 160 })
    expect(getByTestId('order').textContent).toBe('bac')
    layout(container)
    fireEvent.pointerMove(window, { clientX: 10, clientY: 260 })
    expect(getByTestId('order').textContent).toBe('bca')
    fireEvent.pointerUp(window)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(getByTestId('a').dataset.dragging).toBeUndefined()
  })

  it('짧게 누르거나, 누르는 동안 움직이면(화면 넘기기) 시작하지 않는다', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    const { getByTestId, container } = render(<List onDone={onDone} />)
    layout(container)
    fireEvent.pointerDown(getByTestId('a'), { button: 0, clientX: 10, clientY: 50 })
    act(() => vi.advanceTimersByTime(100))
    fireEvent.pointerUp(window)
    act(() => vi.advanceTimersByTime(HOLD_MS))
    expect(getByTestId('a').dataset.dragging).toBeUndefined()

    fireEvent.pointerDown(getByTestId('a'), { button: 0, clientX: 10, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 10, clientY: 90 })
    act(() => vi.advanceTimersByTime(HOLD_MS))
    expect(getByTestId('a').dataset.dragging).toBeUndefined()
    expect(getByTestId('order').textContent).toBe('abc')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('금액 칸을 누를 땐 시작하지 않는다', () => {
    vi.useFakeTimers()
    const { getByLabelText, getByTestId } = render(<List onDone={() => {}} />)
    fireEvent.pointerDown(getByLabelText('a 금액'), { button: 0, clientX: 10, clientY: 50 })
    act(() => vi.advanceTimersByTime(HOLD_MS))
    expect(getByTestId('a').dataset.dragging).toBeUndefined()
  })
})
