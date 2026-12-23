<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, provide } from 'vue'
import {
  AddSharp,
  AllInclusiveSharp,
  ChevronLeftOutlined,
  ChevronRightOutlined,
  DeleteFilled,
  DeleteSweepRound,
  EditNoteOutlined,
  OpenInNewOutlined,
  QueryStatsFilled,
  SettingsSharp,
  TableViewOutlined,
  UnfoldLessSharp,
  UnfoldMoreSharp,
} from '@vicons/material'
import type { DropdownOption, InputInst } from 'naive-ui'
import TooltipButton from '@/components/ui/TooltipButton.vue'
import ItemSelector from '@/components/item/ItemSelector.vue'
import ItemSelectTable from '@/components/item/ItemSelectTable.vue'
import CraftStatements from '@/components/craft/CraftStatements.vue'
import CraftStatistics from '@/components/craft/CraftStatistics.vue'
import CraftRecommProcess from '@/components/craft/CraftRecommProcess.vue'
import CraftStatementsPro from '@/components/craft/CraftStatementsPro.vue'
import NotebookPanel from '@/views/workflow/components/NotebookPanel.vue'
import ShareWorkflowPop from '@/views/workflow/components/ShareWorkflowPop.vue'
import ImportItemListPop from '@/views/workflow/components/ImportItemListPop.vue'
import { useLazyMount } from '@/composables/useLazyMount'

const ModalCostAndBenefit = defineAsyncComponent(() => import('@/components/modals/ModalCostAndBenefit.vue'))
const ModalWorkflowsManage = defineAsyncComponent(() => import('@/views/workflow/components/ModalWorkflowsManage.vue'))
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { useDialog } from '@/composables/useDialog'
import useUiTools from '@/composables/useUiTools'
import { useWorkflowState } from '@/composables/useWorkflowState'
import { useCostAndBenefit } from '@/composables/useCostAndBenefit'
import { useWorkflowStatistics } from '@/composables/useWorkflowStatistics'
import { useWorkflowViewSlider } from '@/views/workflow/composables/useWorkflowViewSlider'
import { useAppModals } from '@/composables/useAppModals'
import { onInventoryChange, offInventoryChange } from '@/composables/useInventoryPlugin'
import type { SpotlightTourStep } from '@/types/tour'
import type SpotlightTour from '@/components/templates/SpotlightTour.vue'
import { getDefaultWorkflow, _VAR_MAX_WORKFLOW, type Workflow } from '@/types/workstate/workflow'
import type { ItemInfo } from '@/types/item'
import { addToCurrentWorkflowKey, reverseRecipeLookupKey, focusRecipeKey } from '@/constants/vue-injects'

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()
const { confirmWarning } = useDialog()
const { renderIcon, optionsRenderer } = useUiTools()
const NAIVE_UI_MESSAGE = useMessage()
const { isPreferencesModalOpen, displayPreferencesModal } = useAppModals()

// #region workflow state & statistics
const { workState, currentWorkflow } = useWorkflowState()
const {
  craftTargetsArray,
  statementData,
  proStatementData,
  recommProcessGroups,
} = useWorkflowStatistics(currentWorkflow)
// #endregion

// #region UI state & heights
const selectedAnaTab = ref('statistics')

const headerBlock = ref<HTMLElement>()
const contentBlockRef = ref<HTMLElement>()
const sliderRef = ref<HTMLElement>()
const statisticsCardRef = ref<{ setFolded: (folded: boolean) => void } | null>(null)
const proStatementInstace = ref<InstanceType<typeof CraftStatementsPro>>()
const windowWidth = ref(window.innerWidth)
const windowHeight = ref(window.innerHeight)
const headerHeight = ref(0)
// 统一 JS 与 CSS 的布局分界，确保移动端、窄窗口与竖屏显示器行为一致
const isStackedLayout = computed(() => isMobile.value || windowWidth.value < 768)

const updateHeights = () => {
  windowWidth.value = window.innerWidth
  windowHeight.value = window.innerHeight
  if (headerBlock.value?.offsetHeight) {
    headerHeight.value = headerBlock.value.offsetHeight + 20 // 考虑padding
  } else {
    headerHeight.value = 0
  }
}

const handleWorkflowInventoryChange = (changedItemIds: number[]) => {
  if (
    selectedAnaTab.value === 'statements'
    && store.userConfig.receive_third_party_data
    && store.funcConfig.inventory_use_plugin_data
  ) {
    proStatementInstace.value?.applyInventoryChanges(changedItemIds)
  }
}

const handleKeydown = (e: KeyboardEvent) => {
  if (isStackedLayout.value) return
  if (showWorkflowTour.value && activeTourStepKey.value !== 'switch-view-right') return
  const shortcutMode = store.userConfig.workflow_switch_shortcut
  if (shortcutMode === 'disabled') return

  const activeElement = document.activeElement
  if (
    activeElement &&
    (activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      (activeElement as HTMLElement).isContentEditable)
  ) {
    return
  }

  const isLeft = e.key === 'ArrowLeft'
  const isRight = e.key === 'ArrowRight'
  if (!isLeft && !isRight) return

  if (shortcutMode === 'arrow') {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (isRight && workState.value.pageView === 'AB') {
      e.preventDefault()
      workState.value.pageView = 'BC'
    } else if (isLeft && workState.value.pageView === 'BC') {
      e.preventDefault()
      workState.value.pageView = 'AB'
    }
  } else if (shortcutMode === 'ctrl_arrow') {
    if (!e.ctrlKey || e.altKey || e.shiftKey) return
    if (isRight && workState.value.pageView === 'AB') {
      e.preventDefault()
      workState.value.pageView = 'BC'
    } else if (isLeft && workState.value.pageView === 'BC') {
      e.preventDefault()
      workState.value.pageView = 'AB'
    }
  }
}

onMounted(() => {
  updateHeights()
  window.addEventListener('resize', updateHeights)
  window.addEventListener('keydown', handleKeydown)
  onInventoryChange(handleWorkflowInventoryChange)
  scheduleWorkflowTourLaunch()
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateHeights)
  window.removeEventListener('keydown', handleKeydown)
  offInventoryChange(handleWorkflowInventoryChange)
  clearWorkflowTouchTimer()
  clearWorkflowTourLaunchTimer()
})
const pageHeightVals = computed(() => {
  const pageHeight = windowHeight.value - 272
  const contentHeight = pageHeight - headerHeight.value
  if (isStackedLayout.value) {
    return {
      notebookMenu: '420px',
      itemSelectTable: 'auto',
      statisticsBlock: undefined,
      statementsBlock: 'auto',
      recommProcess: 'auto',
      recommProcessContainer: '60px',
    }
  } else {
    return {
      notebookMenu: (contentHeight - 5) + 'px',
      itemSelectTable: (contentHeight - 65) + 'px',
      statisticsBlock: (contentHeight / 2 - 45),
      statementsBlock: (contentHeight - 50) + 'px',
      recommProcess: contentHeight + 'px',
      recommProcessContainer: (contentHeight + 12) + 'px', // tabpane 有 12px 的 padding-top
    }
  }
})
// #endregion

// #region header
const getWorkflowDisplayName = (flow: Workflow, flowIndex: number) => {
  return flow.name || t('workflow.text.workflow_with_index', flowIndex + 1)
}

const handleAddWorkflow = () => {
  if (workState.value.workflows.length >= _VAR_MAX_WORKFLOW) {
    NAIVE_UI_MESSAGE.warning(t('workflow.message.max_len', _VAR_MAX_WORKFLOW))
    return
  }
  workState.value.workflows.push(getDefaultWorkflow())
  nextTick(updateHeights)
}
const showWorkflowsManageModal = ref(false)
const mountedWorkflowsManageModal = useLazyMount(showWorkflowsManageModal)
const handleManageWorkflows = () => {
  showWorkflowsManageModal.value = true
}
const handleFixWorkStateAfterWorkflowsManaged = () => {
  if (workState.value.currentWorkflow >= workState.value.workflows.length) {
    workState.value.currentWorkflow = workState.value.workflows.length - 1
  }
  nextTick(updateHeights)
}

// 工作流按钮右键菜单与长按交互
const showWorkflowMenu = ref(false)
const workflowMenuX = ref(0)
const workflowMenuY = ref(0)
const workflowMenuTargetIndex = ref(-1)

let workflowTouchTimer: ReturnType<typeof setTimeout> | undefined
let workflowLongPressTriggered = false
const clearWorkflowTouchTimer = () => {
  if (workflowTouchTimer !== undefined) {
    clearTimeout(workflowTouchTimer)
    workflowTouchTimer = undefined
  }
}

const handleSwitchWorkflow = (flowIndex: number) => {
  // 移动端长按已弹出菜单时，忽略松手后触发的点击切换
  if (workflowLongPressTriggered) {
    workflowLongPressTriggered = false
    return
  }
  workState.value.currentWorkflow = flowIndex
}

const openWorkflowContextMenu = (x: number, y: number, flowIndex: number) => {
  showWorkflowMenu.value = false
  nextTick(() => {
    workflowMenuTargetIndex.value = flowIndex
    workflowMenuX.value = x
    workflowMenuY.value = y
    showWorkflowMenu.value = true
  })
}

const handleWorkflowContextMenu = (e: MouseEvent, flowIndex: number) => {
  e.preventDefault()
  let x = e.clientX
  let y = e.clientY
  // 通过键盘触发菜单时坐标为 (0, 0)，改为定位到按钮下方
  if (x === 0 && y === 0 && e.currentTarget instanceof HTMLElement) {
    const rect = e.currentTarget.getBoundingClientRect()
    x = rect.left + rect.width / 2
    y = rect.bottom
  }
  openWorkflowContextMenu(x, y, flowIndex)
}

const handleWorkflowTouchStart = (e: TouchEvent, flowIndex: number) => {
  clearWorkflowTouchTimer()
  workflowLongPressTriggered = false
  workflowTouchTimer = setTimeout(() => {
    const touch = e.touches?.[0]
    if (!touch) return
    workflowLongPressTriggered = true
    openWorkflowContextMenu(touch.clientX, touch.clientY, flowIndex)
  }, 500)
}
const handleWorkflowTouchMove = () => {
  clearWorkflowTouchTimer()
}
const handleWorkflowTouchEnd = () => {
  clearWorkflowTouchTimer()
}

const workflowMenuOptions = computed<DropdownOption[]>(() => {
  const canDelete = workState.value.workflows.length > 1
  return [
    {
      key: 'rename',
      label: t('common.rename'),
      icon: renderIcon(EditNoteOutlined),
    },
    {
      key: 'delete',
      label: t('common.delete'),
      disabled: !canDelete,
      description: canDelete ? undefined : t('workflow.text.min_len'),
      props: canDelete ? { style: 'color: var(--app-color-error);' } : undefined,
      icon: renderIcon(DeleteFilled, canDelete ? { color: 'var(--app-color-error)' } : undefined),
    },
  ]
})

const handleWorkflowMenuClickOutside = () => {
  showWorkflowMenu.value = false
}

// 重命名单个工作流弹窗
const showRenameWorkflowModal = ref(false)
const renameWorkflowIndex = ref(-1)
const renameWorkflowInput = ref('')
const renameInputRef = ref<InputInst | null>(null)

const handleOpenRenameWorkflowModal = (flowIndex: number) => {
  const targetFlow = workState.value.workflows[flowIndex]
  if (!targetFlow) return
  renameWorkflowIndex.value = flowIndex
  renameWorkflowInput.value = targetFlow.name ?? ''
  showRenameWorkflowModal.value = true
  nextTick(() => {
    renameInputRef.value?.focus()
    renameInputRef.value?.select()
  })
}

const handleConfirmRenameWorkflow = () => {
  const targetFlow = workState.value.workflows[renameWorkflowIndex.value]
  if (!targetFlow) {
    showRenameWorkflowModal.value = false
    return
  }
  targetFlow.name = renameWorkflowInput.value.trim()
  showRenameWorkflowModal.value = false
  NAIVE_UI_MESSAGE.success(t('common.save_succeed'))
  nextTick(updateHeights)
}

const handleRenameInputKeydownEnter = (e: KeyboardEvent) => {
  if (e.isComposing) return
  handleConfirmRenameWorkflow()
}

const handleDeleteWorkflow = async (flowIndex: number) => {
  if (workState.value.workflows.length <= 1) {
    NAIVE_UI_MESSAGE.warning(t('workflow.text.min_len'))
    return
  }
  const targetFlow = workState.value.workflows[flowIndex]
  if (!targetFlow) return

  const workflowName = getWorkflowDisplayName(targetFlow, flowIndex)
  const confirmed = await confirmWarning(
    t('common.message.confirm_delete_with_name', { name: workflowName })
    + '\n' + t('common.message.operation_irreversible')
  )
  if (!confirmed) return

  // 确认弹窗异步返回后再次校验，避免期间状态变化导致越界或删空
  if (
    workState.value.workflows.length <= 1
    || flowIndex < 0
    || flowIndex >= workState.value.workflows.length
  ) {
    return
  }
  workState.value.workflows.splice(flowIndex, 1)
  if (workState.value.currentWorkflow >= flowIndex) {
    workState.value.currentWorkflow = Math.max(0, workState.value.currentWorkflow - 1)
  }
  NAIVE_UI_MESSAGE.success(t('common.message.deleted'))
  nextTick(updateHeights)
}

const handleWorkflowMenuSelect = (key: string | number) => {
  showWorkflowMenu.value = false
  const targetIndex = workflowMenuTargetIndex.value
  if (targetIndex < 0 || targetIndex >= workState.value.workflows.length) return
  if (key === 'rename') {
    handleOpenRenameWorkflowModal(targetIndex)
  } else if (key === 'delete') {
    void handleDeleteWorkflow(targetIndex)
  }
}
// #endregion

// #region content(block swap)
const pageViewModel = computed({
  get: () => workState.value.pageView,
  set: (val) => {
    workState.value.pageView = val
  },
})

const {
  isAnimating: isSwitchingView,
  isDragging: isDraggingView,
  sliderStyle,
  blockAStyle,
  blockCStyle,
  clearActiveAnimations,
  handleWheel,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd,
  handleTouchCancel,
} = useWorkflowViewSlider({
  pageView: pageViewModel,
  isStackedLayout,
  contentBlockRef,
  sliderRef,
})
// #endregion

// #region notebook actions
const notebookPanelRef = ref<InstanceType<typeof NotebookPanel>>()

const handleAddNotebookItem = (itemId: number) => {
  if (!itemId) {
    NAIVE_UI_MESSAGE.error('ITEM NOT FOUND'); return
  }
  currentWorkflow.value.targetItems[itemId] ??= 0
  currentWorkflow.value.targetItems[itemId]++
  currentWorkflow.value.preparedItems.craftTarget[itemId] ??= 0
  if (isMobile.value) {
    NAIVE_UI_MESSAGE.success(t('workflow.join_in_workflow.message.join_succeed'))
  }
}

provide(addToCurrentWorkflowKey, (itemId: number) => {
  handleAddNotebookItem(itemId)
})

provide(reverseRecipeLookupKey, (item: ItemInfo) => {
  if (workState.value.pageView === 'BC') {
    workState.value.pageView = 'AB'
  }
  notebookPanelRef.value?.searchByMaterial(item)
})

provide(focusRecipeKey, (item: ItemInfo) => {
  if (workState.value.pageView === 'BC') {
    workState.value.pageView = 'AB'
  }
  notebookPanelRef.value?.focusRecipe(item)
  if (isStackedLayout.value) {
    nextTick(() => {
      const el = document.querySelector('.block-a')
      el?.scrollIntoView({ behavior: 'smooth' })
    })
  }
})
// #endregion

// #region content-items
const handleItemInputValueUpdate = (value: number) => {
  if (!value) return
  if (currentWorkflow.value.targetItems[value]) {
    NAIVE_UI_MESSAGE.info(t('common.message.item_already_have'))
  } else {
    currentWorkflow.value.targetItems[value] = 1
    currentWorkflow.value.preparedItems.craftTarget[value] = 0
  }
}
const handleClearCurrentWorkflow = () => {
  currentWorkflow.value.targetItems = {}
  currentWorkflow.value.preparedItems = {
    craftTarget: {},
    materialsLv1: {},
    materialsLvBase: {},
  }
  NAIVE_UI_MESSAGE.success(t('common.cleared'))
}
const selectCardFolded = ref(false)
const selectCardWidth = computed(() => {
  return selectCardFolded.value ? 'min(200px, 32%)' : 'min(450px, 46%)'
})
const handleSelectCardFoldStatusChanged = (folded: boolean) => {
  clearActiveAnimations()
  selectCardFolded.value = folded
  setTimeout(() => {
    if (proStatementInstace?.value?.updateSize) {
      proStatementInstace.value.updateSize()
    }
  }, 10)
}
// #endregion

// #region content-statistics actions
const recommGroupAllCollapsed = computed(() => {
  let allCollapsed = true
  for (let i = 0; i < recommProcessGroups.value.length; i++) {
    if (currentWorkflow.value.recommData.expandedBlocks[i] && currentWorkflow.value.recommData.expandedBlocks[i].length > 0) {
      allCollapsed = false
    }
  }
  return allCollapsed
})

const canUseNewWindow = computed(() => {
  return !!window.electronAPI && !!window.$syncStore
})
const handleOpenProcessInNewWindow = () => {
  const pageTitle = t('workflow.recomm_process')
  const pageUrl = document.location.origin + document.location.pathname + `#/workflow_process?mode=overlay`
  const width = 400; const height = 350
  if (window.electronAPI?.createNewWindow) {
    window.electronAPI.createNewWindow(
      'workflow-process',
      pageUrl,
      width,
      height,
      pageTitle
    )
  } else {
    window.open(
      pageUrl,
      pageTitle,
      `height=${height}, width=${width}, top=200, left=200`
    )
  }
}
const handleCollapseOrUncollapseAllRecommGroupBlocks = () => {
  const cacheRecommGroupAllCollapsed = recommGroupAllCollapsed.value
  for (let i = 0; i < recommProcessGroups.value.length; i++) {
    currentWorkflow.value.recommData.expandedBlocks[i] = cacheRecommGroupAllCollapsed ? ['1'] : []
  }
}
const handleRecommSettingButtonClick = () => {
  displayPreferencesModal({
    settingGroup: 'recomm_process',
    appShowUp: false,
    appShowFp: true,
  })
}

const {
  showModal: showCostAndBenefitModal,
  updatingPrice,
  openModal: handleAnalysisItemPrices,
} = useCostAndBenefit(statementData)
const mountedCostAndBenefitModal = useLazyMount(showCostAndBenefitModal)

const showStatementSyncButton = computed(() => {
  return store.funcConfig.inventory_workflow_enable_sync || (
      store.userConfig.receive_third_party_data && store.funcConfig.inventory_use_plugin_data && !!window.wsApi
    ) && selectedAnaTab.value === 'statements'
})
const showStatementRevSyncButton = computed(() => {
  return store.funcConfig.inventory_workflow_enable_sync_reverse && !(
      store.userConfig.receive_third_party_data && store.funcConfig.inventory_use_plugin_data && !!window.wsApi
    ) && selectedAnaTab.value === 'statements'
})

const handleSetStatementPreparedByInventory = () => {
  if (proStatementInstace?.value?.setPreparedItemsByInventory) {
    proStatementInstace.value.setPreparedItemsByInventory()
    NAIVE_UI_MESSAGE.success(t('common.message.sync_succeed'))
  } else {
    NAIVE_UI_MESSAGE.error('proStatementInstace Ref Notfound')
  }
}
const setInventoryByStatementPrepared = () => {
  if (proStatementInstace?.value?.setInventoryByPreparedItems) {
    proStatementInstace.value.setInventoryByPreparedItems()
    NAIVE_UI_MESSAGE.success(t('common.message.sync_succeed'))
  } else {
    NAIVE_UI_MESSAGE.error('proStatementInstace Ref Notfound')
  }
}
// #endregion

// #region workflow initial tour
const showWorkflowTour = ref(false)
const activeTourStepKey = ref('')
const workflowTourRef = ref<InstanceType<typeof SpotlightTour> | null>(null)
let workflowTourLaunchTimer: ReturnType<typeof setTimeout> | undefined

const clearWorkflowTourLaunchTimer = () => {
  if (workflowTourLaunchTimer !== undefined) {
    clearTimeout(workflowTourLaunchTimer)
    workflowTourLaunchTimer = undefined
  }
}

const waitNextFrame = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => resolve())
})

/** 等待视图滑移动画结束（附带超时兜底，确保测量目标元素坐标时已完全落位） */
const waitForViewSwitchSettled = async () => {
  await nextTick()
  await waitNextFrame()
  if (isSwitchingView.value) {
    await new Promise<void>((resolve) => {
      const timeoutId = setTimeout(() => {
        stop()
        resolve()
      }, 450)
      const stop = watch(isSwitchingView, (animating) => {
        if (!animating) {
          clearTimeout(timeoutId)
          stop()
          resolve()
        }
      })
    })
  }
  await waitNextFrame()
}

const ensurePageView = async (targetView: "AB" | "BC") => {
  if (isStackedLayout.value) return
  const needSwitch = workState.value.pageView !== targetView
  if (needSwitch) {
    workState.value.pageView = targetView
    await nextTick()
  }
  if (needSwitch || isSwitchingView.value) {
    await waitForViewSwitchSettled()
  }
}

const scrollTargetIntoViewIfStacked = async (selector: string) => {
  if (!isStackedLayout.value) return
  await nextTick()
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  await new Promise<void>((resolve) => setTimeout(resolve, 260))
}

const getAnaTabTarget = (tabName: "statistics" | "statements" | "processes") => {
  const titleEl = document.querySelector<HTMLElement>(`[data-tour="workflow-tab-${tabName}"]`)
  if (!titleEl) return null
  return titleEl.closest<HTMLElement>('.n-tabs-tab') ?? titleEl
}

const workflowTourSteps = computed<SpotlightTourStep[]>(() => [
  {
    key: 'notebook',
    target: '#card-workflow-content-notebooks',
    title: t('workflow.tour.steps.notebook.title'),
    description: t('workflow.tour.steps.notebook.desc'),
    placement: 'right',
    padding: 4,
    beforeEnter: async () => {
      notebookPanelRef.value?.expandCard()
      await ensurePageView('AB')
      await scrollTargetIntoViewIfStacked('#card-workflow-content-notebooks')
    },
  },
  {
    key: 'notebook-search',
    target: '[data-tour="workflow-notebook-search"]',
    title: t('workflow.tour.steps.notebook_search.title'),
    description: t('workflow.tour.steps.notebook_search.desc'),
    placement: 'bottom',
    padding: 6,
    beforeEnter: async () => {
      notebookPanelRef.value?.expandCard()
      await ensurePageView('AB')
      await scrollTargetIntoViewIfStacked('[data-tour="workflow-notebook-search"]')
    },
  },
  {
    key: 'workflow-switcher',
    target: '[data-tour="workflow-switcher"]',
    title: t('workflow.tour.steps.workflow_switcher.title'),
    description: t('workflow.tour.steps.workflow_switcher.desc'),
    placement: 'bottom',
    padding: 4,
    beforeEnter: async () => {
      await scrollTargetIntoViewIfStacked('[data-tour="workflow-switcher"]')
    },
  },
  {
    key: 'switch-view-right',
    target: '[data-tour="workflow-switch-right"]',
    title: t('workflow.tour.steps.switch_view.title'),
    description: t('workflow.tour.steps.switch_view.desc'),
    actionHint: t('workflow.tour.steps.switch_view.action_hint'),
    placement: 'left',
    padding: 8,
    radius: 999,
    allowTargetClick: true,
    skip: () => isStackedLayout.value,
    beforeEnter: async () => {
      await ensurePageView('AB')
    },
  },
  {
    key: 'analysis-statistics',
    target: () => getAnaTabTarget('statistics'),
    title: t('workflow.tour.steps.tab_statistics.title'),
    description: t('workflow.tour.steps.tab_statistics.desc'),
    placement: 'bottom',
    padding: 4,
    beforeEnter: async () => {
      await ensurePageView('BC')
      statisticsCardRef.value?.setFolded(false)
      selectedAnaTab.value = 'statistics'
      await nextTick()
      await scrollTargetIntoViewIfStacked('[data-tour="workflow-tab-statistics"]')
    },
  },
  {
    key: 'analysis-statements',
    target: () => getAnaTabTarget('statements'),
    title: t('workflow.tour.steps.tab_statements.title'),
    description: t('workflow.tour.steps.tab_statements.desc'),
    placement: 'bottom',
    padding: 4,
    beforeEnter: async () => {
      await ensurePageView('BC')
      statisticsCardRef.value?.setFolded(false)
      selectedAnaTab.value = 'statements'
      await nextTick()
      await scrollTargetIntoViewIfStacked('[data-tour="workflow-tab-statements"]')
    },
  },
  {
    key: 'analysis-processes',
    target: () => getAnaTabTarget('processes'),
    title: t('workflow.tour.steps.tab_processes.title'),
    description: t('workflow.tour.steps.tab_processes.desc'),
    placement: 'bottom',
    padding: 4,
    beforeEnter: async () => {
      await ensurePageView('BC')
      statisticsCardRef.value?.setFolded(false)
      selectedAnaTab.value = 'processes'
      await nextTick()
      await scrollTargetIntoViewIfStacked('[data-tour="workflow-tab-processes"]')
    },
  },
])

const scheduleWorkflowTourLaunch = () => {
  clearWorkflowTourLaunchTimer()
  if (store.userConfig.workflow_tour_completed || isPreferencesModalOpen.value || showWorkflowTour.value) {
    return
  }
  workflowTourLaunchTimer = setTimeout(() => {
    workflowTourLaunchTimer = undefined
    if (!store.userConfig.workflow_tour_completed && !isPreferencesModalOpen.value && !showWorkflowTour.value) {
      showWorkflowTour.value = true
    }
  }, 260)
}

const mobileActiveTab = ref<"notebook" | "items" | "analysis">('notebook')
const mobileSelectedItemCount = computed(() => Object.keys(currentWorkflow.value.targetItems || {}).length)
const handleMobileTabChange = (tab: "notebook" | "items" | "analysis") => {
  mobileActiveTab.value = tab
  const mainScroll = document.querySelector('#main-content .n-layout-scroll-container') as HTMLElement | null
  if (mainScroll) {
    mainScroll.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }
}

const handleWorkflowTourStepChange = (stepKey: string) => {
  activeTourStepKey.value = stepKey
  if (isMobile.value) {
    if (stepKey === 'notebook' || stepKey === 'notebook-search') {
      mobileActiveTab.value = 'notebook'
    } else if (stepKey.startsWith('analysis-')) {
      mobileActiveTab.value = 'analysis'
    }
  }
}

const handleWorkflowTourFinish = () => {
  activeTourStepKey.value = ''
  store.userConfig.workflow_tour_completed = true
  store.updateUserConfig()
}

// 引导期间仅在步骤 4 允许通过滚轮切换布局，其他步骤阻止误触翻页
const handleContentWheel = (e: WheelEvent) => {
  if (showWorkflowTour.value && activeTourStepKey.value !== 'switch-view-right') {
    return
  }
  handleWheel(e)
}

watch(
  () => workState.value.pageView,
  (newView) => {
    if (
      showWorkflowTour.value
      && activeTourStepKey.value === 'switch-view-right'
      && newView === 'BC'
    ) {
      workflowTourRef.value?.next()
    }
  }
)

watch(
  [() => store.userConfig.workflow_tour_completed, isPreferencesModalOpen],
  ([completed, prefOpen]) => {
    if (!completed && !prefOpen) {
      scheduleWorkflowTourLaunch()
    }
  }
)
// #endregion
</script>

<template>
  <div
    id="main-container"
    class="wrapper"
    :class="[
      isStackedLayout ? 'is-stacked' : 'is-slider',
      isMobile ? 'has-mobile-bottom-bar' : '',
    ]"
  >
    <n-card
      embedded
      :bordered="false"
      :size="isMobile ? 'small' : 'medium'"
      class="header-block"
      :class="store.userConfig.custom_background ? 'glasscard' : ''"
      data-tour="workflow-switcher"
    >
      <div class="block" ref="headerBlock">
        <div class="action">
          <p v-if="!isMobile"><i class="xiv sync-invert"></i> {{ t('workflow.text.switch_workflows') }}</p>
          <div :class="isMobile ? 'mobile-scroll-x w-full items-center gap-1.5 py-0.5' : 'flex flex-wrap gap-1'">
            <n-button
              v-for="(flow, flowIndex) in workState.workflows"
              :key="flowIndex"
              :size="isMobile ? 'small' : 'tiny'"
              :type="flowIndex === workState.currentWorkflow ? 'primary' : 'default'"
              class="shrink-0"
              :style="isMobile ? 'min-height: 34px;' : undefined"
              @click="handleSwitchWorkflow(flowIndex)"
              @contextmenu="handleWorkflowContextMenu($event, flowIndex)"
              @touchstart.passive="handleWorkflowTouchStart($event, flowIndex)"
              @touchmove.passive="handleWorkflowTouchMove"
              @touchend.passive="handleWorkflowTouchEnd"
              @touchcancel.passive="handleWorkflowTouchEnd"
            >
              {{ getWorkflowDisplayName(flow, flowIndex) }}
            </n-button>
            <TooltipButton
              :size="isMobile ? 'small' : 'tiny'"
              square
              class="shrink-0"
              :style="isMobile ? 'min-width: 34px; min-height: 34px;' : undefined"
              :icon="AddSharp"
              :icon-size="16"
              :tip="t('workflow.text.add_a_workflow')"
              @click="handleAddWorkflow"
            />
            <TooltipButton
              :size="isMobile ? 'small' : 'tiny'"
              square
              class="shrink-0"
              :style="isMobile ? 'min-width: 34px; min-height: 34px;' : undefined"
              :icon="SettingsSharp"
              :icon-size="isMobile ? 16 : 14"
              :tip="t('workflow.text.manage_existed_workflows')"
              @click="handleManageWorkflows"
            />
          </div>
        </div>
      </div>
    </n-card>
    <div
      ref="contentBlockRef"
      class="content-block"
      :style="{
        '--select-card-width': selectCardWidth,
      }"
      @wheel="handleContentWheel"
      @touchstart.passive="handleTouchStart"
      @touchmove.passive="handleTouchMove"
      @touchend.passive="handleTouchEnd"
      @touchcancel.passive="handleTouchCancel"
    >
      <div
        ref="sliderRef"
        class="slider-container"
        :class="{
          'is-animating': isSwitchingView,
          'is-dragging': isDraggingView,
        }"
        :style="sliderStyle"
      >
        <NotebookPanel
          v-show="!isMobile || mobileActiveTab === 'notebook'"
          ref="notebookPanelRef"
          v-model:selected-job="workState.selectedJob"
          v-model:selected-menu="workState.selectedMenu"
          v-model:selected-content-group="workState.selectedContentGroup"
          v-model:selected-item="workState.selectedItem"
          v-model:notebook-search-history="workState.notebookSearchHistory"
          :menu-height="pageHeightVals.notebookMenu"
          :style="blockAStyle"
          @add-item="handleAddNotebookItem"
        />
        <FoldableCard
          v-show="!isMobile || mobileActiveTab === 'items'"
          card-key="workflow-content-items"
          class="items-wrapper block-b"
          :unfoldable="isMobile"
          :fold-direction="isStackedLayout ? 'vertical' : 'horizontal'"
          @on-card-fold-status-changed="handleSelectCardFoldStatusChanged"
        >
          <template #header>
            <i class="xiv square-1"></i>
            <span class="card-title__text">{{ t('common.select_item2') }}</span>
            <template v-if="!isMobile">
              <ImportItemListPop>
                <a v-show="!selectCardFolded" class="text-app-sm ml-1 px-0.5 py-px" href="javascript:void(0);">
                  [{{ t('common.import') }}]
                </a>
              </ImportItemListPop>
              <ShareWorkflowPop :items="currentWorkflow.targetItems">
                <a
                  v-show="!selectCardFolded"
                  class="text-app-sm px-0.5 py-px"
                  href="javascript:void(0);"
                >
                  [{{ t('common.share') }}]
                </a>
              </ShareWorkflowPop>
            </template>
          </template>
          <div class="block items-block">
            <div v-if="isMobile" class="flex items-center gap-2 mb-1">
              <ImportItemListPop>
                <n-button size="small" secondary class="flex-1" style="min-height: 36px;">
                  {{ t('common.import') }}
                </n-button>
              </ImportItemListPop>
              <ShareWorkflowPop :items="currentWorkflow.targetItems">
                <n-button size="small" secondary class="flex-1" style="min-height: 36px;">
                  {{ t('common.share') }}
                </n-button>
              </ShareWorkflowPop>
            </div>
            <div class="top-actions">
              <n-input-group>
                <n-input-group-label>{{ t('common.add_item') }}</n-input-group-label>
                <ItemSelector
                  @on-item-selected="handleItemInputValueUpdate"
                />
              </n-input-group>
            </div>
            <div class="content-table">
              <ItemSelectTable
                v-model:items="currentWorkflow.targetItems"
                show-item-details
                :item-span-max-width="isMobile ? '160px' : '230px'"
                :content-height="pageHeightVals.itemSelectTable"
              />
            </div>
            <div class="bottom-actions">
              <TooltipButton
                :icon="DeleteSweepRound"
                :text="t('common.clear')"
                :tip="t('workflow.text.clear_current_workflow')"
                @click="handleClearCurrentWorkflow"
              />
            </div>
          </div>
        </FoldableCard>
        <FoldableCard
          v-show="!isMobile || mobileActiveTab === 'analysis'"
          ref="statisticsCardRef"
          card-key="workflow-content-statistics"
          class="statistics-wrapper block-c"
          :unfoldable="!isStackedLayout || isMobile"
          :style="blockCStyle"
        >
          <template #header>
            <i class="xiv square-2"></i>
            <span class="card-title__text">{{ t('common.view_analysis') }}</span>
            <template v-if="!isMobile">
              <a
                class="card-title__extra"
                href="javascript:void(0);"
                :disabled="updatingPrice"
                :style="updatingPrice ? 'cursor: not-allowed; color: gray;' : 'cursor: pointer;'"
                @click="handleAnalysisItemPrices"
              >
                [{{ updatingPrice ? t('common.loading') : t('statistics.group.cost_and_benefit.title') }}]
              </a>
              <a
                v-show="showStatementSyncButton"
                class="card-title__extra"
                href="javascript:void(0);"
                style="cursor: pointer;"
                :title="t('workflow.tooltip.set_prepared_by_inventory')"
                @click="handleSetStatementPreparedByInventory"
              >
                [{{ t('workflow.text.sync_from_inventory') }}]
              </a>
              <a
                v-show="showStatementRevSyncButton"
                class="card-title__extra"
                href="javascript:void(0);"
                style="cursor: pointer;"
                :title="t('workflow.tooltip.set_inventory_by_prepared')"
                @click="setInventoryByStatementPrepared"
              >
                [{{ t('workflow.text.sync_to_inventory') }}]
              </a>
            </template>
          </template>
          <div class="block">
            <div v-if="isMobile" class="flex flex-wrap items-center gap-1.5 mb-2">
              <n-button
                size="small"
                secondary
                type="primary"
                :loading="updatingPrice"
                style="min-height: 34px;"
                @click="handleAnalysisItemPrices"
              >
                {{ updatingPrice ? t('common.loading') : t('statistics.group.cost_and_benefit.title') }}
              </n-button>
              <n-button
                v-show="showStatementSyncButton"
                size="small"
                secondary
                style="min-height: 34px;"
                @click="handleSetStatementPreparedByInventory"
              >
                {{ t('workflow.text.sync_from_inventory') }}
              </n-button>
              <n-button
                v-show="showStatementRevSyncButton"
                size="small"
                secondary
                style="min-height: 34px;"
                @click="setInventoryByStatementPrepared"
              >
                {{ t('workflow.text.sync_to_inventory') }}
              </n-button>
            </div>
            <n-tabs v-model:value="selectedAnaTab" type="segment" animated class="h-full">
              <n-tab-pane name="statistics">
                <template #tab>
                  <div class="tab-title" data-tour="workflow-tab-statistics">
                    <n-icon :size="16"><QueryStatsFilled /></n-icon>
                    <div>{{ t('common.statistics') }}</div>
                  </div>
                </template>
                <CraftStatistics
                  :statistics="statementData"
                  :list-height="pageHeightVals.statisticsBlock"
                />
              </n-tab-pane>
              <n-tab-pane name="statements">
                <template #tab>
                  <div class="tab-title" data-tour="workflow-tab-statements">
                    <n-icon :size="16"><TableViewOutlined /></n-icon>
                    <div>{{ t('common.statement') }}</div>
                  </div>
                </template>
                <CraftStatements
                  v-if="store.funcConfig.use_traditional_statement"
                  v-bind="statementData"
                />
                <CraftStatementsPro
                  v-else
                  ref="proStatementInstace"
                  v-model:items-prepared="currentWorkflow.preparedItems"
                  :craft-targets="craftTargetsArray"
                  :statement-blocks="proStatementData.statementBlocks"
                  :content-height="pageHeightVals.statementsBlock"
                />
              </n-tab-pane>
              <n-tab-pane name="processes" :style="{
                transform: 'translate(0)',
                minHeight: pageHeightVals.recommProcessContainer,
              }">
                <template #tab>
                  <div class="tab-title" data-tour="workflow-tab-processes">
                    <n-icon :size="16"><AllInclusiveSharp /></n-icon>
                    <div>{{ t('common.process') }}</div>
                  </div>
                </template>
                <CraftRecommProcess
                  v-model:expanded-blocks="currentWorkflow.recommData.expandedBlocks"
                  v-model:completed-items="currentWorkflow.recommData.completedItems"
                  :item-groups="recommProcessGroups"
                  :content-max-height="pageHeightVals.recommProcess"
                  content-max-width="1080px"
                />

                <n-float-button-group v-if="!isMobile" right="20px" bottom="5px">
                  <n-tooltip v-if="canUseNewWindow" :trigger="isMobile ? 'manual' : 'hover'" placement="left">
                    <template #trigger>
                      <n-float-button @click="handleOpenProcessInNewWindow">
                        <n-icon>
                          <OpenInNewOutlined />
                        </n-icon>
                      </n-float-button>
                    </template>
                    {{ t('common.open_in_new_window') }}
                  </n-tooltip>
                  <n-tooltip v-if="recommProcessGroups.length" :trigger="isMobile ? 'manual' : 'hover'" placement="left">
                    <template #trigger>
                      <n-float-button @click="handleCollapseOrUncollapseAllRecommGroupBlocks">
                        <n-icon>
                          <UnfoldMoreSharp v-if="recommGroupAllCollapsed" />
                          <UnfoldLessSharp v-else />
                        </n-icon>
                      </n-float-button>
                    </template>
                    {{ recommGroupAllCollapsed ? t('common.expand_all') : t('common.fold_all') }}
                  </n-tooltip>
                  <n-tooltip :trigger="isMobile ? 'manual' : 'hover'" placement="left">
                    <template #trigger>
                      <n-float-button @click="handleRecommSettingButtonClick">
                        <n-icon>
                          <SettingsSharp />
                        </n-icon>
                      </n-float-button>
                    </template>
                    {{ t('common.setting') }}
                  </n-tooltip>
                </n-float-button-group>
              </n-tab-pane>
            </n-tabs>
          </div>
        </FoldableCard>
      </div>

      <n-float-button
        v-if="!isStackedLayout"
        position="absolute"
        class="view-switch-btn view-switch-btn--left"
        :class="{ 'is-visible': workState.pageView === 'BC' }"
        :aria-label="t('recipe.notebook')"
        :aria-hidden="workState.pageView !== 'BC'"
        :tabindex="workState.pageView === 'BC' ? 0 : -1"
        @click="workState.pageView = 'AB'"
      >
        <n-icon class="view-switch-icon"><ChevronLeftOutlined /></n-icon>
      </n-float-button>

      <n-float-button
        v-if="!isStackedLayout"
        position="absolute"
        class="view-switch-btn view-switch-btn--right"
        :class="{ 'is-visible': workState.pageView === 'AB' }"
        data-tour="workflow-switch-right"
        :aria-label="t('common.view_analysis')"
        :aria-hidden="workState.pageView !== 'AB'"
        :tabindex="workState.pageView === 'AB' ? 0 : -1"
        @click="workState.pageView = 'BC'"
      >
        <n-icon class="view-switch-icon"><ChevronRightOutlined /></n-icon>
      </n-float-button>
    </div>

    <n-dropdown
      size="small"
      placement="bottom-start"
      trigger="manual"
      :x="workflowMenuX"
      :y="workflowMenuY"
      :options="workflowMenuOptions"
      :render-option="optionsRenderer"
      :show="showWorkflowMenu"
      :on-clickoutside="handleWorkflowMenuClickOutside"
      @select="handleWorkflowMenuSelect"
    />

    <MyModal
      v-model:show="showRenameWorkflowModal"
      :icon="EditNoteOutlined"
      :title="t('common.rename')"
      max-width="460px"
    >
      <div class="flex flex-col gap-2">
        <p>{{ t('workflow.text.rename_to') }}</p>
        <n-input
          ref="renameInputRef"
          v-model:value="renameWorkflowInput"
          type="text"
          clearable
          :placeholder="t('workflow.text.workflow_with_index', renameWorkflowIndex + 1)"
          @keydown.enter="handleRenameInputKeydownEnter"
        />
        <p class="text-sub text-app-xs">
          {{ t('workflow.text.workflow_name_default_info', _VAR_MAX_WORKFLOW) }}
        </p>
      </div>
      <template #action>
        <div class="app-modal-footer">
          <n-button @click="showRenameWorkflowModal = false">
            {{ t('common.cancel') }}
          </n-button>
          <n-button type="primary" @click="handleConfirmRenameWorkflow">
            {{ t('common.confirm') }}
          </n-button>
        </div>
      </template>
    </MyModal>

    <ModalWorkflowsManage
      v-if="mountedWorkflowsManageModal"
      v-model:show="showWorkflowsManageModal"
      v-model:workflows="workState.workflows"
      @after-save="handleFixWorkStateAfterWorkflowsManaged"
    />
    <ModalCostAndBenefit
      v-if="mountedCostAndBenefitModal"
      v-model:show="showCostAndBenefitModal"
      :cost-items="statementData.materialsLvBase"
      :benefit-items="statementData.craftTargets"
    />

    <SpotlightTour
      ref="workflowTourRef"
      v-model:show="showWorkflowTour"
      :steps="workflowTourSteps"
      @step-change="handleWorkflowTourStepChange"
      @complete="handleWorkflowTourFinish"
      @skip="handleWorkflowTourFinish"
    />

    <!-- 移动端底部固定 3-Tab 视图切换栏 -->
    <div v-if="isMobile" class="mobile-sticky-bar mobile-workflow-tabbar">
      <button
        type="button"
        class="mobile-workflow-tab-btn"
        :class="{ 'is-active': mobileActiveTab === 'notebook' }"
        @click="handleMobileTabChange('notebook')"
      >
        <n-icon :size="20"><EditNoteOutlined /></n-icon>
        <span class="text-app-xs">{{ t('mobile.tab_notebook') }}</span>
      </button>
      <button
        type="button"
        class="mobile-workflow-tab-btn"
        :class="{ 'is-active': mobileActiveTab === 'items' }"
        @click="handleMobileTabChange('items')"
      >
        <n-badge :value="mobileSelectedItemCount" :max="99" :show="mobileSelectedItemCount > 0" :offset="[6, -2]">
          <n-icon :size="20"><TableViewOutlined /></n-icon>
        </n-badge>
        <span class="text-app-xs">{{ t('mobile.tab_selected') }}</span>
      </button>
      <button
        type="button"
        class="mobile-workflow-tab-btn"
        :class="{ 'is-active': mobileActiveTab === 'analysis' }"
        @click="handleMobileTabChange('analysis')"
      >
        <n-icon :size="20"><QueryStatsFilled /></n-icon>
        <span class="text-app-xs">{{ t('mobile.tab_analysis') }}</span>
      </button>
    </div>

    <n-back-top />
  </div>
</template>

<style scoped>
.tab-title {
  display: flex;
  line-height: 1;
  align-items: center;
  gap: 3px;
}
.wrapper {
  width: 100%;
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .header-block {
    height: auto;
    .action {
      display: flex;
      align-items: center;
    }
  }

  .content-block {
    flex: 1;
    position: relative;
    overflow: hidden;
    overflow: clip;

    .slider-container {
      display: flex;
      height: 100%;
      width: 100%;
      gap: 8px;
      backface-visibility: hidden;
    }
    .slider-container.is-animating,
    .slider-container.is-dragging {
      will-change: transform;
    }

    .view-switch-btn {
      top: 50%;
      z-index: 10;
      opacity: 0;
      pointer-events: none;
      transition:
        opacity var(--app-duration-fast) var(--app-ease-in),
        transform var(--app-duration-fast) var(--app-ease-in),
        background-color var(--app-duration-normal) var(--app-ease-out),
        box-shadow var(--app-duration-normal) var(--app-ease-out);
    }
    .view-switch-btn--left {
      left: 6px;
      transform: translate3d(-8px, -50%, 0) scale(0.92);
    }
    .view-switch-btn--right {
      right: 6px;
      transform: translate3d(8px, -50%, 0) scale(0.92);
    }
    .view-switch-btn.is-visible {
      opacity: 1;
      pointer-events: auto;
      transform: translate3d(0, -50%, 0) scale(1);
      transition:
        opacity var(--app-duration-normal) var(--app-ease-out),
        transform var(--app-duration-normal) var(--app-ease-out);
    }
    .view-switch-btn.is-visible:active {
      transform: translate3d(0, -50%, 0) scale(0.94);
      transition: transform var(--app-duration-fast) var(--app-ease-out);
    }
    .view-switch-icon {
      transition: transform var(--app-duration-fast) var(--app-ease-out);
    }
    .view-switch-btn--left.is-visible:hover .view-switch-icon {
      transform: translateX(-2px);
    }
    .view-switch-btn--right.is-visible:hover .view-switch-icon {
      transform: translateX(2px);
    }

    .block {
      padding: 0 4px;
      height: 100%;
    }
    .items-block {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 5px;

      .top-actions {
        display: flex;
        align-items: center;
        gap: 5px;

        .label {
          font-size: 16px;
        }
        .n-select {
          flex: 1;
        }
      }
      .content-table {
        flex: 1;
      }
      .bottom-actions {
        display: flex;
        justify-content: end;
      }
    }
  }
}

/* 横向双视图滑移布局（桌面 / 宽屏 / 平板横屏） */
.wrapper.is-slider {
  .content-block {
    touch-action: pan-y;

    .block-a, .block-c {
      width: calc(100% - var(--select-card-width) - 8px);
      flex-shrink: 0;
      contain: layout style;
    }
    .block-b {
      width: var(--select-card-width);
      flex-shrink: 0;
      contain: layout style;
    }
  }
}

/* 纵向堆叠布局（手机 / 窄窗口 / 竖屏） */
.wrapper.is-stacked {
  .header-block .action {
    flex-direction: column;
    align-items: flex-start;
    justify-content: start;
    gap: 5px;
  }
  .content-block {
    display: flex;
    flex-direction: column;
    overflow: visible;

    .slider-container {
      flex-direction: column;
      transform: none !important;
      height: auto;
    }
    .block-a, .block-b, .block-c {
      width: 100%;
    }
  }
}

/* 尊重系统“减少动态效果”偏好：移除边缘按钮位移动效，仅保留清晰淡入淡出 */
@media (prefers-reduced-motion: reduce) {
  .wrapper .content-block {
    .view-switch-btn,
    .view-switch-btn--left,
    .view-switch-btn--right,
    .view-switch-btn.is-visible,
    .view-switch-btn.is-visible:active {
      transform: translate3d(0, -50%, 0);
      transition: opacity var(--app-duration-fast) linear;
    }
    .view-switch-icon,
    .view-switch-btn--left.is-visible:hover .view-switch-icon,
    .view-switch-btn--right.is-visible:hover .view-switch-icon {
      transform: none;
      transition: none;
    }
  }
}

.mobile-workflow-tabbar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding-top: 6px;
}

.mobile-workflow-tab-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 44px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--app-color-text-sub);
  cursor: pointer;
  transition: background-color var(--app-duration-fast) var(--app-ease-out), color var(--app-duration-fast) var(--app-ease-out);

  &.is-active {
    color: var(--app-color-primary);
    background-color: color-mix(in srgb, var(--app-color-primary) 12%, transparent);

    span {
      font-weight: 700;
    }
  }
}
</style>