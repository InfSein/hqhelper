<script lang="ts" setup>
import {
  CodeSharp,
} from '@vicons/material'
import ItemSpan from '@/components/item/ItemSpan.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import useConfig from '@/composables/useConfig'
import { useAppModals } from '@/composables/useAppModals'
import { useResponsive } from '@/composables/useResponsive'
import { XivUnpackedTradeMap } from '@/assets/data'
import { MACRO_MAX_LINES } from '@/constants/game'
import { getItemInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'
import type { MacroGenerateMode } from '@/types/config/func'

const store = useStore()
const {
  itemLanguage,
} = useConfig()
const { t } = useLocale()
const { isMobile } = useResponsive()
const { copyAsMacro } = useAppModals()
const NAIVE_UI_MESSAGE = useMessage()

interface TomeScriptButtonProps {
  /**
   * 点数素材列表
   * * key: 点数的id
   * * value: [item, item, ...]
   */
  items: Record<number, ItemInfo[]>
  btnStyle?: string
}
const props = defineProps<TomeScriptButtonProps>()

const showBiColorItems = ref(store.userConfig.tomescript_show_bicolor_items)
const handleShowBiColorItemsChange = (val: boolean) => {
  store.userConfig.tomescript_show_bicolor_items = val ?? false
  store.updateUserConfig()
}

const getItemPrice = (itemInfo: ItemInfo) => {
  const itemID = itemInfo.id
  const tradeCost = XivUnpackedTradeMap[itemID]
  return tradeCost?.costCount ?? 0
}
const tomeScripts = computed(() => {
  const summary = {} as Record<number, number>
  for (const item in props.items) {
    let count = 0
    props.items[item].forEach(itemInfo => {
      count += itemInfo.amount * getItemPrice(itemInfo)
    })
    summary[item] = count
  }
  return summary
})

const getItemName = (itemInfo: ItemInfo) => {
  switch (itemLanguage.value) {
    case 'zh':
      return itemInfo.name_zh || '未翻译的物品'
    default:
      return itemInfo[`name_${itemLanguage.value}`]
  }
}
const getItemAmount = (amount: number) => {
  return store.userConfig.item_amount_use_comma
    ? amount.toLocaleString()
    : amount
}

const macroMap = computed(() : Record<MacroGenerateMode, string> => {
  const result: Record<MacroGenerateMode, string> = {
    singleLine: '',
    multiLine: '',
  }

  const groups = Object.entries(props.items).map(([_tomeScriptID, items]) => ({
    tomeScriptID: Number(_tomeScriptID),
    items: items.filter(item => item.amount),
  }))

  // 动态计算每行最多放几个素材，确保多行宏总行数不超过游戏单宏上限
  const maxGroupItemCount = groups.reduce((max, group) => Math.max(max, group.items.length), 0)
  let itemsPerLine = 1
  if (groups.length < MACRO_MAX_LINES) {
    while (itemsPerLine < maxGroupItemCount) {
      const totalLines = groups.reduce(
        (sum, group) => sum + 1 + Math.ceil(group.items.length / itemsPerLine),
        0,
      )
      if (totalLines <= MACRO_MAX_LINES) break
      itemsPerLine++
    }
  } else {
    itemsPerLine = Math.max(1, maxGroupItemCount)
  }

  groups.forEach(({ tomeScriptID, items }) => {
    let tomeScriptName = getItemName(getItemInfo(tomeScriptID))

    // Group Title
    result.multiLine += `【${tomeScriptName}】x${tomeScripts.value[tomeScriptID]}\r\n`
    if (itemLanguage.value === 'en') {
      tomeScriptName = `"${tomeScriptName}"`
    }
    result.singleLine += `[${tomeScriptName}x${tomeScripts.value[tomeScriptID]}] `

    const slItems : string[] = []
    const mlLines : string[] = []
    let currentLine : string[] = []

    items.forEach(item => {
      let itemName = getItemName(item)
      currentLine.push(`${itemName} x${item.amount}`)
      if (currentLine.length >= itemsPerLine) {
        mlLines.push('・' + currentLine.join(', '))
        currentLine = []
      }
      if (itemLanguage.value === 'en') {
        itemName = `"${itemName}"`
      }
      slItems.push(`${itemName}x${item.amount}`)
    })
    if (currentLine.length) {
      mlLines.push('・' + currentLine.join(', '))
    }

    result.singleLine += slItems.join(', ') + '; '
    result.multiLine += mlLines.join('\r\n') + '\r\n'
  })

  result.multiLine = result.multiLine.trim()
  return result
})

const copyBtnLoading = ref(false)
const handleCopyAsMacro = async () => {
  copyBtnLoading.value = true
  const response = await copyAsMacro(macroMap.value)
  if (response) {
    NAIVE_UI_MESSAGE[response.result](response.msg)
  }
  copyBtnLoading.value = false
}
</script>

<template>
  <n-popover
    :trigger="isMobile ? 'click' : 'hover'"
    :placement="isMobile ? 'bottom' : 'right-start'"
    :style="{ maxWidth: isMobile ? 'unset' : '320px' }"
  >
    <template #trigger>
      <n-button class="w-full h-full p-1.25" :style="btnStyle" :title="t('common.tomescript')">
        <div class="flex w-full flex-col text-right">
          <p class="truncate">{{ t('common.tomescript') }}</p>
          <div class="tome-scripts">
              <div class="tome-script" v-for="(totalAmount, scriptID) in tomeScripts" :key="'tome-script-' + scriptID">
                <span class="amount">{{ getItemAmount(totalAmount) }}</span>
                <ItemSpan hide-name hide-pop-icon :item-info="getItemInfo(scriptID)" />
              </div>
              <div class="tome-script" v-if="!Object.keys(tomeScripts).length">
                <span class="amount">x0</span>
              </div>
            </div>
          </div>
      </n-button>
    </template>

    <div class="pop-wrapper">
      <div class="flex items-center text-app-xl leading-[1.2]">
        <p class="font-bold">{{ t('statistics.tomescript.title') }}</p>
      </div>
      <n-divider class="my-1!" />
      <div class="mb-1.25">
        <div class="w-fit leading-[1.2] flex items-center gap-1.25 p-0.75 border border-[#18A058] rounded-sm">
          <n-switch v-model:value="showBiColorItems" @update:value="handleShowBiColorItemsChange" :round="false" size="small" />
          <div>{{ t('statistics.tomescript.show_bicolor_items') }}</div>
        </div>
      </div>
      <div class="leading-[1.2] flex flex-col gap-1.25">
        <div class="item" v-for="(itemInfos, scriptID) in items" :key="'popup-tome-' + scriptID">
          <div class="flex gap-0.75">
            <ItemSpan :item-info="getItemInfo(scriptID)" :amount="tomeScripts[scriptID]" show-amount />
          </div>
          <n-divider class="m-0! mx-0.5!" />
          <div class="ml-[1em]">
            <div class="flex gap-0.75" v-for="(itemInfo, index) in itemInfos" :key="'popup-tome-' + scriptID + '-' + index">
              <ItemSpan :item-info="getItemInfo(itemInfo.id)" :amount="itemInfo.amount" show-amount />
            </div>
          </div>
        </div>
        <div v-if="!Object.keys(items).length">
          <n-empty :description="t('common.no_required_items')" />
        </div>
      </div>
      <n-divider class="my-1!" />
      <div class="actions">
        <n-button size="tiny" :loading="copyBtnLoading" :disabled="copyBtnLoading" @click="handleCopyAsMacro">
          <template #icon>
            <n-icon><CodeSharp /></n-icon>
          </template>
          {{ t('common.appfunc.copy_macro') }}
        </n-button>
      </div>
    </div>
  </n-popover>
</template>

<style scoped>
:deep(.n-button__content){
  width: 100%;
  height: 100%;
}
.tome-scripts {
  display: flex;
  align-items: center;
  gap: 2px;
  justify-content: flex-end;
  max-width: 100%;
  margin-left: auto;
  overflow: hidden;

  .tome-script {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    margin-left: auto;
  }
}
</style>