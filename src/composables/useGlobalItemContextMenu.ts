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

let clearContextTimer: ReturnType<typeof setTimeout> | null = null

const cancelPendingContextClear = () => {
  if (clearContextTimer !== null) {
    clearTimeout(clearContextTimer)
    clearContextTimer = null
  }
}

export const openGlobalItemContextMenu = (
  x: number,
  y: number,
  item: ItemInfo,
  context: GlobalItemContextPayload = {},
) => {
  if (!item?.id) return
  cancelPendingContextClear()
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

/** 路由切换时关闭菜单并在退场动画后再释放上下文，避免淡出期间菜单内容瞬间变空 */
export const resetGlobalItemContextMenu = () => {
  showDropdown.value = false
  cancelPendingContextClear()
  clearContextTimer = setTimeout(() => {
    clearContextTimer = null
    if (!showDropdown.value) {
      activeItem.value = null
      activeContext.value = {}
    }
  }, 220)
}

export const useGlobalItemContextMenuState = () => ({
  showDropdown,
  hasOpenedDropdown,
  dropdownX,
  dropdownY,
  activeItem,
  activeContext,
  closeGlobalItemContextMenu,
  resetGlobalItemContextMenu,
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
  const handleTouchStart = (e: TouchEvent) => {
    touchTimer = setTimeout(() => {
      const touch = e.touches?.[0]
      if (touch) {
        openGlobalItemContextMenu(touch.clientX, touch.clientY, getItem(), buildPayload())
      } else {
        console.error('[useItemContextMenuTrigger] No touches found in touchstart event:', e)
      }
    }, 500)
  }
  const handleTouchMove = () => {
    clearTimeout(touchTimer)
    touchTimer = undefined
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
