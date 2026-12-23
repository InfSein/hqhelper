<script setup lang="ts">
import ItemButton from './ItemButton.vue'
import Stepper from '@/components/ui/Stepper.vue'
import { useResponsive } from '@/composables/useResponsive'
import type { ItemInfo } from '@/types/item'

const { isMobile } = useResponsive()

const value = defineModel<number>('value', { required: true })
defineProps({
  itemInfo: {
    type: Object as PropType<ItemInfo>,
    required: true
  }
})
</script>

<template>
  <div
    class="grid gap-x-2 gap-y-1.5 items-center"
    :class="isMobile ? 'grid-cols-[minmax(0,1fr)_132px]' : 'grid-cols-[minmax(0,8fr)_minmax(0,6fr)]'"
  >
    <ItemButton
      class="w-full"
      :item-info="itemInfo"
      show-icon show-name
      :btn-height="isMobile ? 36 : 30"
      pop-use-custom-width
      :pop-custom-width="isMobile ? 300 : undefined"
    />
    <Stepper
      class="item-stepper"
      v-model:value="value"
      :input-style="isMobile ? 'width: 48px;' : ''"
    />
  </div>
</template>

<style scoped>
</style>