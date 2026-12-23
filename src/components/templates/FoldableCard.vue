<script setup lang="ts">
import { type Component } from 'vue'
import {
  KeyboardArrowDownRound,
  KeyboardArrowLeftRound,
  KeyboardArrowRightRound,
  KeyboardArrowUpRound,
} from '@vicons/material'
import { useStore } from '@/store/index'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()

interface FoldableCardProps {
  cardKey: string
  cardSize?: 'medium' | 'small' | 'large' | 'huge'
  disableGlass?: boolean
  showCardBorder?: boolean
  unexpandable?: boolean
  scrollable?: boolean
  unfoldable?: boolean
  foldDirection?: 'horizontal' | 'vertical'
  title?: string
  description?: string
  /** 控制 `extra-header` 区域的按钮。 */
  extraHeaderButtons?: {
    text: string
    icon: Component
    onClick: (...args: any[]) => void
  }[]
}
const props = defineProps<FoldableCardProps>()
const emit = defineEmits([
  'onCardFoldStatusChanged'
])

const ui_fold_cache = store.userConfig.cache_ui_fold ?? {}
const foldOnDefault : boolean = !props.unfoldable && !store.userConfig.disable_workstate_cache && (ui_fold_cache[props.cardKey] ?? false)

const folded = ref(foldOnDefault)
const folderIcon = shallowRef(KeyboardArrowUpRound)
const cardContentExtraStyle = ref('')

const cardSize = computed(() => {
  return props.cardSize ?? (isMobile.value ? 'small' : 'medium')
})
const foldDirection = computed(() => {
  return props.foldDirection ?? 'vertical'
})
const foldIcon = computed(() => {
  return foldDirection.value === 'vertical' ? KeyboardArrowUpRound : KeyboardArrowLeftRound
})
const expandIcon = computed(() => {
  return foldDirection.value === 'vertical' ? KeyboardArrowDownRound : KeyboardArrowRightRound
})
const folderText = computed(() => {
  return folded.value ? t('common.expand') : t('common.fold')
})

const cardClasses = computed(() => {
  return [
    (store.userConfig.custom_background && !props.disableGlass) ? 'glasscard' : ''
  ].join(' ')
})
const cardContentStyles = computed(() => {
  return [
    cardContentExtraStyle.value,
    props.unexpandable ? 'overflow: hidden' : '',
    props.scrollable ? 'overflow-y: auto' : ''
  ].join('; ')
})

const updateUi = () => {
  if (folded.value) {
    folderIcon.value = expandIcon.value
    cardContentExtraStyle.value = 'padding: 0'
  } else {
    folderIcon.value = foldIcon.value
    cardContentExtraStyle.value = ''
  }
}
updateUi()
emit('onCardFoldStatusChanged', folded.value)

watch(() => props.unfoldable, (val) => {
  if (val && folded.value) {
    folded.value = false
    updateUi()
    emit('onCardFoldStatusChanged', folded.value)
  }
})

const updateCache = () => {
  const _ui_fold_cache = store.userConfig.cache_ui_fold ?? {} // refresh to avoid mutation
  _ui_fold_cache[props.cardKey] = folded.value
  store.userConfig.cache_ui_fold = _ui_fold_cache
  store.updateUserConfig()
}

const handleFoldOrExpand = () => {
  folded.value = !folded.value
  updateUi()
  updateCache()
  emit('onCardFoldStatusChanged', folded.value)
}

const handleHeaderClick = (e: MouseEvent) => {
  if (!isMobile.value || props.unfoldable) return
  const target = e.target as HTMLElement | null
  if (target?.closest('button, a, input, select, textarea, .n-button, .n-select, .n-switch, [role="button"]')) {
    return
  }
  handleFoldOrExpand()
}

const setFolded = (targetFolded: boolean) => {
  if (props.unfoldable && targetFolded) return
  if (folded.value === targetFolded) return
  folded.value = targetFolded
  updateUi()
  updateCache()
  emit('onCardFoldStatusChanged', folded.value)
}

defineExpose({
  handleFoldOrExpand,
  setFolded,
})
</script>

<template>
  <n-card :id="'card-'+cardKey" :size="cardSize" :class="cardClasses" :content-style="cardContentStyles" embedded :bordered="showCardBorder">
    <template #header>
      <div class="foldable-card-header-trigger" @click="handleHeaderClick">
        <slot name="header">{{ title }}</slot>
        <span v-if="description" class="ml-2.5 text-app-sm">{{ description }}</span>
      </div>
    </template>
    <template #header-extra>
      <div class="app-extra-header">
        <n-button
          v-for="(btn, btnIndex) in extraHeaderButtons"
          :key="btnIndex"
          quaternary size="small"
          class="square-action"
          @click="btn.onClick"
        >
          <n-icon :component="btn.icon" />
          <div class="unshow-text">{{ btn.text }}</div>
        </n-button>
        <n-button
          v-if="!unfoldable"
          text
          class="fold-toggle-btn"
          style="font-size: calc(var(--n-title-font-size) - 2px);"
          @click="handleFoldOrExpand"
        >
          <span>{{ folderText }}</span>
          <n-icon size="16">
            <component :is="folderIcon" />
          </n-icon>
        </n-button>
      </div>
    </template>
    <div v-show="!folded" class="h-full">
      <slot />
    </div>
  </n-card>
</template>

<style scoped>
.foldable-card-header-trigger {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  min-width: 0;
}
.app-mobile .foldable-card-header-trigger {
  cursor: pointer;
}
.app-mobile .fold-toggle-btn {
  min-height: 36px;
  min-width: 44px;
  padding: 0 4px;
  justify-content: flex-end;
}
</style>