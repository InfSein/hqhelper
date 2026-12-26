<script setup lang="ts">
import {
  TableViewOutlined,
} from '@vicons/material'
import CraftStatementsPro from '@/components/craft/CraftStatementsPro.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { useAppModals } from '@/composables/useAppModals'
import { useLazyMount } from '@/composables/useLazyMount'
import type { ItemInfo } from '@/types/item'
import { useAppCore } from '@/composables/useAppCore'

const ModalRecommProcesses = defineAsyncComponent(() => import('./ModalRecommProcesses.vue'))

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()
const { displayPreferencesModal } = useAppModals()
const { getProStatementData, calRecommProcessData } = useAppCore()

const showModal = defineModel<boolean>('show', { required: true })
const showRecommendedProcessesModal = ref(false)
const mountedRecommendedProcessesModal = useLazyMount(showRecommendedProcessesModal)
const proStatementInstace = ref<InstanceType<typeof CraftStatementsPro>>()

interface ModalProStatementsProps {
  craftTargets: ItemInfo[]
}
const props = defineProps<ModalProStatementsProps>()

let hasOnLoadRun = false
let pendingInventorySync = false

const syncInventoryIfEnabled = () => {
  if (store.funcConfig.inventory_statement_enable_sync || store.funcConfig.inventory_use_plugin_data) {
    if (proStatementInstace?.value?.setPreparedItemsByInventory) {
      proStatementInstace.value.setPreparedItemsByInventory()
    } else {
      console.error('proStatementInstace not found')
    }
  }
}

const onLoad = async () => {
  itemsPrepared.value.craftTarget = fixMap(itemsPrepared.value.craftTarget, proStatementData.value.targetItems)
  itemsPrepared.value.materialsLv1 = fixMap(itemsPrepared.value.materialsLv1, proStatementData.value.lv1Items)
  itemsPrepared.value.materialsLvBase = fixMap(itemsPrepared.value.materialsLvBase, proStatementData.value.baseItems)
  hasOnLoadRun = true
  // 懒挂载首次打开时，子组件 CraftStatementsPro 可能先于 MyModal 触发 @loaded；待初始化完 itemsPrepared 后补跑库存同步
  if (pendingInventorySync) {
    pendingInventorySync = false
    await nextTick()
    if (!showModal.value) return
    syncInventoryIfEnabled()
  }
}

watch(showModal, (visible) => {
  if (!visible) {
    hasOnLoadRun = false
    pendingInventorySync = false
  }
})

/** 记录已经准备了的物品 */
const itemsPrepared = ref({
  craftTarget: {} as Record<number, number>,
  materialsLv1: {} as Record<number, number>,
  materialsLvBase: {} as Record<number, number>
})
/** 根据旧的准备map和计算后更新的列表，修正准备map */
const fixMap = (oldprepared: Record<number, number>, newlist: Record<number, number>) => {
  const newMap : Record<number, number> = {}
  for (const itemID in newlist) {
    const id = Number(itemID)
    if (oldprepared[id]) {
      newMap[id] = Math.min(oldprepared[id], newlist[id])
    } else {
      newMap[id] = 0
    }
  }
  return newMap
}

const proStatementData = computed(() => {
  return getProStatementData(props.craftTargets, itemsPrepared.value)
})

let lastRecommProcessData = {
  craftTargets: [] as ItemInfo[],
  lv1Items: [] as ItemInfo[],
  lv2Items: [] as ItemInfo[],
  lv3Items: [] as ItemInfo[],
  lvBaseItems: [] as ItemInfo[],
}
const recommProcessData = computed(() => {
  // 关闭时保留上次结果，避免关闭过渡动画期间内容被瞬间清空
  if (!showRecommendedProcessesModal.value) {
    return lastRecommProcessData
  }
  const pro = proStatementData.value
  lastRecommProcessData = calRecommProcessData(
    pro.targetItemsForCal,
    pro.lv1ItemsForCal,
    pro.baseItemsForCal,
    pro.lv2ItemsForCal,
    pro.lv3ItemsForCal,
  )
  return lastRecommProcessData
})

const handleResetPreparedItems = () => {
  itemsPrepared.value.craftTarget = fixMap({}, proStatementData.value.targetItems)
  itemsPrepared.value.materialsLv1 = fixMap({}, proStatementData.value.lv1Items)
  itemsPrepared.value.materialsLvBase = fixMap({}, proStatementData.value.baseItems)
}
const handleShowRecommendedProcesses = () => {
  showRecommendedProcessesModal.value = true
}

import { onInventoryChange, offInventoryChange } from '@/composables/useInventoryPlugin'

const handleInventoryChange = (changedItemIds: number[]) => {
  if (!showModal.value) return
  if (store.userConfig.receive_third_party_data && store.funcConfig.inventory_use_plugin_data) {
    proStatementInstace.value?.applyInventoryChanges(changedItemIds)
  }
}

onMounted(() => {
  onInventoryChange(handleInventoryChange)
})

onBeforeUnmount(() => {
  offInventoryChange(handleInventoryChange)
})

const handleStatementLoaded = () => {
  if (!hasOnLoadRun) {
    pendingInventorySync = true
    return
  }
  syncInventoryIfEnabled()
}

const handleSettingButtonClick = () => {
  displayPreferencesModal({ settingGroup: 'craft_statement', appShowFp: true })
}
</script>

<template>
  <MyModal
    v-model:show="showModal"
    id="modal-pro-statements"
    max-width="1500px"
    :height="isMobile ? '650px' : '600px'"
    @on-load="onLoad"
    show-setting
    @on-setting-button-clicked="handleSettingButtonClick"
  >
    <template #header>
      <div class="card-title select-none">
        <n-icon><TableViewOutlined /></n-icon>
        <span class="title">
          {{ t('common.appfunc.craft_statement') }}
        </span>
        <span class="card-title__extra">
          <n-tag type="info" size="small" round>PRO</n-tag>
        </span>
        <div class="card-title__actions">
          <a href="javascript:void(0);" @click="handleResetPreparedItems">[{{ t('statement.text.reset_prepared') }}]</a>
          <a href="javascript:void(0);" @click="handleShowRecommendedProcesses">[{{ t('common.appfunc.recomm_process') }}]</a>
        </div>
      </div>
    </template>

    <CraftStatementsPro
      ref="proStatementInstace"
      v-model:items-prepared="itemsPrepared"
      inside-modal
      container-id="modal-pro-statements"
      :craft-targets="props.craftTargets"
      :statement-blocks="proStatementData.statementBlocks"
      @loaded="handleStatementLoaded"
    />

    <ModalRecommProcesses
      v-if="mountedRecommendedProcessesModal"
      v-model:show="showRecommendedProcessesModal"
      v-bind="recommProcessData"
    />
  </MyModal>
</template>

<style scoped>
/* Mobile */
@media screen and (max-width: 767px) {
  .card-title__actions {
    flex-basis: 100%;
  }
}
</style>