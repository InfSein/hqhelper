<script setup lang="ts">
import ItemSpan from './ItemSpan.vue'
import XivFARImage from '@/components/ui/XivFARImage.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { XivJobs, type XivJob } from '@/assets/data'
import { getItemInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'

const store = useStore()
const { t } = useLocale()

interface ItemCellProps {
  itemInfo: ItemInfo
  amount: number
  showItemDetails: boolean
  hidePopIcon?: boolean
  itemSpanMaxWidth?: string
  containerId?: string
}
const props = defineProps<ItemCellProps>()

const getJobName = (jobInfo: XivJob) => {
  switch (store.userConfig.language_ui) {
    case 'ja':
      return (jobInfo?.job_name_ja || t('common.unknown')).substring(0, 2)
    case 'en':
      return jobInfo?.short_name || t('common.unknown')
    default:
      return (jobInfo?.job_name_zh || t('common.unknown')).substring(0, 2)
  }
}

// 与第一行 ItemSpan 保持一致的最大宽度约束，确保表格等自适应宽度场景下第二行也能正常触发省略
const detailMaxWidthStyle = computed(() => {
  return props.itemSpanMaxWidth ? { maxWidth: props.itemSpanMaxWidth } : undefined
})

const craftSubText = computed(() => {
  const craftInfo = props.itemInfo.craftInfo
  if (!craftInfo?.jobId) return ''
  return getJobName(XivJobs[craftInfo.jobId]) + ' ' + t('common.val_level', craftInfo.craftLevel) + '★'.repeat(craftInfo.starCount || 0)
})

const gatherSubText = computed(() => {
  const gatherInfo = props.itemInfo.gatherInfo
  if (!gatherInfo?.jobId) return ''
  return getJobName(XivJobs[gatherInfo.jobId]) + ' ' + t('common.val_level', gatherInfo.level) + '★'.repeat(gatherInfo.star || 0)
})

const tradeCost = computed(() => {
  if (!props.itemInfo.tradeInfo) return undefined
  const cost = props.itemInfo.tradeInfo
  const receive = props.itemInfo.tradeInfo.receiveCount || 1
  const totalCost = props.amount * cost.costCount / receive
  return {
    costItem: cost.costId,
    costCount: (totalCost < 0) ? 0 : totalCost,
  }
})
</script>

<template>
  <div v-if="showItemDetails" class="flex gap-1.25 leading-[1.2] min-w-0 max-w-full">
    <div class="flex items-center shrink-0">
      <XivFARImage
        :size="26"
        :src="itemInfo"
      />
    </div>
    <div class="min-w-0 flex-1" :style="detailMaxWidthStyle">
      <div>
        <ItemSpan hide-icon :hide-pop-icon="hidePopIcon" :item-info="itemInfo" :span-max-width="itemSpanMaxWidth" :container-id="containerId" />
      </div>
      <div class="text-app-xs flex gap-x-0.75 min-w-0 max-w-full">
        <div v-if="itemInfo.craftInfo?.jobId" class="flex items-center gap-0.5 min-w-0 max-w-full crafter">
          <XivFARImage
            :src="XivJobs[itemInfo.craftInfo.jobId].job_icon_url"
            :size="12"
          />
          <span class="truncate min-w-0" :title="craftSubText">
            {{ craftSubText }}
          </span>
        </div>
        <div v-else-if="itemInfo.gatherInfo?.jobId" class="flex items-center gap-0.5 min-w-0 max-w-full gatherer">
          <XivFARImage
            :src="XivJobs[itemInfo.gatherInfo.jobId].job_icon_url"
            :size="12"
          />
          <span class="truncate min-w-0" :title="gatherSubText">
            {{ gatherSubText }}
          </span>
        </div>
        <div v-else-if="itemInfo.canReduceFrom?.length" class="flex items-center gap-0.5 min-w-0 max-w-full reduce">
          <XivFARImage
            src="./ui/reduce.png"
            :size="12"
          />
          <span class="truncate min-w-0" :title="t('common.reduce')">{{ t('common.reduce') }}</span>
        </div>
        <div v-else-if="tradeCost" class="min-w-0 max-w-full">
          <ItemSpan
            :item-info="getItemInfo(tradeCost.costItem)"
            :img-size="12"
            :amount="tradeCost.costCount"
            :span-max-width="itemSpanMaxWidth"
            hide-pop-icon hide-name show-amount
            container-style="gap: 0;"
          />
        </div>
        <div v-else-if="itemInfo.isFishingItem" class="flex items-center gap-0.5 min-w-0 max-w-full fishing">
          <XivFARImage
            :src="XivJobs[18].job_icon_url"
            :size="12"
          />
          <span class="truncate min-w-0" :title="getJobName(XivJobs[18])">{{ getJobName(XivJobs[18]) }}</span>
        </div>
        <div v-else-if="itemInfo.isCrystal" class="flex items-center gap-0.5 min-w-0 max-w-full crystal">
          <XivFARImage
            src="https://icon.nbbjack.com/060000/060151.png"
            :size="12"
          />
          <span class="truncate min-w-0" :title="t('game.crystal')">{{ t('game.crystal') }}</span>
        </div>
        <div v-else class="truncate min-w-0" :title="t('common.other')">{{ t('common.other') }}</div>
      </div>
    </div>
  </div>
  <ItemSpan
    v-else
    :item-info="itemInfo"
    :container-id="containerId"
    :hide-pop-icon="hidePopIcon"
  />
</template>

<style scoped>
</style>