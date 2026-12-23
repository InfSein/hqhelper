<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { ScrollbarInst } from 'naive-ui'
import { DeleteOutlineRound } from '@vicons/material'
import ItemCell from './ItemCell.vue'
import Stepper from '@/components/ui/Stepper.vue'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import { getItemInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'

const { t } = useLocale()
const { isMobile } = useResponsive()

const items = defineModel<Record<number, number>>('items', { required: true })
interface ItemSelectTableProps {
  showItemDetails: boolean
  filterStr?: string
  itemSpanMaxWidth?: string
  containerId?: string
  contentHeight?: string
}
const props = defineProps<ItemSelectTableProps>()

const tableContainer = ref<HTMLElement>()
const scrollbarRef = useTemplateRef<ScrollbarInst>('scrollbarRef')
const highlightedItemId = ref<number | null>(null)
let highlightTimer: number | null = null

interface ItemSelectRow {
  show: boolean
  info: ItemInfo
  amount: number
}

const rows = computed(() => {
  const rowsAll : ItemSelectRow[] = []
  for (const itemId in items.value) {
    const id = Number(itemId)
    const itemInfo = getItemInfo(id)

    let show = true
    if (props.filterStr) {
      show = filterItem(props.filterStr, itemInfo)
    }

    const amount = items.value[id]
    itemInfo.amount = amount
    const item : ItemSelectRow = {
      show: show,
      info: itemInfo,
      amount: amount
    }
    rowsAll.push(item)
  }
  return rowsAll

  function filterItem(filterStr: string, itemInfo: ItemInfo) {
    const filter = filterStr.toLowerCase()
    let itemMatched = false
    const availableKeywords = [
      itemInfo.name_zh, itemInfo.name_en, itemInfo.name_ja
    ]
    availableKeywords.forEach(keyword => {
      if (keyword?.toLowerCase().includes(filter.toLowerCase())) {
        itemMatched = true
      }
    })
    if (itemMatched) return true

    if (itemInfo.id.toString() === filter) return true
    if (itemInfo.itemLevel.toString() === filter) return true
    if (itemInfo.patch === filter) return true

    return false
  }
})

const handleDealNumInputEdge = (row: ItemSelectRow) => {
  const itemId = row.info.id
  if ((items.value[itemId] ?? 0) <= 0) {
    delete items.value[itemId]
  }
}

const handleRemoveItem = (itemId: number) => {
  delete items.value[itemId]
}

const scrollToItem = (itemId: number) => {
  const el = document.getElementById(`item-row-${itemId}`)
  if (!el) return
  if (isMobile.value) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  } else if (scrollbarRef.value) {
    scrollbarRef.value.scrollTo({
      top: el.offsetTop,
      behavior: 'smooth'
    })
  }
  highlightedItemId.value = itemId
  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedItemId.value = null
    highlightTimer = null
  }, 1500)
}

defineExpose({
  scrollToItem
})
</script>

<template>
  <div class="table-container" ref="tableContainer">
    <!-- 移动端：卡片式行布局 + 触控步进器，告别调数量必须弹键盘 -->
    <div
      v-if="isMobile"
      class="flex flex-col gap-2"
      :style="contentHeight && contentHeight !== 'auto' ? { maxHeight: contentHeight, overflowY: 'auto' } : undefined"
    >
      <div
        v-for="item in rows"
        :key="'m-item-' + item.info.id"
        v-show="item.show"
        :id="'item-row-' + item.info.id"
        class="mobile-select-card"
        :class="{ 'highlighted-card': highlightedItemId === item.info.id }"
      >
        <div class="flex items-start justify-between gap-2 min-w-0">
          <div class="flex-1 min-w-0">
            <ItemCell
              :item-info="item.info"
              :amount="item.amount"
              :show-item-details="showItemDetails"
              :container-id="containerId"
            />
          </div>
          <n-button
            quaternary
            circle
            size="small"
            type="error"
            class="shrink-0"
            style="width: 34px; height: 34px;"
            :aria-label="t('common.delete')"
            @click="handleRemoveItem(item.info.id)"
          >
            <template #icon>
              <n-icon :size="18"><DeleteOutlineRound /></n-icon>
            </template>
          </n-button>
        </div>
        <div class="flex items-center justify-end mt-2">
          <Stepper
            v-model:value="items[item.info.id]"
            :min="0"
            :max="99999"
            container-style="width: auto; justify-content: flex-end;"
            input-style="width: 72px;"
            @update:value="handleDealNumInputEdge(item)"
          />
        </div>
      </div>
    </div>

    <!-- 桌面端：保持原有表格布局 -->
    <template v-else>
      <n-table class="item-select-table" size="small" :single-line="false">
        <thead>
          <tr>
            <th>{{ t('common.item') }}</th>
            <th>{{ t('common.amount') }}</th>
          </tr>
        </thead>
      </n-table>
      <n-scrollbar ref="scrollbarRef" trigger="none" :style="{ height: contentHeight ?? '450px', 'margin-top': '-2px' }">
        <n-table class="item-select-table" size="small" :single-line="false">
          <tbody>
            <tr 
              v-for="item in rows" 
              :key="'item-' + item.info.id" 
              v-show="item.show"
              :id="'item-row-' + item.info.id"
              :class="{ 'highlighted-row': highlightedItemId === item.info.id }"
            >
              <td>
                <ItemCell
                  :item-info="item.info"
                  :amount="item.amount"
                  :show-item-details="showItemDetails"
                  :item-span-max-width="itemSpanMaxWidth"
                  :container-id="containerId"
                />
              </td>
              <td>
                <n-input-number
                  v-model:value="items[item.info.id]"
                  :min="0"
                  :max="99999"
                  :precision="0"
                  :size="showItemDetails ? 'small' : 'tiny'"
                  button-placement="both"
                  :show-button="true"
                  placeholder="0"
                  @update:value="handleDealNumInputEdge(item)"
                />
              </td>
            </tr>
          </tbody>
        </n-table>
      </n-scrollbar>
    </template>
  </div>
</template>

<style scoped>
:deep(.n-scrollbar-container) {
  padding: inherit !important;
}
.mobile-select-card {
  padding: 8px 10px;
  border-radius: var(--n-border-radius, 6px);
  border: 1px solid var(--app-color-border);
  background-color: var(--app-color-background);
  transition: background-color 0.3s ease;
}
.highlighted-card {
  background-color: color-mix(in srgb, var(--app-color-info) 16%, var(--app-color-background));
}
.item-select-table {
  width: 100%;

  th {
    font-weight: bold;
  }
  th:first-child, td:first-child {
    width: 70%;
  }
  th:nth-child(2), td:nth-child(2) {
    width: 30%;
    text-align: center;
    .n-input-number {
      display: flex;
    }
  }
}
.highlighted-row td {
  transition: background-color 0.5s ease;
  color: white;
  background-color: #3364C7;
}
</style>