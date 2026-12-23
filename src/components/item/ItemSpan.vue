<script setup lang="ts">
import {
  InfoOutlined,
} from '@vicons/material'
import ItemPop from './ItemPop.vue'
import XivFARImage from '@/components/ui/XivFARImage.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { useItemContextMenuTrigger } from '@/composables/useGlobalItemContextMenu'
import { useItemLocale } from '@/composables/useItemLocale'
import type { ItemInfo } from '@/types/item'

const { t } = useLocale()
const { isMobile } = useResponsive()
const { getItemName } = useItemLocale()

const store = useStore()

interface ItemSpanProps {
  itemInfo: ItemInfo
  amount?: number
  showAmount?: boolean
  imgSize?: number
  spanMaxWidth?: string
  iconLazy?: boolean
  hideIcon?: boolean
  hideName?: boolean
  hidePopIcon?: boolean
  containerId?: string
  containerStyle?: string
}
const props = defineProps<ItemSpanProps>()

const itemName = computed(() => getItemName(props.itemInfo))
const itemAmount = computed(() => {
  const _amount = props.amount ?? 0
  return store.userConfig.item_amount_use_comma
    ? _amount.toLocaleString()
    : _amount
})

// #region 右键菜单相关（委托全局单例菜单，零额外组件开销）
const {
  handleCopy,
  handleContextMenu,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd,
} = useItemContextMenuTrigger(
  () => props.itemInfo,
  () => props.containerId
)
// #endregion

const popTrigger = computed(() => {
  if (!isMobile.value && store.userConfig.click_to_show_pop_in_span) {
    return 'click'
  } else {
    return undefined
  }
})
const containerStyle = computed(() => {
  if (!props.containerStyle && !props.spanMaxWidth) return undefined
  const styles: string[] = []
  if (props.containerStyle) styles.push(props.containerStyle)
  if (props.spanMaxWidth) styles.push(`max-width: ${props.spanMaxWidth}`)
  return styles.join('; ')
})

const handleItemIconClick = async () => {
  const action = store.userConfig.item_info_icon_click_event
  let copyContent = ''
  if (action === 'copy_name') {
    copyContent = itemName.value
  } else if (action === 'copy_isearch') {
    copyContent = `/isearch "${itemName.value}"`
  }

  if (copyContent) {
    await handleCopy(copyContent, t('common.message.copied_with_content', copyContent))
  }
}
</script>

<template>
  <div class="flex items-center gap-0.75 min-w-0 max-w-full" :style="containerStyle">
    <div v-if="!itemInfo?.valid" class="item-text-container">未知物品({{itemInfo?.id}})</div>
    <template v-else-if="isMobile && !hidePopIcon">
      <ItemPop
        :item-info="itemInfo"
        :container-id="containerId"
        :pop-trigger="popTrigger"
      >
        <div
          class="flex items-center gap-1 min-w-0 max-w-full cursor-pointer touch-callout-none mobile-item-span-trigger"
          @contextmenu="handleContextMenu"
          @touchstart.passive="handleTouchStart"
          @touchmove.passive="handleTouchMove"
          @touchend.passive="handleTouchEnd"
        >
          <XivFARImage
            v-if="!hideIcon"
            class="select-none shrink-0"
            :size="imgSize ?? 14"
            :src="itemInfo"
            :lazy="iconLazy"
          />
          <div class="item-text-container flex items-center min-w-0">
            <span v-if="!hideName" class="item-name min-w-0 truncate">
              {{ itemName }}
            </span>
            <span v-if="showAmount" class="item-amount shrink-0 whitespace-nowrap" :class="{ 'ml-1': !hideName }">
              x{{ itemAmount }}
            </span>
          </div>
          <n-icon class="shrink-0" size="14" color="var(--app-color-info)">
            <InfoOutlined />
          </n-icon>
        </div>
      </ItemPop>
    </template>
    <template v-else>
      <XivFARImage
        v-if="!hideIcon"
        class="select-none shrink-0"
        :size="imgSize ?? 14"
        :src="itemInfo"
        :lazy="iconLazy"
        :title="(hideName && hidePopIcon) ? itemName : ''"
      />
      <div class="item-text-container flex items-center min-w-0">
        <span v-if="!hideName" class="item-name min-w-0 truncate">
          {{ itemName }}
        </span>
        <span v-if="showAmount" class="item-amount shrink-0 whitespace-nowrap" :class="{ 'ml-1': !hideName }">
          x{{ itemAmount }}
        </span>
      </div>
      <ItemPop
        v-if="!hidePopIcon"
        :item-info="itemInfo"
        pop-use-custom-width
        :pop-custom-width="275"
        :pop-trigger="popTrigger"
        :container-id="containerId"
      >
        <n-icon class="cursor-pointer shrink-0" size="14" color="var(--app-color-info)"
          @contextmenu="handleContextMenu"
          @touchstart.passive="handleTouchStart"
          @touchmove.passive="handleTouchMove"
          @touchend.passive="handleTouchEnd"
          @click.stop="handleItemIconClick"
        >
          <InfoOutlined />
        </n-icon>
      </ItemPop>
    </template>
  </div>
</template>

<style scoped>
.item-text-container {
  overflow: hidden;
  white-space: nowrap;
}
.mobile-item-span-trigger {
  min-height: 28px;
}
</style>
