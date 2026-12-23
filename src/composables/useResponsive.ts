import { computed, ref, readonly } from 'vue'

export type LayoutMode = "mobile" | "tablet" | "desktop"

const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const viewportHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const isTouchDevice = ref(false)
let listenerAttached = false

function updateViewport() {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  if (typeof window.matchMedia === 'function') {
    isTouchDevice.value = window.matchMedia('(pointer: coarse)').matches
  }
}

const isCompactWidth = computed(() => viewportWidth.value < 768)
const isCompactHeight = computed(() => viewportHeight.value < 500)
/**
 * 统一移动端判定：
 * - 宽度 < 768px（含竖屏手机及窄窗口）
 * - 或高度 < 500px 且宽度 < 1024px（覆盖手机横屏，避免误切入桌面双行顶栏导致重叠）
 */
const isMobile = computed(() => isCompactWidth.value || (isCompactHeight.value && viewportWidth.value < 1024))
const layoutMode = computed<LayoutMode>(() => {
  if (isMobile.value) return 'mobile'
  if (viewportWidth.value < 1280) return 'tablet'
  return 'desktop'
})

export function useResponsive() {
  if (typeof window !== 'undefined' && !listenerAttached) {
    updateViewport()
    window.addEventListener('resize', updateViewport, { passive: true })
    window.addEventListener('orientationchange', updateViewport, { passive: true })
    listenerAttached = true
  }

  return {
    isMobile,
    isCompactWidth,
    isCompactHeight,
    isTouchDevice: readonly(isTouchDevice),
    viewportWidth: readonly(viewportWidth),
    viewportHeight: readonly(viewportHeight),
    layoutMode,
  }
}

export default useResponsive
