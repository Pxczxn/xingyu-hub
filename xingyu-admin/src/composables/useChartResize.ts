import { onBeforeUnmount } from 'vue'

type ResizableChart = { resize: () => void } | null | undefined

/**
 * Automatically resizes ECharts instances when their container or window resizes
 * (e.g. sidebar collapse/expand, tablet orientation change, responsive grid reflow).
 */
export function useChartResize(getCharts: () => ResizableChart[]) {
  let frameId: number | null = null
  const observed = new Set<Element>()

  const scheduleResize = () => {
    if (frameId !== null) return
    frameId = window.requestAnimationFrame(() => {
      frameId = null
      for (const chart of getCharts()) {
        chart?.resize()
      }
    })
  }

  const observer =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          scheduleResize()
        })
      : null

  const observe = (...elements: Array<HTMLElement | null | undefined>) => {
    if (!observer) return
    for (const el of elements) {
      if (el && !observed.has(el)) {
        observed.add(el)
        observer.observe(el)
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', scheduleResize)
  }

  onBeforeUnmount(() => {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId)
      frameId = null
    }
    observer?.disconnect()
    observed.clear()
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', scheduleResize)
    }
  })

  return { observe, scheduleResize }
}
