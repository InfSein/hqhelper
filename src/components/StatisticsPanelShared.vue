<script setup lang="ts">
import CraftStatistics from '@/components/craft/CraftStatistics.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { useCostAndBenefit } from '@/composables/useCostAndBenefit'
import { useLazyMount } from '@/composables/useLazyMount'
import type { StatementData } from '@/types/core'

const ModalProStatements = defineAsyncComponent(() => import('@/components/modals/ModalProStatements.vue'))
const ModalCostAndBenefit = defineAsyncComponent(() => import('@/components/modals/ModalCostAndBenefit.vue'))
const ModalCraftStatements = defineAsyncComponent(() => import('@/components/modals/ModalCraftStatements.vue'))

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()

interface StatisticsPanelProps {
  itemSelected?: Record<number, number>
  statistics: StatementData
}
const props = defineProps<StatisticsPanelProps>()

const hidePrecraftMaterials = defineModel<boolean | undefined>('hidePrecraftMaterials', { required: true })

const showStatementModal = ref(false)
const showProStatementModal = ref(false)
const mountedStatementModal = useLazyMount(showStatementModal)
const mountedProStatementModal = useLazyMount(showProStatementModal)
const showStatement = () => {
  if (store.funcConfig.use_traditional_statement) {
    showStatementModal.value = true
  } else {
    showProStatementModal.value = true
  }
}
const statementData = computed(() => props.statistics)

const {
  showModal: showCostAndBenefitModal,
  updatingPrice,
  openModal: handleAnalysisItemPrices,
} = useCostAndBenefit(statementData)
const mountedCostAndBenefitModal = useLazyMount(showCostAndBenefitModal)
</script>

<template>
  <div>
    <FoldableCard card-key="ft-statistics">
      <template #header>
        <i class="xiv square-2"></i>
        <span class="card-title__text">{{ t('statistics.view_statistics') }}</span>
        <template v-if="!isMobile">
          <a class="card-title__extra" href="javascript:void(0);" @click="showStatement">{{ t('common.mquoted_view_statement') }}</a>
          <a class="card-title__extra" href="javascript:void(0);" :disabled="updatingPrice" :style="updatingPrice ? 'cursor: not-allowed; color: gray;' : 'cursor: pointer;'" @click="handleAnalysisItemPrices">[{{ updatingPrice ? t('common.loading') : t('statistics.group.cost_and_benefit.title') }}]</a>
        </template>
      </template>

      <div v-if="isMobile" class="flex flex-wrap items-center gap-2 mb-2.5">
        <n-button size="small" secondary style="min-height: 34px;" @click="showStatement">
          {{ t('common.view_statement') }}
        </n-button>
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
      </div>

      <div class="mb-3.75">
        <div class="w-fit leading-[1.2] flex items-center gap-1.25 p-1 border border-primary rounded">
          <n-switch v-model:value="hidePrecraftMaterials" :round="false" size="small" />
          <div>{{ t('statistics.preference.show_direct_materials_only') }}</div>
        </div>
      </div>
      <CraftStatistics
        :statistics="statistics"
        :hide-precraft-materials="hidePrecraftMaterials"
      />
      
      <ModalCraftStatements
        v-if="mountedStatementModal"
        v-model:show="showStatementModal"
        v-bind="statementData"
      />
      <ModalProStatements
        v-if="mountedProStatementModal"
        v-model:show="showProStatementModal"
        v-bind="statementData"
      />
      <ModalCostAndBenefit
        v-if="mountedCostAndBenefitModal"
        v-model:show="showCostAndBenefitModal"
        :cost-items="statementData.materialsLvBase"
        :benefit-items="statementData.craftTargets"
      />
    </FoldableCard>
  </div>
</template>

<style scoped>
</style>