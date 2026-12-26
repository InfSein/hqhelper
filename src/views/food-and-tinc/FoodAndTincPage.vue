<script setup lang="ts" name="FT Helper">
import {
  FastfoodOutlined,
} from '@vicons/material'
import RouterCard from '@/components/ui/RouterCard.vue'
import StatisticsPanelShared from '@/components/StatisticsPanelShared.vue'
import ItemSelectionPanel from '@/views/food-and-tinc/components/ItemSelectionPanel.vue'
import { useLocale } from '@/composables/useLocale'
import { useAppMode } from '@/composables/useAppMode'
import { useAppModals } from '@/composables/useAppModals'
import { usePersistentWorkState } from '@/composables/usePersistentWorkState'
import { HqData } from '@/assets/data'
import { useAppCore } from '@/composables/useAppCore'
import { isValidItemId } from '@/tools/game'
import { fixWorkState } from '@/types/workstate/mmhelper'

const { t } = useLocale()
const { appMode } = useAppMode()
const { calItems } = useAppCore()
const { joinItemsToWorkflow } = useAppModals()
const NAIVE_UI_MESSAGE = useMessage()

const workState = usePersistentWorkState('mmhelper_cache_work_state', fixWorkState)

const fixItemSelections = () => {
  HqData.meals.forEach(item => {
    if (!isValidItemId(item)) return
    if (workState.value.itemSelected[item] === undefined) {
      workState.value.itemSelected[item] = 0
    }
  })
  HqData.medicines.forEach(item => {
    if (!isValidItemId(item)) return
    if (workState.value.itemSelected[item] === undefined) {
      workState.value.itemSelected[item] = 0
    }
  })
}
fixItemSelections()

const statistics = computed(() => {
  const value = calItems(workState.value.itemSelected)
  return value
})

const workflowItems = computed(() => {
  const items: Record<number, number> = {}
  statistics.value.craftTargets.forEach(item => {
    items[item.id] = item.amount
  })
  return items
})
const handleJoinWorkflow = () => {
  if (!Object.values(workflowItems.value).length) {
    NAIVE_UI_MESSAGE.error(t('workflow.join_in_workflow.message.no_food_tinc')); return
  }
  joinItemsToWorkflow(workflowItems.value)
}
</script>

<template>
  <div id="main-container">
    <RouterCard
      id="router-card"
      v-show="appMode !== 'overlay'"
      :page-name="t('common.appfunc.cal_food_and_tinc')"
      :page-icon="FastfoodOutlined"
    />
    <div id="left-layout">
      <ItemSelectionPanel
        v-model:patch="workState.patch"
        v-model:item-selected="workState.itemSelected"
        @join-workflow="handleJoinWorkflow"
      />
    </div>
    <div id="right-layout">
      <StatisticsPanelShared
        v-model:hide-precraft-materials="workState.hidePrecraftMaterials"
        :statistics="statistics"
        :item-selected="workState.itemSelected"
      />
    </div>
    
    <n-back-top />
  </div>
</template>

<style scoped>
/* All */
#main-container {
  max-width: 100%;
  gap: 0.6rem;
}

/* Desktop */
@media screen and (min-width: 768px) {
  #main-container {
    display: grid;
    grid-template-columns: 1fr 1fr;
    max-height: 100%;
    overflow: auto;

    #router-card {
      grid-row: 1;
      grid-column: 1 / 3;
    }
    #left-layout {
      grid-row: 2;
      grid-column: 1;
    }
    #right-layout {
      grid-row: 2 / 4;
      grid-column: 2;
    }
  }
}

/* Mobile */
@media screen and (max-width: 767px) {
  #main-container {
    display: flex;
    flex-direction: column;

    #left-layout {
      width: 100%;
      display: flex;
      flex-direction: column;

      .job-panel {
        width: 100%;
      }
      .gear-panel {
        width: 100%;
      }
    }
    #right-layout {
      width: 100%;

      .statistics-panel {
        width: 100%;
      }
    }
  }
}
</style>