<script setup lang="ts">
import {
  TableViewFilled,
} from '@vicons/material'
import ChartXy from '../chart/ChartXy.vue'
import ItemSelector from '@/components/item/ItemSelector.vue'
import GroupBox from '@/components/templates/GroupBox.vue'
import ItemPriceLogCell from '@/components/item/ItemPriceLogCell.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useDialog } from '@/composables/useDialog'
import { useResponsive } from '@/composables/useResponsive'
import { getItemInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'
import { handleGetPriceError } from '@/tools/error'
import { getItemPriceHistory, getItemPriceInfo } from '@/tools/item/price'
import { ItemPriceApiVersion } from '@/types/item/price'
import { itemPriceTypes, type ItemPriceType } from '@/types/config/func'

const store = useStore()
const { t } = useLocale()
const { alertError } = useDialog()
const { isMobile } = useResponsive()

const showModal = defineModel<boolean>('show', { required: true })

const tableShowTypes = ['all', 'hq', 'nq'] as const
type logShowType = typeof tableShowTypes[number]

interface ModalItemPriceDetailProps {
  items: ItemInfo[]
}
const props = defineProps<ModalItemPriceDetailProps>()

const loading = ref(false)
const selectedItems = ref<ItemInfo[]>([])
const currItem = ref(0)
const pageConfig = reactive({
  chartShowType: 'all' as logShowType,
  marketShowType: 'all' as logShowType,
  purchaseShowType: 'all' as logShowType,
  chartWidth: 500,
  chartHeight: 200,
  desktopScrollHeight: 600,
  mobileScrollHeight: 600,
})

// #region 加载
const onLoad = async () => {
  updateUi()
  selectedItems.value = props.items
  currItem.value = selectedItems.value[0]?.id ?? 0
  await loadItemPrices()
}
const loadItemPrices = async (forceUpdate = false) => {
  loading.value = true
  try {
    const itemsToLoad = props.items.filter(item => {
      if (forceUpdate) return true
      const expiresAfter = Date.now() - store.funcConfig.universalis_expireTime
      const priceInfo = store.funcConfig.cache_item_prices[item.id]
      return !(priceInfo && priceInfo.listAll && priceInfo.updateTime > expiresAfter
        && priceInfo.v && priceInfo.v >= ItemPriceApiVersion)
    }).map(item => item.id)
    const requestServer = store.funcConfig.universalis_server
    const itemPrices = await getItemPriceInfo(
      [...new Set(itemsToLoad)],
      requestServer,
      true,
    )
    // 在途请求返回前若已切换物价服务器，中止写入避免跨服串价
    if (store.funcConfig.universalis_server !== requestServer) return
    const itemPriceHistory = await getItemPriceHistory(
      [...new Set(itemsToLoad)],
      requestServer,
    )
    if (store.funcConfig.universalis_server !== requestServer) return
    Object.keys(itemPrices).forEach(id => {
      const itemID = Number(id)
      store.funcConfig.cache_item_prices[itemID] = itemPrices[itemID]
    })
    Object.keys(itemPriceHistory).forEach(id => {
      const itemID = Number(id)
      store.funcConfig.cache_item_price_histories[itemID] = itemPriceHistory[itemID]
    })
    store.updateFuncConfig()
  } catch (error: any) {
    const errMsg = handleGetPriceError(error, t)
    await alertError(t('common.message.get_price_failed') + '\n' + errMsg)
  } finally {
    loading.value = false
  }
}
const updateUi = () => {
  pageConfig.chartWidth = isMobile.value ? window.innerWidth - 64 : 560
  pageConfig.desktopScrollHeight = window.innerHeight * 0.7 - 375
  pageConfig.mobileScrollHeight = window.innerHeight * 0.4 - 190
}
const scrollBarHeight = computed(() => {
  if (isMobile.value) {
    return `${pageConfig.mobileScrollHeight}px`
  } else {
    return `${pageConfig.desktopScrollHeight}px`
  }
})
// #endregion

// #region 物品选择
const itemsForSelect = computed(() => selectedItems.value.map(item => item.id))
const currItemInfo = computed(() => getItemInfo(currItem.value))
// #endregion

// #region 价格总表
const itemPriceInfo = computed(() => {
  const priceInfo = store.funcConfig.cache_item_prices[currItem.value]
  const prices = itemPriceTypes.map(priceType => {
    const priceNq = Math.floor(priceInfo?.[`${priceType}NQ`] ?? 0)
    const priceHq = Math.floor(priceInfo?.[`${priceType}HQ`] ?? 0)
    const tooltipForNoPrice = t('item.price.no_price') + '\n' + t('item.price.no_price_reason')
    const styleForNoPrice = 'cursor: help; text-decoration: underline dashed gray;'
    let priceStrNq = priceNq.toLocaleString(), priceStrHq = priceHq.toLocaleString()
    let tipNq = '', tipHq = '', styleNq = '', styleHq = ''
    if (!priceNq) {
      priceStrNq = '???'
      tipNq = tooltipForNoPrice; styleNq = styleForNoPrice
    }
    if (!priceHq) {
      priceStrHq = '???'
      tipHq = tooltipForNoPrice; styleHq = styleForNoPrice
    }
    return {
      name: getPriceTypeName(priceType),
      priceStrNq, priceStrHq,
      priceNq, tipNq, styleNq,
      priceHq, tipHq, styleHq
    }
    function getPriceTypeName(ptype: ItemPriceType) {
      switch (ptype) {
        case 'averagePrice': return t('preference.universalis_price_type.option.average')
        case 'currentAveragePrice': return t('preference.universalis_price_type.option.curr_average')
        case 'minPrice': return t('preference.universalis_price_type.option.min')
        case 'maxPrice': return t('preference.universalis_price_type.option.max')
        case 'purchasePrice': return t('preference.universalis_price_type.option.purchase_average.title')
        case 'marketLowestPrice': return t('preference.universalis_price_type.option.market_min.title')
        case 'marketPrice': return t('preference.universalis_price_type.option.market_average.title')
        default: return t('common.unknown')
      }
    }
  })
  return prices
})
const priceChartDataset = computed(() => {
  const logs = store.funcConfig.cache_item_price_histories?.[currItem.value]?.entries
  if (!logs) return []
  return logs.sort((a, b) => a.timestamp - b.timestamp).filter(ph => {
    if (pageConfig.chartShowType === 'hq') {
      return ph.hq
    } else if (pageConfig.chartShowType === 'nq') {
      return !ph.hq
    } else {
      return true
    }
  }).map(entry => ({
    timestamp: entry.timestamp,
    value: entry.pricePerUnit
  })) ?? []
})
// #endregion

// #region 价格历史
const getLogShowTypeName = (type: logShowType) => {
  if (type === 'all') {
    return t('common.all')
  } else if (type === 'hq') {
    return t('item.price.detail_table.show_hq')
  } else if (type === 'nq') {
    return t('item.price.detail_table.show_nq')
  }
  return '???'
}
const logEmptyInfo = computed(() => {
  if (!currItem.value) {
    return t('item.price.detail_table.empty.no_item_selected')
  } else if (!store.funcConfig.cache_item_prices[currItem.value]?.listAll) {
    return t('item.price.detail_table.empty.no_data')
  } else {
    return ''
  }
})
const marketBoardList = computed(() => {
  const itemPriceInfo = store.funcConfig.cache_item_prices[currItem.value]
  if (!itemPriceInfo?.marketListing) return []
  return itemPriceInfo.marketListing.filter(mi => {
    if (pageConfig.marketShowType === 'hq') {
      return mi.hq
    } else if (pageConfig.marketShowType === 'nq') {
      return !mi.hq
    } else {
      return true
    }
  })
})
const purchaseHistoryList = computed(() => {
  const itemPriceInfo = store.funcConfig.cache_item_prices[currItem.value]
  const history = store.funcConfig.cache_item_price_histories[currItem.value]?.entries || itemPriceInfo?.purchaseHistory
  if (!history) return []
  return history.filter(ph => {
    if (pageConfig.purchaseShowType === 'hq') {
      return ph.hq
    } else if (pageConfig.purchaseShowType === 'nq') {
      return !ph.hq
    } else {
      return true
    }
  })
})
// #endregion
</script>

<template>
  <MyModal
    v-model:show="showModal"
    max-width="880px"
    :icon="TableViewFilled"
    :title="t('item.price.detail_table.title')"
    @on-load="onLoad"
  >
    <n-spin :show="loading" :description="t('item.price.detail_table.loading')">
      <div class="wrapper">
        <GroupBox :title="' ' + t('item.price.detail_table.group_selectitem')">
          <div class="actions-wrapper">
            <ItemSelector
              v-model:model-value="currItem"
              dont-clean-after-select
              options-preset="custom"
              :options="itemsForSelect"
            />
          </div>
        </GroupBox>
        <GroupBox :title="' ' + t('item.price.detail_table.group_totaltable')">
          <div class="pricesummary-wrapper">
            <div class="summarytable-container">
              <n-table size="small" class="tiny-table">
                <thead>
                  <tr>
                    <th></th>
                    <th>NQ</th>
                    <th v-if="currItemInfo.hqable">HQ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(price, index) in itemPriceInfo"
                    :key="'price-' + index"
                  >
                    <td>{{ price.name }}</td>
                    <td>
                      <div :style="price.styleNq" :title="price.tipNq">{{ price.priceStrNq }}</div>
                    </td>
                    <td v-if="currItemInfo.hqable">
                      <div :style="price.styleHq" :title="price.tipHq">{{ price.priceStrHq }}</div>
                    </td>
                  </tr>
                </tbody>
              </n-table>
            </div>
            <div v-if="!isMobile" class="flex flex-col">
              <div class="flex items-center gap-0.5" style="align-self: end;">
                <div>{{ t('item.price.detail_table.table_show_type') }}</div>
                <n-button
                  v-for="showType in tableShowTypes"
                  :key="showType"
                  size="tiny"
                  :disabled="showType === 'hq' && !getItemInfo(currItem).hqable"
                  :type="pageConfig.chartShowType === showType ? 'primary' : 'default'"
                  @click="pageConfig.chartShowType = showType"
                >
                  {{ getLogShowTypeName(showType) }}
                </n-button>
              </div>
              <div class="flex justify-center flex-1">
                <ChartXy
                  :width="pageConfig.chartWidth"
                  :height="pageConfig.chartHeight"
                  :dataset="priceChartDataset"
                />
              </div>
            </div>
          </div>
        </GroupBox>
        <div class="pricelogs-wrapper">
          <GroupBox :title="' ' + t('item.price.detail_table.group_marketboard')">
            <n-empty v-if="logEmptyInfo" :description="logEmptyInfo" />
            <div v-else class="flex flex-col gap-0.5">
              <div class="flex items-center gap-0.5 ml-2">
                <div>{{ t('item.price.detail_table.table_show_type') }}</div>
                <n-button
                  v-for="showType in tableShowTypes"
                  :key="showType"
                  size="tiny"
                  :disabled="showType === 'hq' && !getItemInfo(currItem).hqable"
                  :type="pageConfig.marketShowType === showType ? 'primary' : 'default'"
                  @click="pageConfig.marketShowType = showType"
                >
                  {{ getLogShowTypeName(showType) }}
                </n-button>
              </div>
              <n-divider style="margin: 0;" />
              <n-scrollbar trigger="none" :style="{ height: scrollBarHeight }">
                <div class="flex flex-col gap-0.5">
                  <ItemPriceLogCell
                    v-for="(mi, miIndex) in marketBoardList"
                    :key="'mi_' + miIndex"
                    :hq="mi.hq"
                    :time="mi.lastReviewTime"
                    :price-per-unit="mi.pricePerUnit"
                    :quantity="mi.quantity"
                    :world-name="mi.worldName"
                  />
                </div>
              </n-scrollbar>
            </div>
          </GroupBox>
          <GroupBox :title="' ' + t('item.price.detail_table.group_purchasehistory')">
            <n-empty v-if="logEmptyInfo" :description="logEmptyInfo" />
            <div v-else class="flex flex-col gap-0.5">
              <div class="flex items-center gap-0.5 ml-2">
                <div>{{ t('item.price.detail_table.table_show_type') }}</div>
                <n-button
                  v-for="showType in tableShowTypes"
                  :key="showType"
                  size="tiny"
                  :disabled="showType === 'hq' && !getItemInfo(currItem).hqable"
                  :type="pageConfig.purchaseShowType === showType ? 'primary' : 'default'"
                  @click="pageConfig.purchaseShowType = showType"
                >
                  {{ getLogShowTypeName(showType) }}
                </n-button>
              </div>
              <n-divider style="margin: 0;" />
              <n-scrollbar trigger="none" :style="{ height: scrollBarHeight }">
                <div class="flex flex-col gap-0.5">
                  <ItemPriceLogCell
                    v-for="(ph, phIndex) in purchaseHistoryList"
                    :key="'ph_' + phIndex"
                    :hq="ph.hq"
                    :time="ph.timestamp"
                    :price-per-unit="ph.pricePerUnit"
                    :quantity="ph.quantity"
                    :world-name="ph.worldName"
                    :buyer-name="ph.buyerName"
                  />
                </div>
              </n-scrollbar>
            </div>
          </GroupBox>
        </div>
      </div>
    </n-spin>
  </MyModal>
</template>

<style scoped>
:deep(.n-spin-content) {
  transition: opacity 0.3s var(--n-bezier, ease-in-out), filter 0.3s var(--n-bezier, ease-in-out);
}
:deep(.n-spin-content.n-spin-content--spinning) {
  filter: blur(var(--glasscard-blur, 4px));
}

.wrapper {
  height: 70vh;
  display: flex;
  flex-direction: column;
  gap: 15px;

  .actions-wrapper {
    width: 100%;
    display: flex;
    gap: 4px;
  }
  .pricesummary-wrapper {
    width: 100%;
    display: grid;
    grid-template-columns: 200px 1fr;
    gap: 8px;

    .summarytable-container {
      width: 100%;
      padding-top: 4px;
    }
  }
  .pricelogs-wrapper {
    width: 100%;
    flex: 1;
    display: grid;
    gap: 15px 8px;
    grid-template-columns: repeat(2, minmax(200px, 1fr));

    .tcard-title {
      display: flex;
      align-items: center;
      gap: 3px;
    }
  }
}

/* Mobile */
@media screen and (max-width: 767px) {
  .wrapper {
    height: 80vh;

    .pricesummary-wrapper {
      grid-template-columns: 1fr;
    }
    .pricelogs-wrapper {
      grid-template-columns: 1fr;
    }
  }
}
</style>