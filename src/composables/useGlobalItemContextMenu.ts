import { inject, nextTick, ref, shallowRef } from 'vue'
import { CopyToClipboard } from '@/tools'
import type { ItemInfo } from '@/types/item'
import {
  addToCurrentWorkflowKey,
  reverseRecipeLookupKey,
  focusRecipeKey,
} from '@/constants/vue-injects'

export interface GlobalItemContextPayload {
  containerId?: string
  addToCurrentWorkflow?: (itemId: number) => void
  reverseRecipeLookup?: (item: ItemInfo) => void
  focusRecipe?: (item: ItemInfo) => void
}

const showDropdown = ref(false)
const hasOpenedDropdown = ref(false)
const dropdownX = ref(0)
const dropdownY = ref(0)
const activeItem = shallowRef<ItemInfo | null>(null)
const activeContext = shallowRef<GlobalItemContextPayload>({})

// 由全局单例 GlobalItemContextMenu 注册的剪贴板提示处理器
let copyNotifier: ((ok: boolean, successMessage?: string) => void) | null = null
export const registerItemCopyNotifier = (fn: (ok: boolean, successMessage?: string) => void) => {
  copyNotifier = fn
}

export const copyItemContent = async (
  content: string,
  successMessage?: string,
  containerId?: string,
) => {
  const container = containerId ? document.getElementById(containerId) : undefined
  const error = await CopyToClipboard(content, container)
  copyNotifier?.(!error, successMessage)
}

let suppressClickUntil = 0

export const shouldSuppressItemClick = () => Date.now() < suppressClickUntil

export const openGlobalItemContextMenu = (
  x: number,
  y: number,
  item: ItemInfo,
  context: GlobalItemContextPayload = {},
) => {
  if (!item?.id) return
  activeItem.value = item
  activeContext.value = context
  hasOpenedDropdown.value = true
  showDropdown.value = false
  nextTick(() => {
    dropdownX.value = x
    dropdownY.value = y
    showDropdown.value = true
  })
}

export const closeGlobalItemContextMenu = () => {
  showDropdown.value = false
}

export const useGlobalItemContextMenuState = () => ({
  showDropdown,
  hasOpenedDropdown,
  dropdownX,
  dropdownY,
  activeItem,
  activeContext,
  closeGlobalItemContextMenu,
})

/**
 * 极轻量右键/长按触发器（用于 ItemSpan / ItemButton / ItemInfoHeader）：
 * 不创建任何 ref / computed / n-dropdown / useStore / useRouter，完全委托给全局单例菜单。
 */
export function useItemContextMenuTrigger(
  getItem: () => ItemInfo,
  getContainerId?: string | (() => string | undefined),
) {
  const addToCurrentWorkflow = inject(addToCurrentWorkflowKey, undefined)
  const reverseRecipeLookup = inject(reverseRecipeLookupKey, undefined)
  const focusRecipe = inject(focusRecipeKey, undefined)

  const resolveContainerId = () => (typeof getContainerId === 'function' ? getContainerId() : getContainerId)

  const buildPayload = (): GlobalItemContextPayload => ({
    containerId: resolveContainerId(),
    addToCurrentWorkflow,
    reverseRecipeLookup,
    focusRecipe,
  })

  const handleCopy = async (content: string, successMessage?: string) => {
    await copyItemContent(content, successMessage, resolveContainerId())
  }

  const handleContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    openGlobalItemContextMenu(e.clientX, e.clientY, getItem(), buildPayload())
  }

  let touchTimer: ReturnType<typeof setTimeout> | undefined
  let touchStartX = 0
  let touchStartY = 0
  const LONG_PRESS_MOVE_TOLERANCE = 10

  const handleTouchStart = (e: TouchEvent) => {
    const touch = e.touches?.[0]
    if (!touch) return
    touchStartX = touch.clientX
    touchStartY = touch.clientY
    clearTimeout(touchTimer)
    touchTimer = setTimeout(() => {
      suppressClickUntil = Date.now() + 450
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12)
      }
      openGlobalItemContextMenu(touchStartX, touchStartY, getItem(), buildPayload())
    }, 500)
  }
  const handleTouchMove = (e: TouchEvent) => {
    if (!touchTimer) return
    const touch = e.touches?.[0]
    if (!touch) return
    if (Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY) > LONG_PRESS_MOVE_TOLERANCE) {
      clearTimeout(touchTimer)
      touchTimer = undefined
    }
  }
  const handleTouchEnd = () => {
    clearTimeout(touchTimer)
    touchTimer = undefined
  }

  return {
    handleCopy,
    handleContextMenu,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  }
}
