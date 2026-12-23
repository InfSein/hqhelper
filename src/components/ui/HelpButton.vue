<script setup lang="ts">
import {
  type PopoverTrigger,
} from 'naive-ui'
import {
  ErrorOutlineRound,
  HelpOutlineRound,
  InfoOutlined,
} from '@vicons/material'
import { useResponsive } from '@/composables/useResponsive'

const { isMobile } = useResponsive()

interface HelpButtonProps {
  icon?: "info" | "question" | "warning"
  color?: string,
  size?: number,
  placement?: import("vueuc/lib/binder/src/interface").Placement,
  popTrigger?: PopoverTrigger,
  popType?: "popover" | "tooltip",
  popStyle?: string,
  descriptions?: string[]
}
const props = defineProps<HelpButtonProps>()

const icon = computed(() => {
  switch (props.icon) {
    case 'warning':
      return ErrorOutlineRound;
    case 'question':
      return HelpOutlineRound;
    case 'info':
    default:
      return InfoOutlined;
  }
})
const placement = computed(() => props.placement)
const popTrigger = computed(() => props.popTrigger ?? (isMobile.value ? 'click' : 'hover'))
const popType = computed(() => props.popType ?? 'tooltip')
const popStyle = computed(() => props.popStyle ?? (isMobile.value ? 'max-width: 250px;' : ''))
</script>

<template>
  <n-tooltip v-if="popType === 'tooltip'" :trigger="popTrigger" :placement="placement" :style="popStyle">
    <template #trigger>
      <span class="help-btn-trigger">
        <n-icon :component="icon" :size="size ?? 18" :color="color" style="display: flex;" />
      </span>
    </template>
    <slot>
      <div class="descriptions">
        <div v-for="(desc, dIndex) in descriptions" :key="'desc-' + dIndex">{{ desc }}</div>
      </div>
    </slot>
  </n-tooltip>
  <n-popover v-else-if="popType === 'popover'" :trigger="popTrigger" :placement="placement" :style="popStyle">
    <template #trigger>
      <span class="help-btn-trigger">
        <n-icon :component="icon" :size="size ?? 18" :color="color" style="display: flex;" />
      </span>
    </template>
    <slot>
      <div class="descriptions">
        <div v-for="(desc, dIndex) in descriptions" :key="'desc-' + dIndex">{{ desc }}</div>
      </div>
    </slot>
  </n-popover>
</template>

<style scoped>
.help-btn-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.app-mobile .help-btn-trigger {
  min-width: 32px;
  min-height: 32px;
  margin: -6px -4px;
}
</style>