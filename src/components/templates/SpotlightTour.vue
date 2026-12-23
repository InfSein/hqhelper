<script setup lang="ts">
import {
  CloseRound,
  TipsAndUpdatesOutlined,
  TouchAppOutlined,
} from '@vicons/material'
import { useId } from 'vue'
import useConfig from '@/composables/useConfig'
import { useLocale } from '@/composables/useLocale'
import { useStore } from '@/store'
import type { SpotlightTourPlacement, SpotlightTourStep } from '@/types/tour'

type ResolvedPlacement = "top" | "bottom" | "left" | "right" | "center"

interface HighlightBox {
  x: number
  y: number
  width: number
  height: number
  radius: number
}

interface PopoverCoords {
  top: number
  left: number
  placement: ResolvedPlacement
  arrowOffset: number
}

const props = defineProps<{
  steps: SpotlightTourStep[]
}>()

const show = defineModel<boolean>('show', { required: true })

const emit = defineEmits<{
  complete: []
  skip: []
  'step-change': [stepKey: string, stepIndex: number]
}>()

const store = useStore()
const { theme } = useConfig()
const { t } = useLocale()

const uid = useId()
const maskId = `spotlight-tour-mask-${uid}`
const titleId = `spotlight-tour-title-${uid}`
const descId = `spotlight-tour-desc-${uid}`

// 特性检测原生 Popover API，支持时提升至 Top Layer 防止被其他浮层遮挡
const supportsNativePopover = typeof HTMLElement !== 'undefined'
  && Object.hasOwn(HTMLElement.prototype, 'popover')

const popoverRef = ref<HTMLElement | null>(null)
const primaryBtnRef = ref<{ $el?: HTMLElement } | null>(null)

const currentStepIndex = ref(-1)
const isPreparing = ref(false)
const highlightBox = ref<HighlightBox | null>(null)
const popoverCoords = ref<PopoverCoords>({
  top: 0,
  left: 0,
  placement: 'center',
  arrowOffset: 0,
})

let transitionToken = 0
let rafId: number | null = null
let targetResizeObserver: ResizeObserver | null = null
let popoverResizeObserver: ResizeObserver | null = null
let observedTargetEl: HTMLElement | null = null
let previousActiveElement: HTMLElement | null = null

const VIEWPORT_MARGIN = 12
const POPOVER_GAP = 14
const ARROW_EDGE_PADDING = 18

const appFontSize = computed(() => store.userConfig.custom_font_size || '14px')
const themeClass = computed(() => `theme-${theme.value}`)
const maskFillColor = computed(() =>
  theme.value === 'dark' ? 'rgba(0, 0, 0, 0.68)' : 'rgba(15, 23, 42, 0.54)'
)

const isStepSkipped = (index: number) => {
  const step = props.steps[index]
  if (!step) return true
  return Boolean(step.skip?.())
}

const activeStepIndices = computed(() => {
  const indices: number[] = []
  for (let i = 0; i < props.steps.length; i++) {
    if (!isStepSkipped(i)) {
      indices.push(i)
    }
  }
  return indices
})

const currentStep = computed<SpotlightTourStep | null>(() => {
  if (currentStepIndex.value < 0 || currentStepIndex.value >= props.steps.length) {
    return null
  }
  return props.steps[currentStepIndex.value]
})

const currentVisiblePosition = computed(() => {
  const pos = activeStepIndices.value.indexOf(currentStepIndex.value)
  return pos >= 0 ? pos + 1 : 1
})

const totalVisibleSteps = computed(() => Math.max(1, activeStepIndices.value.length))
const hasPrevStep = computed(() => findPrevValidIndex(currentStepIndex.value) !== -1)
const isLastStep = computed(() => findNextValidIndex(currentStepIndex.value) === -1)

const findFirstValidIndex = () => {
  for (let i = 0; i < props.steps.length; i++) {
    if (!isStepSkipped(i)) return i
  }
  return -1
}

const findNextValidIndex = (fromIndex: number) => {
  for (let i = fromIndex + 1; i < props.steps.length; i++) {
    if (!isStepSkipped(i)) return i
  }
  return -1
}

const findPrevValidIndex = (fromIndex: number) => {
  for (let i = fromIndex - 1; i >= 0; i--) {
    if (!isStepSkipped(i)) return i
  }
  return -1
}

const resolveTargetElement = (step: SpotlightTourStep | null): HTMLElement | null => {
  if (!step) return null
  if (typeof step.target === 'function') {
    return step.target()
  }
  return document.querySelector<HTMLElement>(step.target)
}

const showNativePopoverIfNeeded = () => {
  if (!supportsNativePopover) return
  const el = popoverRef.value
  if (!el) return
  try {
    if (!el.matches(':popover-open')) {
      el.showPopover()
    }
  } catch (err) {
    console.warn('[SpotlightTour] 打开原生 popover 失败，将使用 fixed 浮层回退:', err)
  }
}

const hideNativePopoverIfNeeded = () => {
  if (!supportsNativePopover) return
  const el = popoverRef.value
  if (!el) return
  try {
    if (el.matches(':popover-open')) {
      el.hidePopover()
    }
  } catch (err) {
    console.warn('[SpotlightTour] 关闭原生 popover 失败:', err)
  }
}

const clamp = (val: number, min: number, max: number) => {
  if (max < min) return min
  return Math.min(max, Math.max(min, val))
}

const getPlacementOrder = (preferred: SpotlightTourPlacement = 'auto'): Exclude<ResolvedPlacement, 'center'>[] => {
  switch (preferred) {
    case 'top':
      return ['top', 'bottom', 'right', 'left']
    case 'bottom':
      return ['bottom', 'top', 'right', 'left']
    case 'left':
      return ['left', 'right', 'bottom', 'top']
    case 'right':
      return ['right', 'left', 'bottom', 'top']
    case 'auto':
    default:
      return ['bottom', 'top', 'right', 'left']
  }
}

/**
 * 根据高亮区域、气泡尺寸与视口边界计算最佳弹出位置与箭头偏移，
 * 优先满足步骤声明的方位，空间不足时自动翻转并保证不溢出视口。
 */
const getHeaderSafeTop = () => {
  const headerEl = document.getElementById('app-layout-header')
  const h = headerEl ? headerEl.getBoundingClientRect().height : 0
  return Math.max(VIEWPORT_MARGIN, Math.ceil(h) + 8)
}

const computePopoverCoords = (
  box: HighlightBox | null,
  popWidth: number,
  popHeight: number,
  preferred: SpotlightTourPlacement = 'auto'
): PopoverCoords => {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const topMargin = getHeaderSafeTop()

  if (!box || box.width <= 0 || box.height <= 0) {
    return {
      left: clamp((vw - popWidth) / 2, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN),
      top: clamp((vh - popHeight) / 2, topMargin, vh - popHeight - VIEWPORT_MARGIN),
      placement: 'center',
      arrowOffset: 0,
    }
  }

  const boxCenterX = box.x + box.width / 2
  const boxCenterY = box.y + box.height / 2
  const boxRight = box.x + box.width
  const boxBottom = box.y + box.height

  const spaceMap: Record<Exclude<ResolvedPlacement, 'center'>, number> = {
    top: box.y - topMargin - POPOVER_GAP,
    bottom: vh - boxBottom - VIEWPORT_MARGIN - POPOVER_GAP,
    left: box.x - VIEWPORT_MARGIN - POPOVER_GAP,
    right: vw - boxRight - VIEWPORT_MARGIN - POPOVER_GAP,
  }

  const order = getPlacementOrder(preferred)
  let chosen: ResolvedPlacement = 'center'

  for (const dir of order) {
    const needed = dir === 'top' || dir === 'bottom' ? popHeight : popWidth
    if (spaceMap[dir] >= needed) {
      chosen = dir
      break
    }
  }

  if (chosen === 'center') {
    // 四侧均不足以完整放下时，贴近视口底部居中显示，确保文字和按钮完全可操作
    return {
      left: clamp((vw - popWidth) / 2, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN),
      top: clamp(vh - popHeight - VIEWPORT_MARGIN - 8, topMargin, vh - popHeight - VIEWPORT_MARGIN),
      placement: 'center',
      arrowOffset: 0,
    }
  }

  if (chosen === 'bottom') {
    const left = clamp(boxCenterX - popWidth / 2, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN)
    const top = clamp(boxBottom + POPOVER_GAP, topMargin, vh - popHeight - VIEWPORT_MARGIN)
    const arrowOffset = clamp(boxCenterX - left, ARROW_EDGE_PADDING, popWidth - ARROW_EDGE_PADDING)
    return { left, top, placement: 'bottom', arrowOffset }
  }

  if (chosen === 'top') {
    const left = clamp(boxCenterX - popWidth / 2, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN)
    const top = clamp(box.y - POPOVER_GAP - popHeight, topMargin, vh - popHeight - VIEWPORT_MARGIN)
    const arrowOffset = clamp(boxCenterX - left, ARROW_EDGE_PADDING, popWidth - ARROW_EDGE_PADDING)
    return { left, top, placement: 'top', arrowOffset }
  }

  if (chosen === 'right') {
    const left = clamp(boxRight + POPOVER_GAP, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN)
    const top = clamp(boxCenterY - popHeight / 2, VIEWPORT_MARGIN, vh - popHeight - VIEWPORT_MARGIN)
    const arrowOffset = clamp(boxCenterY - top, ARROW_EDGE_PADDING, popHeight - ARROW_EDGE_PADDING)
    return { left, top, placement: 'right', arrowOffset }
  }

  // left
  const left = clamp(box.x - POPOVER_GAP - popWidth, VIEWPORT_MARGIN, vw - popWidth - VIEWPORT_MARGIN)
  const top = clamp(boxCenterY - popHeight / 2, VIEWPORT_MARGIN, vh - popHeight - VIEWPORT_MARGIN)
  const arrowOffset = clamp(boxCenterY - top, ARROW_EDGE_PADDING, popHeight - ARROW_EDGE_PADDING)
  return { left, top, placement: 'left', arrowOffset }
}

const syncTargetObserver = (el: HTMLElement | null) => {
  if (observedTargetEl === el) return
  if (targetResizeObserver && observedTargetEl) {
    targetResizeObserver.unobserve(observedTargetEl)
  }
  observedTargetEl = el
  if (el && typeof ResizeObserver !== 'undefined') {
    targetResizeObserver ??= new ResizeObserver(() => {
      schedulePositionUpdate()
    })
    targetResizeObserver.observe(el)
  }
}

const updatePositionNow = () => {
  if (!show.value || !currentStep.value || isPreparing.value) return

  const step = currentStep.value
  const targetEl = resolveTargetElement(step)
  syncTargetObserver(targetEl)

  const vw = window.innerWidth
  const vh = window.innerHeight

  if (targetEl) {
    const rect = targetEl.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      const padding = step.padding ?? 6
      const radius = step.radius ?? 8
      const x = Math.max(0, rect.left - padding)
      const y = Math.max(0, rect.top - padding)
      const right = Math.min(vw, rect.right + padding)
      const bottom = Math.min(vh, rect.bottom + padding)
      highlightBox.value = {
        x,
        y,
        width: Math.max(0, right - x),
        height: Math.max(0, bottom - y),
        radius,
      }
    } else {
      highlightBox.value = null
    }
  } else {
    highlightBox.value = null
  }

  const popEl = popoverRef.value
  if (popEl) {
    const popRect = popEl.getBoundingClientRect()
    const popWidth = popRect.width || Math.min(340, vw - VIEWPORT_MARGIN * 2)
    const popHeight = popRect.height || 160
    popoverCoords.value = computePopoverCoords(
      highlightBox.value,
      popWidth,
      popHeight,
      step.placement
    )
  }
}

const schedulePositionUpdate = () => {
  if (!show.value || isPreparing.value) return
  if (rafId !== null) return
  rafId = requestAnimationFrame(() => {
    rafId = null
    updatePositionNow()
  })
}

const focusPopoverPrimaryControl = () => {
  nextTick(() => {
    const btnEl = primaryBtnRef.value?.$el
    if (btnEl && typeof btnEl.focus === 'function') {
      btnEl.focus({ preventScroll: true })
    } else {
      popoverRef.value?.focus({ preventScroll: true })
    }
  })
}

const enterStep = async (index: number) => {
  const token = ++transitionToken
  const step = props.steps[index]
  if (!step) {
    finishTour()
    return
  }

  isPreparing.value = true
  currentStepIndex.value = index
  emit('step-change', step.key, index)

  try {
    if (step.beforeEnter) {
      await step.beforeEnter()
    }
  } catch (err) {
    console.warn('[SpotlightTour] 执行步骤前置动作失败:', step.key, err)
  }

  if (token !== transitionToken || !show.value) return

  isPreparing.value = false
  await nextTick()
  if (token !== transitionToken || !show.value) return

  // 若目标元素位于可视区外（如移动端进入页面时），先同步滚入视口再测量坐标
  const initialTarget = resolveTargetElement(step)
  if (initialTarget) {
    const rect = initialTarget.getBoundingClientRect()
    const safeTop = getHeaderSafeTop()
    const vh = window.innerHeight
    if (rect.height > 0 && (rect.top < safeTop || rect.bottom > vh - 24)) {
      initialTarget.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
    }
  }

  showNativePopoverIfNeeded()
  updatePositionNow()
  // 气泡内容渲染稳定后再修正一次坐标，避免高度突变造成贴边偏差
  requestAnimationFrame(() => {
    if (token !== transitionToken || !show.value) return
    updatePositionNow()
    focusPopoverPrimaryControl()
  })
}

const goToStep = (stepKeyOrIndex: string | number) => {
  const idx = typeof stepKeyOrIndex === 'number'
    ? stepKeyOrIndex
    : props.steps.findIndex(step => step.key === stepKeyOrIndex)
  if (idx < 0 || idx >= props.steps.length) return
  void enterStep(idx)
}

const next = () => {
  if (!show.value || isPreparing.value) return
  const nextIdx = findNextValidIndex(currentStepIndex.value)
  if (nextIdx === -1) {
    finishTour()
  } else {
    void enterStep(nextIdx)
  }
}

const prev = () => {
  if (!show.value || isPreparing.value) return
  const prevIdx = findPrevValidIndex(currentStepIndex.value)
  if (prevIdx !== -1) {
    void enterStep(prevIdx)
  }
}

const cleanupTourState = () => {
  transitionToken++
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  syncTargetObserver(null)
  hideNativePopoverIfNeeded()
  isPreparing.value = false
  highlightBox.value = null
  currentStepIndex.value = -1

  if (previousActiveElement && typeof previousActiveElement.focus === 'function') {
    try {
      previousActiveElement.focus({ preventScroll: true })
    } catch {
      // 目标元素可能已卸载，忽略焦点恢复失败
    }
  }
  previousActiveElement = null
}

const finishTour = () => {
  if (!show.value) return
  show.value = false
  emit('complete')
}

const skipTour = () => {
  if (!show.value) return
  show.value = false
  emit('skip')
}

const handleGlobalResizeOrScroll = () => {
  schedulePositionUpdate()
}

const attachGlobalListeners = () => {
  window.addEventListener('resize', handleGlobalResizeOrScroll)
  window.addEventListener('scroll', handleGlobalResizeOrScroll, true)
  if (popoverRef.value && typeof ResizeObserver !== 'undefined') {
    popoverResizeObserver ??= new ResizeObserver(() => {
      schedulePositionUpdate()
    })
    popoverResizeObserver.observe(popoverRef.value)
  }
}

const detachGlobalListeners = () => {
  window.removeEventListener('resize', handleGlobalResizeOrScroll)
  window.removeEventListener('scroll', handleGlobalResizeOrScroll, true)
  popoverResizeObserver?.disconnect()
  popoverResizeObserver = null
  targetResizeObserver?.disconnect()
  targetResizeObserver = null
  observedTargetEl = null
}

watch(show, async (visible) => {
  if (visible) {
    previousActiveElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const firstIdx = findFirstValidIndex()
    if (firstIdx === -1) {
      show.value = false
      return
    }
    await nextTick()
    attachGlobalListeners()
    void enterStep(firstIdx)
  } else {
    detachGlobalListeners()
    cleanupTourState()
  }
}, { immediate: true })

onBeforeUnmount(() => {
  detachGlobalListeners()
  cleanupTourState()
})

const arrowStyle = computed(() => {
  const { placement, arrowOffset } = popoverCoords.value
  if (placement === 'top' || placement === 'bottom') {
    return { left: `${arrowOffset}px` }
  }
  if (placement === 'left' || placement === 'right') {
    return { top: `${arrowOffset}px` }
  }
  return {}
})

const popoverInlineStyle = computed(() => ({
  top: `${popoverCoords.value.top}px`,
  left: `${popoverCoords.value.left}px`,
  '--app-font-size': appFontSize.value,
}))

defineExpose({
  next,
  prev,
  goToStep,
  refreshPosition: updatePositionNow,
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="spotlight-tour-root"
      :class="themeClass"
      :style="{ '--app-font-size': appFontSize }"
    >
      <!-- 全屏遮罩与挖空高亮 SVG 层（仅负责视觉呈现，不阻拦高亮穿透点击） -->
      <svg
        class="spotlight-mask-svg"
        aria-hidden="true"
      >
        <defs>
          <mask :id="maskId">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            <rect
              v-if="highlightBox"
              class="spotlight-cutout"
              :x="highlightBox.x"
              :y="highlightBox.y"
              :width="highlightBox.width"
              :height="highlightBox.height"
              :rx="highlightBox.radius"
              :ry="highlightBox.radius"
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          :fill="maskFillColor"
          :mask="`url(#${maskId})`"
        />
      </svg>

      <!-- 精准点击拦截面板：阻止误触遮罩外区域，并按步骤配置决定是否放行高亮区点击 -->
      <template v-if="highlightBox">
        <div
          class="spotlight-blocker"
          :style="{ top: '0px', left: '0px', right: '0px', height: `${highlightBox.y}px` }"
        />
        <div
          class="spotlight-blocker"
          :style="{ top: `${highlightBox.y + highlightBox.height}px`, left: '0px', right: '0px', bottom: '0px' }"
        />
        <div
          class="spotlight-blocker"
          :style="{ top: `${highlightBox.y}px`, left: '0px', width: `${highlightBox.x}px`, height: `${highlightBox.height}px` }"
        />
        <div
          class="spotlight-blocker"
          :style="{ top: `${highlightBox.y}px`, left: `${highlightBox.x + highlightBox.width}px`, right: '0px', height: `${highlightBox.height}px` }"
        />
        <div
          v-if="!currentStep?.allowTargetClick || isPreparing"
          class="spotlight-blocker"
          :style="{
            top: `${highlightBox.y}px`,
            left: `${highlightBox.x}px`,
            width: `${highlightBox.width}px`,
            height: `${highlightBox.height}px`,
          }"
        />
      </template>
      <div
        v-else
        class="spotlight-blocker inset-0"
      />

      <!-- 高亮区域外框与可点击脉冲引导环 -->
      <div
        v-if="highlightBox && !isPreparing"
        class="spotlight-ring"
        :class="{ 'is-interactive': currentStep?.allowTargetClick }"
        aria-hidden="true"
        :style="{
          top: `${highlightBox.y}px`,
          left: `${highlightBox.x}px`,
          width: `${highlightBox.width}px`,
          height: `${highlightBox.height}px`,
          borderRadius: `${highlightBox.radius}px`,
        }"
      />

      <!-- Popconfirm 风格引导气泡：使用原生 popover="manual" 进入 Top Layer -->
      <div
        ref="popoverRef"
        :popover="supportsNativePopover ? 'manual' : undefined"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        :aria-describedby="descId"
        tabindex="-1"
        class="spotlight-popover-host"
        :class="[
          themeClass,
          { 'is-visible': !isPreparing && !!currentStep },
        ]"
        :style="popoverInlineStyle"
      >
        <div
          v-if="currentStep"
          class="spotlight-popover-card bg-bg-popover text-text border border-border"
        >
          <!-- 指向箭头 -->
          <span
            v-if="popoverCoords.placement !== 'center'"
            class="spotlight-arrow bg-bg-popover border-border"
            :class="`is-${popoverCoords.placement}`"
            :style="arrowStyle"
            aria-hidden="true"
          />

          <!-- 头部：图标 + 标题 + 关闭/跳过 -->
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <n-icon :size="18" class="text-primary shrink-0">
                <TipsAndUpdatesOutlined />
              </n-icon>
              <div
                :id="titleId"
                class="font-bold text-app-base text-text leading-snug select-none truncate"
              >
                {{ currentStep.title || t('common.tour.default_title') }}
              </div>
            </div>
            <n-button
              quaternary
              circle
              size="tiny"
              class="shrink-0 -mr-1 -mt-0.5"
              :title="t('common.tour.skip')"
              :aria-label="t('common.tour.skip')"
              @click="skipTour"
            >
              <template #icon>
                <n-icon :size="15"><CloseRound /></n-icon>
              </template>
            </n-button>
          </div>

          <!-- 提示正文 -->
          <div
            :id="descId"
            class="text-app-sm text-text leading-relaxed whitespace-pre-line break-words"
          >
            {{ currentStep.description }}
          </div>

          <!-- 可点击目标的补充引导提示 -->
          <div
            v-if="currentStep.actionHint"
            class="mt-2.5 px-2 py-1.5 rounded bg-bg-embedded border border-border flex items-center gap-1.5 text-app-xs text-primary"
          >
            <n-icon :size="15" class="shrink-0"><TouchAppOutlined /></n-icon>
            <span>{{ currentStep.actionHint }}</span>
          </div>

          <!-- 底部 Popconfirm 操作栏 -->
          <div class="mt-3 pt-2.5 border-t border-border flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-app-xs text-sub select-none tabular-nums">
                {{ currentVisiblePosition }} / {{ totalVisibleSteps }}
              </span>
              <n-button
                v-if="!isLastStep"
                quaternary
                size="tiny"
                class="text-sub!"
                @click="skipTour"
              >
                {{ t('common.tour.skip') }}
              </n-button>
            </div>
            <div class="flex items-center gap-1.5">
              <n-button
                v-if="hasPrevStep"
                size="small"
                @click="prev"
              >
                {{ t('common.tour.prev') }}
              </n-button>
              <n-button
                ref="primaryBtnRef"
                type="primary"
                size="small"
                @click="next"
              >
                {{ isLastStep ? t('common.tour.finish') : t('common.tour.next') }}
              </n-button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.spotlight-tour-root {
  position: fixed;
  inset: 0;
  z-index: 2500;
  pointer-events: none;
}

.spotlight-mask-svg {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  z-index: 2500;
}

.spotlight-cutout {
  transition:
    x var(--app-duration-normal) var(--app-ease-out),
    y var(--app-duration-normal) var(--app-ease-out),
    width var(--app-duration-normal) var(--app-ease-out),
    height var(--app-duration-normal) var(--app-ease-out);
}

.spotlight-blocker {
  position: fixed;
  z-index: 2501;
  pointer-events: auto;
  background: transparent;
}

.spotlight-ring {
  position: fixed;
  z-index: 2502;
  pointer-events: none;
  border: 2px solid var(--app-color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--app-color-primary) 22%, transparent);
  transition:
    top var(--app-duration-normal) var(--app-ease-out),
    left var(--app-duration-normal) var(--app-ease-out),
    width var(--app-duration-normal) var(--app-ease-out),
    height var(--app-duration-normal) var(--app-ease-out),
    border-radius var(--app-duration-normal) var(--app-ease-out);
}

.spotlight-ring.is-interactive::after {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: inherit;
  border: 2px solid var(--app-color-primary);
  opacity: 0;
  animation: spotlight-pulse 1.8s var(--app-ease-out) infinite;
}

@keyframes spotlight-pulse {
  0% {
    transform: scale(0.98);
    opacity: 0.72;
  }
  70% {
    transform: scale(1.16);
    opacity: 0;
  }
  100% {
    transform: scale(1.16);
    opacity: 0;
  }
}

.spotlight-popover-host {
  position: fixed;
  z-index: 2510;
  inset: auto;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  overflow: visible;
  color: var(--app-color-text);
  font-size: var(--app-font-size);
  width: min(350px, calc(100vw - 24px));
  pointer-events: none;
  outline: none;
  opacity: 0;
  transform: translateY(4px) scale(0.98);
  transition:
    opacity var(--app-duration-normal) var(--app-ease-out),
    transform var(--app-duration-normal) var(--app-ease-out);
}

.spotlight-popover-host.is-visible {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

.spotlight-popover-card {
  position: relative;
  border-radius: 8px;
  padding: 14px 16px 12px;
  box-shadow:
    0 10px 28px rgba(0, 0, 0, 0.22),
    0 2px 8px rgba(0, 0, 0, 0.12);
}

.spotlight-arrow {
  position: absolute;
  width: 10px;
  height: 10px;
  border-style: solid;
  border-width: 0;
}

.spotlight-arrow.is-bottom {
  top: -6px;
  transform: translateX(-50%) rotate(45deg);
  border-top-width: 1px;
  border-left-width: 1px;
}

.spotlight-arrow.is-top {
  bottom: -6px;
  transform: translateX(-50%) rotate(45deg);
  border-bottom-width: 1px;
  border-right-width: 1px;
}

.spotlight-arrow.is-right {
  left: -6px;
  transform: translateY(-50%) rotate(45deg);
  border-bottom-width: 1px;
  border-left-width: 1px;
}

.spotlight-arrow.is-left {
  right: -6px;
  transform: translateY(-50%) rotate(45deg);
  border-top-width: 1px;
  border-right-width: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .spotlight-cutout,
  .spotlight-ring {
    transition: none;
  }
  .spotlight-ring.is-interactive::after {
    animation: none;
  }
  .spotlight-popover-host {
    transform: none;
    transition: opacity var(--app-duration-fast) linear;
  }
  .spotlight-popover-host.is-visible {
    transform: none;
  }
}
</style>
