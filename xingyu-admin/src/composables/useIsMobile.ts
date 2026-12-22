import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * Reactive viewport breakpoint detector powered by matchMedia.
 * Fires only when crossing the breakpoint (zero per-pixel resize overhead).
 */
export function useIsMobile(maxWidth = 768) {
  const query = `(max-width: ${maxWidth}px)`
  const isMobile = ref(typeof window !== 'undefined' ? window.matchMedia(query).matches : false)
  let mql: MediaQueryList | null = null

  const onChange = (event: MediaQueryListEvent) => {
    isMobile.value = event.matches
  }

  onMounted(() => {
    if (typeof window === 'undefined') return
    mql = window.matchMedia(query)
    isMobile.value = mql.matches
    mql.addEventListener('change', onChange)
  })

  onBeforeUnmount(() => {
    mql?.removeEventListener('change', onChange)
  })

  return isMobile
}
