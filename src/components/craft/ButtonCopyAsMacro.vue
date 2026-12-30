<script setup lang="ts">
import {
  CodeSharp,
} from '@vicons/material'
import useConfig from '@/composables/useConfig'
import { useLocale } from '@/composables/useLocale'
import { useAppModals } from '@/composables/useAppModals'
import { MACRO_MAX_LINES } from '@/constants/game'
import type { ItemInfo } from '@/types/item'
import type { MacroGenerateMode } from '@/types/config/func'

const NAIVE_UI_MESSAGE = useMessage()
const { t } = useLocale()
const { itemLanguage } = useConfig()
const { copyAsMacro } = useAppModals()

interface ButtonCopyAsMacroProps {
  items: ItemInfo[],
  containerId?: string,
  container?: HTMLElement
}
const props = defineProps<ButtonCopyAsMacroProps>()

const copyBtnLoading = ref(false)

const getItemName = (itemInfo: ItemInfo) => {
  switch (itemLanguage.value) {
    case 'zh':
      return itemInfo.name_zh || '未翻译的物品'
    default:
      return itemInfo[`name_${itemLanguage.value}`]
  }
}

const macroMap = computed(() : Record<MacroGenerateMode, string> => {
  const result: Record<MacroGenerateMode, string> = {
    singleLine: '',
    multiLine: ''
  }
  const totalItems = props.items.filter(item => item.amount).length
  const itemsPerLine = Math.ceil(totalItems / MACRO_MAX_LINES)

  let currentLine: string[] = []
  let itemCount = 0

  props.items.forEach(item => {
    if (item.amount) {
      let itemName = getItemName(item)
      if (itemLanguage.value === 'en') {
        itemName = `"${itemName}"`
      }
      result.singleLine += `${itemName}x${item.amount}; `

      currentLine.push(`${itemName} x${item.amount}`)
      itemCount++

      if (itemCount >= itemsPerLine) {
        result.multiLine += '・' + currentLine.join(', ') + '\r\n'
        currentLine = []
        itemCount = 0
      }
    }
  })
  if (currentLine.length) {
    result.multiLine += '・' + currentLine.join(', ') + '\r\n'
  }

  result.multiLine = result.multiLine.trim()
  return result
})
const handleCopyAsMacro = async () => {
  copyBtnLoading.value = true
  let container = props.container
  if (props.containerId) {
    container = document.getElementById(props.containerId) ?? undefined
  }
  const response = await copyAsMacro(macroMap.value, container)
  if (response) {
    NAIVE_UI_MESSAGE[response.result](response.msg)
  }
  copyBtnLoading.value = false
}
</script>

<template>
  <n-button size="tiny" :loading="copyBtnLoading" :disabled="copyBtnLoading" @click="handleCopyAsMacro">
    <template #icon>
      <n-icon><CodeSharp /></n-icon>
    </template>
    {{ t('common.appfunc.copy_macro') }}
  </n-button>
</template>

<style scoped>
</style>