import { readonly, ref } from 'vue'
import type { LoadingBarApi } from 'naive-ui'

const isRouteLoading = ref(false)
let loadingBarApi: LoadingBarApi | null = null
let showOverlayTimer: ReturnType<typeof setTimeout> | null = null
let navigating = false

/** 注册全局 Naive UI LoadingBar 实例 */
export const registerLoadingBar = (api: LoadingBarApi | null) => {
  loadingBarApi = api
}

const clearOverlayTimer = () => {
  if (showOverlayTimer !== null) {
    clearTimeout(showOverlayTimer)
    showOverlayTimer = null
  }
}

/** 路由开始切换（立即触发顶部进度条，超过 120ms 未完成时再显示加载遮罩，避免已缓存页面闪烁） */
export const notifyRouteLoadingStart = () => {
  navigating = true
  loadingBarApi?.start()
  clearOverlayTimer()
  showOverlayTimer = setTimeout(() => {
    showOverlayTimer = null
    if (navigating) {
      isRouteLoading.value = true
    }
  }, 120)
}

/** 路由切换完成 */
export const notifyRouteLoadingFinish = () => {
  if (!navigating) return
  navigating = false
  clearOverlayTimer()
  isRouteLoading.value = false
  loadingBarApi?.finish()
}

/** 路由加载失败 */
export const notifyRouteLoadingError = () => {
  if (!navigating) return
  navigating = false
  clearOverlayTimer()
  isRouteLoading.value = false
  loadingBarApi?.error()
}

export const useRouteLoading = () => ({
  isRouteLoading: readonly(isRouteLoading),
})
