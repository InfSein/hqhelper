import { computed, watch, type ComputedRef } from 'vue'
import { item_map2list } from '@/tools/item'
import { useAppCore } from '@/composables/useAppCore'
import type { Workflow } from '@/types/workstate/workflow'

export function useWorkflowStatistics(currentWorkflow: ComputedRef<Workflow>) {
  const {
    calItems,
    getProStatementData,
    calRecommProcessData,
    calRecommProcessGroups,
  } = useAppCore()

  const craftTargetsArray = computed(() => {
    return item_map2list(currentWorkflow.value.targetItems)
  })

  const statementData = computed(() => {
    return calItems(currentWorkflow.value.targetItems)
  })

  const proStatementData = computed(() => {
    return getProStatementData(craftTargetsArray.value, currentWorkflow.value.preparedItems)
  })

  const recommProcessData = computed(() => {
    const pro = proStatementData.value
    return calRecommProcessData(
      pro.targetItemsForCal,
      pro.lv1ItemsForCal,
      pro.baseItemsForCal,
      pro.lv2ItemsForCal,
      pro.lv3ItemsForCal,
    )
  })

  const recommProcessGroups = computed(() => {
    const {
      craftTargets,
      lv1Items,
      lv2Items,
      lv3Items,
      lvBaseItems,
    } = recommProcessData.value
    return calRecommProcessGroups(
      craftTargets,
      lv1Items,
      lv2Items,
      lv3Items,
      lvBaseItems,
    )
  })

  const syncPreparedBucket = (
    items: { id: number; amount: number }[],
    bucket: Record<number, number>,
  ) => {
    for (const item of items) {
      const val = bucket[item.id]
      if (val === undefined || val === null || !Number.isFinite(val) || val < 0) {
        bucket[item.id] = 0
      } else if (val > item.amount) {
        bucket[item.id] = item.amount
      }
    }
  }

  const normalizePreparedBucket = (bucket: Record<number, number>) => {
    for (const idStr in bucket) {
      const id = Number(idStr)
      const val = bucket[id]
      if (val === null || val === undefined || !Number.isFinite(val) || val < 0) {
        bucket[id] = 0
      }
    }
  }

  const fixPreparedItems = () => {
    const { craftTargets, materialsLv1, materialsLvBase } = statementData.value
    const prepared = currentWorkflow.value.preparedItems
    syncPreparedBucket(craftTargets, prepared.craftTarget)
    syncPreparedBucket(materialsLv1, prepared.materialsLv1)
    syncPreparedBucket(materialsLvBase, prepared.materialsLvBase)
  }

  const fixRecommMaps = () => {
    const groups = recommProcessGroups.value
    const recommData = currentWorkflow.value.recommData
    for (let i = 0; i < groups.length; i++) {
      if (!recommData.expandedBlocks[i]) {
        recommData.expandedBlocks[i] = ['1']
      }
      if (!recommData.completedItems[i]) {
        recommData.completedItems[i] = {}
      }
      const completed = recommData.completedItems[i]
      for (const item of groups[i].items) {
        if (completed[item.id] === undefined) {
          completed[item.id] = false
        }
      }
    }
  }

  // 仅在制作目标集合变化时校验 preparedItems，避免与 proStatementData 互相触发二次重算
  watch(statementData, () => {
    fixPreparedItems()
  })

  // 清空输入框时 Naive UI 会写入 null，此处仅原地归零，保持 Record<number, number> 数据约定
  watch(
    () => currentWorkflow.value.preparedItems,
    (prepared) => {
      if (!prepared) return
      normalizePreparedBucket(prepared.craftTarget)
      normalizePreparedBucket(prepared.materialsLv1)
      normalizePreparedBucket(prepared.materialsLvBase)
    },
    { deep: true },
  )

  watch(recommProcessGroups, () => {
    fixRecommMaps()
  })

  fixPreparedItems()
  fixRecommMaps()

  return {
    craftTargetsArray,
    statementData,
    proStatementData,
    recommProcessData,
    recommProcessGroups,
  }
}
