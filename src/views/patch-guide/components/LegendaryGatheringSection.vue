<script setup lang="ts">
import { computed } from 'vue'
import { AccessAlarmsOutlined } from '@vicons/material'
import GatherItemCard from '@/views/gatherclock/components/GatherItemCard.vue'
import { useLocale } from '@/composables/useLocale'
import { usePersistentWorkState } from '@/composables/usePersistentWorkState'
import type { ItemInfo } from '@/types/item'
import { getPatchLegendaryGatherings } from '../composables/usePatchGuide'
import {
  fixWorkState,
  _VAR_GATHERCLOCK_MAX_STARRED,
  _VAR_GATHERCLOCK_MAX_SUBSCRIBED,
} from '@/types/workstate/gatherclock'

interface LegendaryGatheringSectionProps {
  patchVer: string
}
const props = defineProps<LegendaryGatheringSectionProps>()

const { t } = useLocale()
const NAIVE_UI_MESSAGE = useMessage()

const gatherings = computed(() => {
  return getPatchLegendaryGatherings(props.patchVer)
})

const workState = usePersistentWorkState('gatherclock_cache_work_state', fixWorkState)

const handleSubscribeButtonClick = (itemInfo: ItemInfo) => {
  if (workState.value.subscribedItems.includes(itemInfo.id)) {
    workState.value.subscribedItems = workState.value.subscribedItems.filter(id => id !== itemInfo.id)
  } else {
    if (workState.value.subscribedItems.length >= _VAR_GATHERCLOCK_MAX_SUBSCRIBED) {
      NAIVE_UI_MESSAGE.warning(t('gather_clock.message.subscribe_limit_reached', { max: _VAR_GATHERCLOCK_MAX_SUBSCRIBED }))
      return
    }
    workState.value.subscribedItems.push(itemInfo.id)
  }
}

const handleStarButtonClick = (itemInfo: ItemInfo) => {
  if (workState.value.starItems.includes(itemInfo.id)) {
    workState.value.starItems = workState.value.starItems.filter(id => id !== itemInfo.id)
  } else {
    if (workState.value.starItems.length >= _VAR_GATHERCLOCK_MAX_STARRED) {
      NAIVE_UI_MESSAGE.warning(t('gather_clock.message.star_limit_reached', { max: _VAR_GATHERCLOCK_MAX_STARRED }))
      return
    }
    workState.value.starItems.push(itemInfo.id)
  }
}
</script>

<template>
  <FoldableCard card-key="patch-guide-gathering">
    <template #header>
      <div class="card-title">
        <n-icon :component="AccessAlarmsOutlined" />
        <span class="card-title__text">{{ t('patch_guide.section.legendary_gathering') }}</span>
      </div>
    </template>

    <n-empty v-if="!gatherings.length" :description="t('common.nothing')" class="my-4" />

    <n-el v-else>
      <n-grid
        cols="1 600:2 900:3 1200:4 1500:5 1900:6"
        item-responsive
        :x-gap="5"
        :y-gap="5"
      >
        <n-grid-item
          v-for="item in gatherings"
          :key="item.id"
        >
          <GatherItemCard
            :ban-item-pop="workState.banItemPop"
            :show-map="workState.showMap"
            :item="item"
            :is-subscribed="workState.subscribedItems.includes(item.id)"
            :is-starred="workState.starItems.includes(item.id)"
            @on-star-button-click="handleStarButtonClick"
            @on-subscribe-button-click="handleSubscribeButtonClick"
          />
        </n-grid-item>
      </n-grid>
    </n-el>
  </FoldableCard>
</template>

<style scoped>
:deep(.item-card) {
  --primary-color: var(--n-primary-color, var(--app-color-primary, #18a058));
}
</style>
