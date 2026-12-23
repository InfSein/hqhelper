import { ref, computed } from 'vue'
import type { SettingGroupKey } from '@/types'
import type { ItemInfo } from '@/types/item'
import type { MacroGenerateMode } from '@/types/config/func'
import type { RecipeDifficulty, RecordedCraftMacro } from '@/types/workstate/macromanage'
import type { ModalGearOverviewProps } from '@/components/modals/ModalGearOverview.vue'
import { useStore } from '@/store'
import { CopyToClipboard } from '@/tools'
import { useLocale } from './useLocale'
import { useDialog } from './useDialog'

export interface MatchedMacrosModalData {
  itemInfo?: ItemInfo
  targetDifficulty?: RecipeDifficulty
  matchedMacros: RecordedCraftMacro[]
}

const showCopyMacroModal = ref(false)
const macroMapValue = ref<Record<MacroGenerateMode, string>>({
  singleLine: '', multiLine: ''
})

const showModalJoinInWorkflow = ref(false)
const itemsToJoinInWorkflow = ref<Record<number, number>>({})

const showCheckUpdatesModal = ref(false)

const loginAction = ref<"login" | "register" | "edituser">('login')
const showModalLogin = ref(false)

const showModalCloudSync = ref(false)

const showModalItemPriceDetail = ref(false)
const modalItemPriceDetailItems = ref<ItemInfo[]>([])

const showModalGearOverview = ref(false)
const modalGearOverviewData = ref<ModalGearOverviewProps>({})

const showModalMatchedMacros = ref(false)
const modalMatchedMacrosData = ref<MatchedMacrosModalData>({
  matchedMacros: [],
})

const showModalFeedback = ref(false)
const showModalFeedbackHistory = ref(false)
const highlightFeedbackId = ref<number | undefined>(undefined)

// 全局单例偏好设置弹窗状态
export interface PreferencesModalOptions {
  settingGroup?: SettingGroupKey
  appShowUp?: boolean
  appShowFp?: boolean
}
const showModalPreferences = ref(false)
const modalPreferencesOptions = ref<PreferencesModalOptions>({})

// 记录当前已打开的偏好设置弹窗数量，供页面引导避让弹窗遮挡
const openPreferencesModalCount = ref(0)
const isPreferencesModalOpen = computed(() => openPreferencesModalCount.value > 0)
const setPreferencesModalOpenState = (opened: boolean) => {
  openPreferencesModalCount.value = Math.max(0, openPreferencesModalCount.value + (opened ? 1 : -1))
}

export function useAppModals() {
  const store = useStore()
  const { t } = useLocale()
  const { alertError } = useDialog()

  const copyAsMacro = async (
    macroMap: Record<MacroGenerateMode, string>,
    container?: HTMLElement | undefined
  ): Promise<{ result: "success" | "info" | "error"; msg: string } | undefined> => {
    const funcConfig = store.funcConfig
    let macroContent = macroMap[funcConfig.macro_generate_mode]
    if (!macroContent) {
      return { result: 'info', msg: t('common.message.nothing_to_copy') }
    }
    macroContent = macroContent.split('\r\n').map(line => `${funcConfig.macro_copy_prefix}${line}`).join('\r\n')
    if (funcConfig.macro_direct_copy) {
      const errored = await CopyToClipboard(macroContent, container)
      if (errored) {
        return { result: 'error', msg: t('common.message.copy_failed') }
      }
      return { result: 'success', msg: t('common.message.copy_succeed') }
    } else {
      macroMapValue.value = macroMap
      showCopyMacroModal.value = true
    }
  }

  const joinItemsToWorkflow = (items: Record<number, number>) => {
    itemsToJoinInWorkflow.value = items
    showModalJoinInWorkflow.value = true
  }

  const displayCheckUpdatesModal = () => {
    showCheckUpdatesModal.value = true
  }

  const displayLoginModal = (action: "login" | "register" | "edituser" = 'login') => {
    loginAction.value = action
    showModalLogin.value = true
  }

  const displayCloudSyncModal = () => {
    showModalCloudSync.value = true
  }

  const showItemPriceDetail = (items: ItemInfo[]) => {
    if (showModalItemPriceDetail.value) {
      alertError(t('common.message.cannot_open_same_modal'))
      return
    }
    modalItemPriceDetailItems.value = items
    showModalItemPriceDetail.value = true
  }

  const displayGearOverviewModal = (options: ModalGearOverviewProps) => {
    modalGearOverviewData.value = options
    showModalGearOverview.value = true
  }

  const displayMatchedMacrosModal = (data: MatchedMacrosModalData) => {
    modalMatchedMacrosData.value = data
    showModalMatchedMacros.value = true
  }

  const displayFeedbackModal = () => {
    showModalFeedback.value = true
  }

  const displayFeedbackHistoryModal = (feedbackId?: number) => {
    highlightFeedbackId.value = feedbackId
    showModalFeedbackHistory.value = true
  }

  const displayPreferencesModal = (options: PreferencesModalOptions = {}) => {
    modalPreferencesOptions.value = options
    showModalPreferences.value = true
  }

  return {
    showCopyMacroModal,
    macroMapValue,
    copyAsMacro,

    showModalJoinInWorkflow,
    itemsToJoinInWorkflow,
    joinItemsToWorkflow,

    showCheckUpdatesModal,
    displayCheckUpdatesModal,

    loginAction,
    showModalLogin,
    displayLoginModal,

    showModalCloudSync,
    displayCloudSyncModal,

    showModalItemPriceDetail,
    modalItemPriceDetailItems,
    showItemPriceDetail,

    showModalGearOverview,
    modalGearOverviewData,
    displayGearOverviewModal,

    showModalMatchedMacros,
    modalMatchedMacrosData,
    displayMatchedMacrosModal,

    showModalFeedback,
    displayFeedbackModal,

    showModalFeedbackHistory,
    highlightFeedbackId,
    displayFeedbackHistoryModal,

    showModalPreferences,
    modalPreferencesOptions,
    displayPreferencesModal,

    isPreferencesModalOpen,
    setPreferencesModalOpenState,
  }
}

export default useAppModals
