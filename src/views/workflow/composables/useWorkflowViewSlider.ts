import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
  type Ref,
  type WritableComputedRef,
  type CSSProperties,
} from 'vue'

export type WorkflowPageView = "AB" | "BC"

interface UseWorkflowViewSliderOptions {
  pageView: WritableComputedRef<WorkflowPageView>
  isStackedLayout: Ref<boolean>
  contentBlockRef: Ref<HTMLElement | undefined>
  sliderRef: Ref<HTMLElement | undefined>
}

interface MotionTokens {
  easeEmphasized: string
  easeOut: string
  durationView: number
  durationViewRapid: number
  durationFast: number
}

const DEFAULT_MOTION_TOKENS: MotionTokens = {
  easeEmphasized: 'cubic-bezier(0.32, 0.72, 0, 1)',
  easeOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  durationView: 320,
  durationViewRapid: 210,
  durationFast: 140,
}

const INACTIVE_PANEL_OPACITY = 0.45
const RAPID_SWITCH_WINDOW_MS = 850
const WHEEL_THRESHOLD_PX = 48
const WHEEL_IDLE_RESET_MS = 160
const WHEEL_INERTIA_LOCK_MS = 380
const TOUCH_LOCK_DISTANCE_PX = 10
const TOUCH_COMMIT_RATIO = 0.26
const TOUCH_FLICK_VELOCITY = 0.35
const EDGE_RUBBER_RESISTANCE = 0.22

const parseCssMs = (raw: string, fallback: number) => {
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  if (trimmed.endsWith('ms')) {
    const val = Number.parseFloat(trimmed)
    return Number.isFinite(val) ? val : fallback
  }
  if (trimmed.endsWith('s')) {
    const val = Number.parseFloat(trimmed)
    return Number.isFinite(val) ? val * 1000 : fallback
  }
  return fallback
}

const readMotionTokens = (): MotionTokens => {
  if (typeof window === 'undefined') return DEFAULT_MOTION_TOKENS
  const rootStyle = window.getComputedStyle(document.documentElement)
  return {
    easeEmphasized: rootStyle.getPropertyValue('--app-ease-emphasized').trim() || DEFAULT_MOTION_TOKENS.easeEmphasized,
    easeOut: rootStyle.getPropertyValue('--app-ease-out').trim() || DEFAULT_MOTION_TOKENS.easeOut,
    durationView: parseCssMs(rootStyle.getPropertyValue('--app-duration-view'), DEFAULT_MOTION_TOKENS.durationView),
    durationViewRapid: parseCssMs(rootStyle.getPropertyValue('--app-duration-view-rapid'), DEFAULT_MOTION_TOKENS.durationViewRapid),
    durationFast: parseCssMs(rootStyle.getPropertyValue('--app-duration-fast'), DEFAULT_MOTION_TOKENS.durationFast),
  }
}

const readCurrentTranslateX = (el: HTMLElement): number => {
  const transform = window.getComputedStyle(el).transform
  if (!transform || transform === 'none') return 0
  try {
    return new DOMMatrixReadOnly(transform).m41
  } catch (err) {
    console.warn('[useWorkflowViewSlider] 读取当前位移矩阵失败:', err)
    return 0
  }
}

const readCurrentOpacity = (el: HTMLElement | null, fallback: number): number => {
  if (!el) return fallback
  const val = Number.parseFloat(window.getComputedStyle(el).opacity)
  return Number.isFinite(val) ? val : fallback
}

const clamp = (value: number, min: number, max: number) => {
  return Math.min(max, Math.max(min, value))
}

const hasScrollableHorizontalAncestor = (
  target: EventTarget | null,
  boundary: EventTarget | null,
  delta: number
) => {
  let el = target as HTMLElement | null
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const style = window.getComputedStyle(el)
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        // 仅当该内部容器在当前滚动方向上仍有余量时才让位给内部滚动
        if (delta > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1) {
          return true
        }
        if (delta < 0 && el.scrollLeft > 1) {
          return true
        }
      }
    }
    el = el.parentElement
  }
  return false
}

export function useWorkflowViewSlider(options: UseWorkflowViewSliderOptions) {
  const { pageView, isStackedLayout, contentBlockRef, sliderRef } = options

  const isAnimating = ref(false)
  const isDragging = ref(false)
  const dragX = ref(0)
  const dragProgress = ref<number | null>(null)
  const prefersReducedMotion = ref(false)

  let activeAnimations: Animation[] = []
  let lastSwitchTimestamp = 0
  let pendingFromState: {
    x: number
    travelPx: number
    opacityA: number
    opacityC: number
    fromDrag: boolean
  } | null = null
  let resizeObserver: ResizeObserver | null = null
  let reducedMotionQuery: MediaQueryList | null = null

  // 滚轮/触控板横向切换手势状态
  let wheelDeltaSum = 0
  let wheelLastDir = 0
  let wheelLastEventTime = 0
  let wheelLockedDir = 0
  let wheelUnlockTimer: ReturnType<typeof setTimeout> | undefined

  // 触摸横向拖拽状态（平板横屏/触屏桌面）
  let touchStartX = 0
  let touchStartY = 0
  let touchOriginX = 0
  let touchLastX = 0
  let touchLastTime = 0
  let touchVelocity = 0
  let touchTravelPx = 0
  let touchAxisLock: "none" | "x" | "y" = 'none'

  const getPanels = () => {
    const slider = sliderRef.value
    if (!slider) return { blockA: null, blockB: null, blockC: null }
    return {
      blockA: slider.querySelector<HTMLElement>('.block-a'),
      blockB: slider.querySelector<HTMLElement>('.block-b'),
      blockC: slider.querySelector<HTMLElement>('.block-c'),
    }
  }

  const getTravelDistance = () => {
    const slider = sliderRef.value
    const { blockB } = getPanels()
    if (!slider || !blockB) return 0
    return Math.max(0, slider.clientWidth - blockB.offsetWidth)
  }

  const clearActiveAnimations = () => {
    if (activeAnimations.length > 0) {
      activeAnimations.forEach((anim) => {
        try {
          anim.cancel()
        } catch (err) {
          console.warn('[useWorkflowViewSlider] 取消动效实例失败:', err)
        }
      })
      activeAnimations = []
    }
    isAnimating.value = false
  }

  const syncReducedMotion = () => {
    prefersReducedMotion.value = !!reducedMotionQuery?.matches
  }

  const runTransition = (
    targetView: WorkflowPageView,
    fromX: number,
    travelPx: number,
    fromOpacityA: number,
    fromOpacityC: number,
    fromDrag = false
  ) => {
    const slider = sliderRef.value
    if (!slider || isStackedLayout.value) return

    // 防止内部焦点意外滚动裁剪容器导致视觉偏移
    if (contentBlockRef.value && contentBlockRef.value.scrollLeft !== 0) {
      contentBlockRef.value.scrollLeft = 0
    }

    const { blockA, blockC } = getPanels()
    const tokens = readMotionTokens()
    const now = performance.now()
    const isRapidRepeat = !fromDrag && now - lastSwitchTimestamp < RAPID_SWITCH_WINDOW_MS
    lastSwitchTimestamp = now

    clearActiveAnimations()

    // 尊重系统“减少动态效果”：取消空间横移，仅对新出现面板做轻柔淡入
    if (prefersReducedMotion.value) {
      const enteringPanel = targetView === 'BC' ? blockC : blockA
      if (enteringPanel && typeof enteringPanel.animate === 'function') {
        isAnimating.value = true
        const fadeAnim = enteringPanel.animate(
          [{ opacity: 0.72 }, { opacity: 1 }],
          {
            duration: tokens.durationFast,
            easing: 'ease-out',
          }
        )
        activeAnimations = [fadeAnim]
        fadeAnim.onfinish = () => {
          if (activeAnimations.includes(fadeAnim)) {
            activeAnimations = []
            isAnimating.value = false
          }
        }
      }
      return
    }

    if (travelPx <= 0 || typeof slider.animate !== 'function') return

    const toX = targetView === 'BC' ? -travelPx : 0
    const distance = Math.abs(toX - fromX)
    if (distance < 0.5) return

    // 按剩余位移比例与连点频率动态压缩时长，确保打断与反复切换利落跟手
    const distanceRatio = clamp(distance / travelPx, 0, 1)
    const baseDuration = isRapidRepeat ? tokens.durationViewRapid : tokens.durationView
    const duration = Math.round(
      clamp(baseDuration * (0.42 + 0.58 * distanceRatio), tokens.durationFast, baseDuration)
    )

    isAnimating.value = true

    const newAnims: Animation[] = []
    const slideAnim = slider.animate(
      [
        { transform: `translate3d(${fromX}px, 0, 0)` },
        { transform: `translate3d(${toX}px, 0, 0)` },
      ],
      {
        duration,
        easing: tokens.easeEmphasized,
      }
    )
    newAnims.push(slideAnim)

    // 同步做轻柔的主次透明度过渡（纯合成属性），增强视觉焦点的交接感
    const targetOpacityA = targetView === 'AB' ? 1 : INACTIVE_PANEL_OPACITY
    const targetOpacityC = targetView === 'BC' ? 1 : INACTIVE_PANEL_OPACITY

    if (blockA && Math.abs(fromOpacityA - targetOpacityA) > 0.01) {
      newAnims.push(
        blockA.animate(
          [{ opacity: fromOpacityA }, { opacity: targetOpacityA }],
          {
            duration,
            easing: tokens.easeOut,
          }
        )
      )
    }
    if (blockC && Math.abs(fromOpacityC - targetOpacityC) > 0.01) {
      newAnims.push(
        blockC.animate(
          [{ opacity: fromOpacityC }, { opacity: targetOpacityC }],
          {
            duration,
            easing: tokens.easeOut,
          }
        )
      )
    }

    activeAnimations = newAnims
    const finishIfCurrent = () => {
      if (activeAnimations === newAnims) {
        activeAnimations = []
        isAnimating.value = false
      }
    }
    slideAnim.onfinish = finishIfCurrent
    slideAnim.oncancel = finishIfCurrent
  }

  // 在 DOM 更新前捕获实时视觉位置，再于同一帧微任务中启动合成器动画，实现无跳变可打断切换
  watch(
    pageView,
    (newVal, oldVal) => {
      if (newVal === oldVal || isStackedLayout.value) return
      const slider = sliderRef.value
      if (!slider) return

      const { blockA, blockC } = getPanels()
      // 在 DOM 变更前一次性读取位移与容器尺寸，避免 nextTick 中触发强制同步回流
      const snapshot = pendingFromState ?? {
        x: readCurrentTranslateX(slider),
        travelPx: getTravelDistance(),
        opacityA: readCurrentOpacity(blockA, oldVal === 'AB' ? 1 : INACTIVE_PANEL_OPACITY),
        opacityC: readCurrentOpacity(blockC, oldVal === 'BC' ? 1 : INACTIVE_PANEL_OPACITY),
        fromDrag: false,
      }
      pendingFromState = null
      clearActiveAnimations()

      nextTick(() => {
        runTransition(
          newVal,
          snapshot.x,
          snapshot.travelPx,
          snapshot.opacityA,
          snapshot.opacityC,
          snapshot.fromDrag
        )
      })
    },
    { flush: 'pre' }
  )

  // 布局模式切换时立即清理动画与拖拽状态，防止横竖屏/窄宽窗切换残影
  watch(isStackedLayout, () => {
    clearActiveAnimations()
    isDragging.value = false
    dragProgress.value = null
  })

  const clearWheelLockTimer = () => {
    if (wheelUnlockTimer !== undefined) {
      clearTimeout(wheelUnlockTimer)
      wheelUnlockTimer = undefined
    }
  }

  const refreshWheelLock = (dir: number) => {
    wheelLockedDir = dir
    clearWheelLockTimer()
    wheelUnlockTimer = setTimeout(() => {
      wheelLockedDir = 0
      wheelUnlockTimer = undefined
    }, WHEEL_INERTIA_LOCK_MS)
  }

  const handleWheel = (e: WheelEvent) => {
    if (isStackedLayout.value) return

    const isHorizontalScroll = Math.abs(e.deltaX) >= 4 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15
    const isShiftVerticalScroll = e.shiftKey && Math.abs(e.deltaY) >= 4 && Math.abs(e.deltaY) > Math.abs(e.deltaX)
    if (!isHorizontalScroll && !isShiftVerticalScroll) return

    const delta = isHorizontalScroll ? e.deltaX : e.deltaY
    if (hasScrollableHorizontalAncestor(e.target, e.currentTarget, delta)) {
      return
    }

    const dir = delta > 0 ? 1 : -1
    const now = performance.now()

    // 同方向惯性尾波吸收；反向滑动立即打破锁，允许动画中途直接反向打断
    if (wheelLockedDir === dir) {
      refreshWheelLock(dir)
      return
    }
    if (wheelLockedDir === -dir) {
      wheelLockedDir = 0
      clearWheelLockTimer()
      wheelDeltaSum = 0
    }

    if (dir !== wheelLastDir || now - wheelLastEventTime > WHEEL_IDLE_RESET_MS) {
      wheelDeltaSum = 0
    }
    wheelLastDir = dir
    wheelLastEventTime = now
    wheelDeltaSum += delta

    if (Math.abs(wheelDeltaSum) >= WHEEL_THRESHOLD_PX) {
      const targetView: WorkflowPageView = dir > 0 ? 'BC' : 'AB'
      wheelDeltaSum = 0
      if (pageView.value !== targetView) {
        pageView.value = targetView
        refreshWheelLock(dir)
      }
    }
  }

  const handleTouchStart = (e: TouchEvent) => {
    if (isStackedLayout.value || e.touches.length !== 1) return
    const target = e.target as HTMLElement | null
    if (target?.closest('input, textarea, select, [role="slider"], .n-slider')) return

    const touch = e.touches[0]
    touchStartX = touch.clientX
    touchStartY = touch.clientY
    touchLastX = touch.clientX
    touchLastTime = performance.now()
    touchVelocity = 0
    touchAxisLock = 'none'
    touchTravelPx = getTravelDistance()
  }

  const handleTouchMove = (e: TouchEvent) => {
    if (isStackedLayout.value || e.touches.length !== 1 || touchAxisLock === 'y' || touchTravelPx <= 0) {
      return
    }
    const touch = e.touches[0]
    const dx = touch.clientX - touchStartX
    const dy = touch.clientY - touchStartY

    if (touchAxisLock === 'none') {
      if (Math.hypot(dx, dy) < TOUCH_LOCK_DISTANCE_PX) return
      if (Math.abs(dx) <= Math.abs(dy) * 1.25) {
        touchAxisLock = 'y'
        return
      }
      // 检测内部横向滚动区域，避免与宽表格横向滑动冲突
      if (hasScrollableHorizontalAncestor(e.target, e.currentTarget, -dx)) {
        touchAxisLock = 'y'
        return
      }
      const slider = sliderRef.value
      if (!slider) return
      touchAxisLock = 'x'
      touchOriginX = readCurrentTranslateX(slider)
      clearActiveAnimations()
      isDragging.value = true
    }

    const now = performance.now()
    const dt = Math.max(1, now - touchLastTime)
    touchVelocity = (touch.clientX - touchLastX) / dt
    touchLastX = touch.clientX
    touchLastTime = now

    const rawX = touchOriginX + dx
    let nextX = rawX
    // 超出边界时提供柔和橡皮筋阻尼
    if (rawX > 0) {
      nextX = rawX * EDGE_RUBBER_RESISTANCE
    } else if (rawX < -touchTravelPx) {
      nextX = -touchTravelPx + (rawX + touchTravelPx) * EDGE_RUBBER_RESISTANCE
    }

    dragX.value = nextX
    dragProgress.value = clamp(-nextX / touchTravelPx, 0, 1)
  }

  const finishTouchDrag = () => {
    if (touchAxisLock !== 'x') {
      touchAxisLock = 'none'
      return
    }
    touchAxisLock = 'none'

    const currentX = dragX.value
    const progress = clamp(-currentX / Math.max(1, touchTravelPx), 0, 1)
    const opacityA = 1 - (1 - INACTIVE_PANEL_OPACITY) * progress
    const opacityC = INACTIVE_PANEL_OPACITY + (1 - INACTIVE_PANEL_OPACITY) * progress

    let targetView: WorkflowPageView = pageView.value
    if (pageView.value === 'AB') {
      if (progress >= TOUCH_COMMIT_RATIO || touchVelocity < -TOUCH_FLICK_VELOCITY) {
        targetView = 'BC'
      }
    } else {
      if (progress <= 1 - TOUCH_COMMIT_RATIO || touchVelocity > TOUCH_FLICK_VELOCITY) {
        targetView = 'AB'
      }
    }

    isDragging.value = false
    dragProgress.value = null

    if (targetView !== pageView.value) {
      pendingFromState = {
        x: currentX,
        travelPx: touchTravelPx,
        opacityA,
        opacityC,
        fromDrag: true,
      }
      pageView.value = targetView
    } else {
      // 未达到切换阈值时从当前手指位置平滑回弹归位
      const travelPx = touchTravelPx
      nextTick(() => {
        runTransition(targetView, currentX, travelPx, opacityA, opacityC, true)
      })
    }
  }

  const sliderStyle = computed<CSSProperties>(() => {
    if (isStackedLayout.value) return {}
    if (isDragging.value) {
      return {
        transform: `translate3d(${dragX.value}px, 0, 0)`,
      }
    }
    const baseTranslate = pageView.value === 'BC'
      ? 'calc(-100% + var(--select-card-width))'
      : '0px'
    return {
      transform: `translate3d(${baseTranslate}, 0, 0)`,
    }
  })

  const blockAStyle = computed<CSSProperties>(() => {
    if (isStackedLayout.value) return {}
    if (dragProgress.value !== null) {
      return {
        opacity: 1 - (1 - INACTIVE_PANEL_OPACITY) * dragProgress.value,
      }
    }
    return {
      opacity: pageView.value === 'AB' ? 1 : INACTIVE_PANEL_OPACITY,
    }
  })

  const blockCStyle = computed<CSSProperties>(() => {
    if (isStackedLayout.value) return {}
    if (dragProgress.value !== null) {
      return {
        opacity: INACTIVE_PANEL_OPACITY + (1 - INACTIVE_PANEL_OPACITY) * dragProgress.value,
      }
    }
    return {
      opacity: pageView.value === 'BC' ? 1 : INACTIVE_PANEL_OPACITY,
    }
  })

  onMounted(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      syncReducedMotion()
      reducedMotionQuery.addEventListener?.('change', syncReducedMotion)
    }

    if (typeof ResizeObserver !== 'undefined' && contentBlockRef.value) {
      let lastWidth = contentBlockRef.value.clientWidth
      resizeObserver = new ResizeObserver((entries) => {
        const nextWidth = entries[0]?.contentRect.width ?? lastWidth
        if (Math.abs(nextWidth - lastWidth) > 0.5) {
          lastWidth = nextWidth
          // 窗口调整大小时立即释放进行中的位移动画，确保布局实时跟手无拖影
          clearActiveAnimations()
        }
      })
      resizeObserver.observe(contentBlockRef.value)
    }
  })

  onBeforeUnmount(() => {
    clearActiveAnimations()
    clearWheelLockTimer()
    resizeObserver?.disconnect()
    resizeObserver = null
    reducedMotionQuery?.removeEventListener?.('change', syncReducedMotion)
    reducedMotionQuery = null
  })

  return {
    isAnimating,
    isDragging,
    prefersReducedMotion,
    sliderStyle,
    blockAStyle,
    blockCStyle,
    clearActiveAnimations,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd: finishTouchDrag,
    handleTouchCancel: finishTouchDrag,
  }
}
