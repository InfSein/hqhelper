import type { ComputedRef } from 'vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useDialog } from '@/composables/useDialog'
import { handleGetPriceError } from '@/tools/error'
import type { StatementData } from '@/types/core'
import useItemPrice from './useItemPrice'
import { getItemPriceInfo } from '@/tools/item/price'

/**
 * 成本/收益分析
 */
export function useCostAndBenefit(statementData: ComputedRef<StatementData>) {
  const store = useStore()
  const { t } = useLocale()
  const { alertError } = useDialog()
  const NAIVE_UI_MESSAGE = useMessage()
  const { calCostAndBenefit } = useItemPrice()

  const showModal = ref(false)
  const updatingPrice = ref(false)

  const costItems = computed(() => {
    if (store.funcConfig.statement_ignore_crystals) {
      return statementData.value.materialsLvBase.filter(item => !item.isCrystal)
    }
    return statementData.value.materialsLvBase
  })

  const costAndBenefit = computed(() => {
    return calCostAndBenefit(
      costItems.value,
      statementData.value.craftTargets
    )
  })

  const updateItemPrices = async () => {
    if (costAndBenefit.value.updateRequired) {
      updatingPrice.value = true
      try {
        const items: number[] = []
        statementData.value.craftTargets.forEach(item => {
          items.push(item.id)
        })
        costItems.value.forEach(item => {
          items.push(item.id)
        })
        const requestServer = store.funcConfig.universalis_server
        const itemPrices = await getItemPriceInfo([...new Set(items)], requestServer)
        // 在途请求返回前若已切换物价服务器，丢弃过期结果避免跨服串价
        if (store.funcConfig.universalis_server !== requestServer) return
        Object.keys(itemPrices).forEach(id => {
          const itemID = Number(id)
          store.funcConfig.cache_item_prices[itemID] = itemPrices[itemID]
        })
        store.updateFuncConfig()
      } catch (error: any) {
        const errMsg = handleGetPriceError(error, t)
        await alertError(t('common.message.get_price_failed') + '\n' + errMsg)
      } finally {
        updatingPrice.value = false
      }
    }
  }

  const openModal = async () => {
    if (updatingPrice.value) {
      NAIVE_UI_MESSAGE.info(t('common.loading'))
      return
    }
    await updateItemPrices()
    showModal.value = true
  }

  return {
    showModal,
    updatingPrice,
    costAndBenefit,
    updateItemPrices,
    openModal,
  }
}
