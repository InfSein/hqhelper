import { ref, watch, type Ref } from 'vue'
import { useStore } from '@/store'
import type { UserConfigModel } from '@/types/config/user'

type WorkStateCacheKey =
  | 'hqwb_cache_work_state'
  | 'mmhelper_cache_work_state'
  | 'gatherclock_cache_work_state'
  | 'macromanage_cache_work_state'
  | 'fashioncloth_cache_work_state'
  | 'cshelper_cache_work_state'

const hasContent = (val: unknown): boolean => {
  if (!val || typeof val !== 'object') return false
  for (const _k in val as Record<string, unknown>) {
    return true
  }
  return false
}

/**
 * 统一的工作状态持久化 Composable：
 * 替代各页面重复的深度监听与 JSON.stringify 判空，配合 Store 层统一防抖异步落盘。
 */
export function usePersistentWorkState<K extends WorkStateCacheKey>(
  cacheKey: K,
  fixFn: (state?: UserConfigModel[K]) => UserConfigModel[K],
  options: { respectDisableFlag?: boolean } = {},
): Ref<UserConfigModel[K]> {
  const store = useStore()
  const respectDisableFlag = options.respectDisableFlag ?? true
  const disabled = respectDisableFlag && (store.userConfig.disable_workstate_cache ?? false)

  const initialRaw = !disabled ? store.userConfig[cacheKey] : undefined
  const workState = ref(
    hasContent(initialRaw) ? fixFn(initialRaw) : fixFn(),
  ) as Ref<UserConfigModel[K]>

  if (!disabled) {
    watch(
      workState,
      (val) => {
        if (val) {
          store.userConfig[cacheKey] = val
          store.updateUserConfig()
        }
      },
      { deep: true },
    )
  }

  return workState
}
