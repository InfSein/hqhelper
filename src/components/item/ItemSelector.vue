<script lang="ts">
import { XivUnpackedItems } from '@/assets/data'
import { isCoreGameDataLoaded } from '@/assets/data/loader'
import { getMaterialItems } from '@/tools/item'

export interface ItemSelectorProps {
  /** 仅在 custom 模式有效 */
  options?: number[]
  optionsPreset?: "craftable" | "custom" | "materials"
  containerId?: string
  dontCleanAfterSelect?: boolean
}

interface ItemSearchMeta {
  searchText: string
  idStr: string
  ilvStr: string
  patch: string
}

let cachedCraftableOptions: { value: number }[] | null = null
let cachedMaterialOptions: { value: number }[] | null = null
const itemSearchMetaMap = new Map<number, ItemSearchMeta>()

/** 获取或构建单个物品的轻量搜索元数据（仅读原始静态表，不触发 getItemInfo） */
const getItemSearchMeta = (id: number): ItemSearchMeta | undefined => {
  const cached = itemSearchMetaMap.get(id)
  if (cached) return cached
  const raw = XivUnpackedItems[id]
  if (!raw) return undefined
  const meta: ItemSearchMeta = {
    searchText: `${raw.name[2] ?? ''}\0${raw.name[1] ?? ''}\0${raw.name[0] ?? ''}`.toLowerCase(),
    idStr: String(id),
    ilvStr: String(raw.ilv),
    patch: raw.p || '???',
  }
  if (isCoreGameDataLoaded()) {
    itemSearchMetaMap.set(id, meta)
  }
  return meta
}

const getCraftableOptions = (): { value: number }[] => {
  if (cachedCraftableOptions) return cachedCraftableOptions
  const list: { value: number }[] = []
  for (const idStr in XivUnpackedItems) {
    const item = XivUnpackedItems[Number(idStr)]
    if (item?.rids?.length > 0) {
      list.push({ value: item.id })
    }
  }
  if (isCoreGameDataLoaded()) {
    cachedCraftableOptions = list
  }
  return list
}

const getMaterialOptions = (): { value: number }[] => {
  if (cachedMaterialOptions) return cachedMaterialOptions
  const list = getMaterialItems().map(id => ({ value: id }))
  if (isCoreGameDataLoaded()) {
    cachedMaterialOptions = list
  }
  return list
}
</script>

<script setup lang="ts">
import {
  type SelectOption, type SelectRenderLabel,
} from 'naive-ui'
import ItemSpan from '@/components/item/ItemSpan.vue'
import { useLocale } from '@/composables/useLocale'
import { getItemBaseInfo } from '@/tools/item'

const { t } = useLocale()

const props = defineProps<ItemSelectorProps>()
const emits = defineEmits(['onItemSelected'])

const itemInputValue = defineModel<number | null>({
  default: null,
})

const optionsPreset = computed(() => props.optionsPreset ?? 'craftable')
const itemOptions = computed(() => {
  if (optionsPreset.value === 'craftable') {
    return getCraftableOptions()
  } else if (optionsPreset.value === 'custom' && props.options) {
    return props.options.map(item => ({ value: item }))
  } else {
    return getMaterialOptions()
  }
})
const renderItemLabel : SelectRenderLabel = (option) => {
  if (!option.value || typeof option.value !== 'number') {
    return h('div', null, [option.label as string])
  }
  return h(ItemSpan, {
    itemInfo: getItemBaseInfo(option.value),
    containerId: props.containerId,
    iconLazy: false,
  })
}

let lastPatternRaw = ''
let lastPatternLower = ''
const filterItem = (pattern: string, option: SelectOption) => {
  if (!pattern) {
    return true
  }
  if (!option.value || typeof option.value !== 'number') {
    return false
  }
  if (pattern !== lastPatternRaw) {
    lastPatternRaw = pattern
    lastPatternLower = pattern.toLowerCase()
  }
  const meta = getItemSearchMeta(option.value)
  if (!meta) return false

  if (meta.searchText.includes(lastPatternLower)) return true
  if (meta.idStr === pattern) return true
  if (meta.ilvStr === pattern) return true
  if (meta.patch === pattern) return true

  return false
}

const handleItemInputValueUpdate = (value: number) => {
  if (!value) return
  emits('onItemSelected', value)
  if (!props.dontCleanAfterSelect) itemInputValue.value = null
}
</script>

<template>
  <n-select
    v-model:value="itemInputValue"
    filterable
    :filter="filterItem"
    :options="itemOptions"
    :render-label="renderItemLabel"
    :placeholder="t('common.item_search_input_placeholder')"
    :title="t('common.item_search_input_placeholder')"
    @update:value="handleItemInputValueUpdate"
  />
</template>

<style scoped>
</style>
