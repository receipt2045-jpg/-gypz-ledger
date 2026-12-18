/**
 * 꾹 눌러서 순서 바꾸기 (2026-12-18 결영 "예산 짤 때 항목을 꾹 누르면 순서 변경").
 *
 * 항목을 0.45초 누르고 있으면 들리고(살짝 떨림), 그대로 위아래로 끌면 옆 항목의 가운데를
 * 넘을 때마다 한 칸씩 자리를 바꾼다. 손을 떼면 onDone.
 * 금액 칸·버튼을 누를 땐 시작하지 않고, 누르는 동안 손가락이 움직이면(화면 넘기기) 취소한다.
 * 끄는 동안엔 화면이 같이 넘어가지 않게 touchmove를 막는다.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

export const HOLD_MS = 450;
const SLOP = 8;

/** 끄는 손가락 위치(y)에 맞춰 한 칸 올릴지(-1)·내릴지(1) — 옆 항목 가운데를 넘었을 때만 */
export function stepFor(y: number, idx: number, centers: number[]): -1 | 0 | 1 {
  if (idx > 0 && y < centers[idx - 1]) return -1;
  if (idx < centers.length - 1 && y > centers[idx + 1]) return 1;
  return 0;
}

const blocked = (t: EventTarget | null) =>
  t instanceof Element && !!t.closest("input, textarea, select, button, a");

export function useHoldToReorder(opts: {
  ids: string[];
  onMove: (id: string, dir: -1 | 1) => void;
  onDone: () => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const latest = useRef(opts);
  latest.current = opts;
  const rows = useRef(new Map<string, HTMLElement>());
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const begin = useCallback((e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || blocked(e.target)) return;
    cleanup.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;

    const stopScroll = (ev: TouchEvent) => ev.preventDefault();
    const move = (ev: PointerEvent) => {
      if (!active) {
        if (
          Math.abs(ev.clientX - startX) > SLOP ||
          Math.abs(ev.clientY - startY) > SLOP
        )
          finish();
        return;
      }
      const { ids, onMove } = latest.current;
      const idx = ids.indexOf(id);
      const centers = ids.map((k) => {
        const r = rows.current.get(k)?.getBoundingClientRect();
        return r ? r.top + r.height / 2 : 0;
      });
      const dir = stepFor(ev.clientY, idx, centers);
      if (dir) onMove(id, dir);
    };
    const finish = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      document.removeEventListener("touchmove", stopScroll);
      cleanup.current = null;
      if (active) {
        active = false;
        setDragging(null);
        latest.current.onDone();
        // 끌기를 마친 손을 떼면 그 자리 클릭이 따라온다 — 이름 누르기(카테고리 바꾸기)로 번지지 않게 삼킨다
        const swallow = (ev: Event) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        window.addEventListener("click", swallow, {
          capture: true,
          once: true,
        });
        window.setTimeout(
          () => window.removeEventListener("click", swallow, { capture: true }),
          0,
        );
      }
    };
    const timer = window.setTimeout(() => {
      active = true;
      setDragging(id);
      document.addEventListener("touchmove", stopScroll, { passive: false });
      navigator.vibrate?.(15);
    }, HOLD_MS);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    cleanup.current = finish;
  }, []);

  const bind = (id: string) => ({
    ref: (el: HTMLElement | null) => {
      if (el) rows.current.set(id, el);
      else rows.current.delete(id);
    },
    onPointerDown: (e: ReactPointerEvent) => begin(e, id),
    // 꾹 누를 때 폰이 띄우는 복사·선택 메뉴를 막는다
    onContextMenu: (e: {
      preventDefault: () => void;
      target: EventTarget | null;
    }) => {
      if (!blocked(e.target)) e.preventDefault();
    },
    style: { WebkitTouchCallout: "none", userSelect: "none" } as CSSProperties,
  });

  return { dragging, bind };
}
