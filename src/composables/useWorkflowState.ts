import { ref, computed, watch, toRaw, getCurrentInstance, onBeforeUnmount } from 'vue'
import { useStore } from '@/store'
import { useElectronSync } from '@/composables/electron-sync'
import { fixWorkState, type WorkState } from '@/types/workstate/workflow'
import { deepCopy } from '@/tools'
import type { UserConfigModel } from '@/types/config/user'

export function useWorkflowState() {
  const store = useStore()
  const { emitSync, onSync, isElectron } = useElectronSync()

  const workState = ref<WorkState>(fixWorkState())

  const currentWorkflow = computed(() => {
    return workState.value.workflows[workState.value.currentWorkflow]
  })

  const ignoreNextUpdate = ref(false)
  const disable_workstate_cache = store.userConfig.disable_workstate_cache ?? false

  // 防抖落盘与跨窗口同步，避免高频状态切换时反复同步深拷贝与写入 localStorage
  let persistTimer: ReturnType<typeof setTimeout> | undefined
  let hasPendingPersist = false

  const clearPersistTimer = () => {
    if (persistTimer !== undefined) {
      clearTimeout(persistTimer)
      persistTimer = undefined
    }
  }

  const flushPersist = () => {
    clearPersistTimer()
    if (!hasPendingPersist || !workState.value) return
    hasPendingPersist = false
    try {
      store.userConfig.workflow_cache_work_state = workState.value
      // 工作流内部已完成防抖，落盘时直接同步写入，避免与 Store 二次防抖叠加及卸载时序冲突
      store.updateUserConfig(true)
      if (isElectron) {
        emitSync('workflowStateChanged', deepCopy(store.userConfig))
      }
    } catch (error) {
      console.error('Error handling workState change:', error)
    }
  }

  const schedulePersist = () => {
    // 先同步更新内存中的配置引用，确保弹窗等实时读取方始终拿到最新状态
    store.userConfig.workflow_cache_work_state = workState.value
    hasPendingPersist = true
    clearPersistTimer()
    // 避开 320ms 视图切换动画窗口，防止序列化与 localStorage 写入在动画中段造成掉帧
    persistTimer = setTimeout(flushPersist, 450)
  }

  // 接收外部（如“加入工作流”弹窗、云端同步、跨窗口同步）对工作流状态的更新，并取消待执行的旧数据落盘
  const applyExternalWorkState = (newWorkState?: WorkState) => {
    if (!newWorkState || toRaw(newWorkState) === toRaw(workState.value)) return
    clearPersistTimer()
    hasPendingPersist = false
    if (!disable_workstate_cache) {
      ignoreNextUpdate.value = true
    }
    workState.value = fixWorkState(newWorkState)
  }

  if (!disable_workstate_cache) {
    const cachedWorkState = store.userConfig.workflow_cache_work_state
    if (cachedWorkState && JSON.stringify(cachedWorkState).length > 2) {
      workState.value = fixWorkState(cachedWorkState)
    }

    watch(
      workState,
      () => {
        if (workState.value) {
          if (ignoreNextUpdate.value) {
            ignoreNextUpdate.value = false
            return
          }
          schedulePersist()
        } else {
          console.warn('workState or userConfig is not defined')
        }
      },
      { deep: true }
    )

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', flushPersist)
      window.addEventListener('pagehide', flushPersist)
    }
    if (getCurrentInstance()) {
      onBeforeUnmount(() => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('beforeunload', flushPersist)
          window.removeEventListener('pagehide', flushPersist)
        }
        flushPersist()
      })
    }
  }

  watch(
    () => store.userConfig.workflow_cache_work_state,
    (newWorkState) => {
      applyExternalWorkState(newWorkState)
    }
  )

  onSync('workflowStateChanged', (userConfig: UserConfigModel) => {
    applyExternalWorkState(userConfig?.workflow_cache_work_state)
  })

  return {
    workState,
    currentWorkflow
  }
}
