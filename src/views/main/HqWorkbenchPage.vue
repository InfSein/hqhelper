<script lang="ts" setup>
import StatisticsPanel from './components/StatisticsPanel.vue'
import JobPanel from '@/views/main/components/JobPanel.vue'
import PatchPanel from '@/views/main/components/PatchPanel.vue'
import GearSelectionPanel from '@/views/main/components/GearSelectionPanel.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { useAppModals } from '@/composables/useAppModals'
import { usePersistentWorkState } from '@/composables/usePersistentWorkState'
import { XivJobRoleMap, type XivPatchVer } from '@/assets/data'
import { useAppCore } from '@/composables/useAppCore'
import { getPatchAethersands, getPatchData } from '@/tools/game'
import { fixGearSelections } from '@/types/game/gear'
import type { AttireAffix, AccessoryAffix, GearSelections } from '@/types/game/gear'
import { fixWorkState } from '@/types/workstate/hqworkbench'

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()
const NAIVE_UI_MESSAGE = useMessage()
const { calGearSelections } = useAppCore()
const { joinItemsToWorkflow } = useAppModals()

const workState = usePersistentWorkState('hqwb_cache_work_state', fixWorkState)

const gearSelectionPanel = ref<InstanceType<typeof GearSelectionPanel>>()
const statsAnchorRef = ref<HTMLElement>()

const handleJobButtonDupliClick = () => {
  if (!store.userConfig.disable_jobbtn_doubleclick) {
    gearSelectionPanel.value?.addCurrMainOffHand()
  }
}

const workflowItems = computed(() => {
  const items: Record<number, number> = {}
  if (!statistics.value) return items
  statistics.value.craftTargets.forEach(item => {
    items[item.id] = item.amount
  })
  return items
})
const totalSelectedGearCount = computed(() => {
  return Object.values(workflowItems.value).reduce((sum, count) => sum + (count || 0), 0)
})
const handleScrollToStats = () => {
  statsAnchorRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const handleJoinWorkflow = () => {
  if (!Object.values(workflowItems.value).length) {
    NAIVE_UI_MESSAGE.error(t('workflow.join_in_workflow.message.no_armor')); return
  }
  joinItemsToWorkflow(workflowItems.value)
}

const handleImportState = (patch: XivPatchVer, gearSelections?: GearSelections) => {
  workState.value.patch = patch
  workState.value.gears = fixGearSelections(gearSelections)
  NAIVE_UI_MESSAGE.success(t('common.message.import_succeed'))
}
provide('handleImportState', handleImportState)

const affixes = computed((): { attire: AttireAffix | "", accessory: AccessoryAffix | "" } => {
  if (!workState.value.job) {
    return { attire: '', accessory: '' }
  }
  const role = XivJobRoleMap[workState.value.job]
  return {
    attire: role?.attire,
    accessory: role?.accessory
  }
})
const patchData = computed(() => {
  return getPatchData(workState.value.patch) ?? undefined
})
const statistics = computed(() => {
  return calGearSelections(workState.value.gears, workState.value.patch)
})
const aethersands = computed(() => {
  return getPatchAethersands(patchData.value)
})
const alkahests = computed(() => {
  return patchData.value?.alkahests
})
</script>

<template>
  <div id="main-container" :class="{ 'has-mobile-bottom-bar': isMobile && totalSelectedGearCount > 0 }">
    <n-grid cols="4" item-responsive :x-gap="10" :y-gap="10">
      <n-grid-item span="4">
        <PatchPanel
          v-model:patch-selected="workState.patch"
          v-model:gears-selected="workState.gears"
          class="h-full"
        />
      </n-grid-item>
      <n-grid-item span="4 600:2 1340:1">
        <JobPanel
          v-model:job-selected="workState.job"
          v-model:gears-selected="workState.gears"
          class="h-full"
          :patch-selected="workState.patch"
          :patch-data="patchData"
          @on-job-button-dupli-click="handleJobButtonDupliClick"
        />
      </n-grid-item>
      <n-grid-item span="4 600:2 1340:1">
        <GearSelectionPanel
          v-model:gear-selections="workState.gears"
          ref="gearSelectionPanel"
          class="h-full"
          :patch-selected="workState.patch"
          :job-id="workState.job"
          :patch-data="patchData"
          :attire-affix="affixes.attire"
          :accessory-affix="affixes.accessory"
          @join-workflow="handleJoinWorkflow"
        />
      </n-grid-item>
      <n-grid-item span="4 1340:2">
        <div ref="statsAnchorRef" class="h-full">
          <StatisticsPanel
            class="h-full"
            :patch-selected="workState.patch"
            :statistics="statistics"
            :aethersand-gatherings="aethersands"
            :alkahests="alkahests"
            :gear-selections="workState.gears"
          />
        </div>
      </n-grid-item>
    </n-grid>

    <!-- 移动端吸底已选摘要条：消除选装备与看统计之间近 2000px 往返长滚动 -->
    <div v-if="isMobile && totalSelectedGearCount > 0" class="mobile-sticky-bar flex items-center justify-between gap-2">
      <div class="text-app-sm font-bold text-text truncate">
        {{ t('mobile.selected_count', { count: totalSelectedGearCount }) }}
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <n-button size="small" secondary style="min-height: 36px;" @click="handleJoinWorkflow">
          {{ t('workflow.text.join_in_workflow') }}
        </n-button>
        <n-button size="small" type="primary" style="min-height: 36px;" @click="handleScrollToStats">
          {{ t('mobile.view_stats') }}
        </n-button>
      </div>
    </div>

    <n-back-top />
  </div>
</template>

<style scoped>
</style>