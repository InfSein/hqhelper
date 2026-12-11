// WorkState of MmHelper (Meal and Medicine).
import { HqData } from '@/assets/data'
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import {
  getFtData,
  isGameDataLoaded,
  isValidItemId,
} from '@/tools/game'

export interface WorkState {
  patch: string
  hidePrecraftMaterials: boolean
  itemSelected: Record<number, number>
}
const defaultWorkState: WorkState = {
  patch: '',
  hidePrecraftMaterials: false,
  itemSelected: {},
}

let cachedMmHelperMeta: {
  validPatches: string[]
  validItemIds: Set<number>
} | null = null

const getMmHelperMeta = () => {
  if (!isGameDataLoaded()) return null
  if (!cachedMmHelperMeta) {
    const validItemIds = new Set<number>([
      ...(HqData.meals ?? []),
      ...(HqData.medicines ?? []),
    ].filter(id => isValidItemId(id)))
    const ftData = getFtData()
    const validPatches = Object.entries(ftData)
      .filter(([, group]) => group.count > 0)
      .map(([patch]) => patch)
    cachedMmHelperMeta = { validPatches, validItemIds }
  }
  return cachedMmHelperMeta
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState
  _state.hidePrecraftMaterials = Boolean(_state.hidePrecraftMaterials)

  const meta = getMmHelperMeta()
  const validItemIds = meta?.validItemIds ?? new Set<number>([
    ...(HqData.meals ?? []),
    ...(HqData.medicines ?? []),
  ])

  const cleanedSelected: Record<number, number> = {}
  if (_state.itemSelected && typeof _state.itemSelected === 'object') {
    for (const [idStr, rawVal] of Object.entries(_state.itemSelected)) {
      const id = Number(idStr)
      if (!validItemIds.has(id)) continue
      const count = Number(rawVal)
      if (Number.isFinite(count) && count >= 0) {
        cleanedSelected[id] = Math.floor(count)
      }
    }
  }
  _state.itemSelected = cleanedSelected

  // 校验食药版本选项卡，若历史版本已移除则自动回退到最新可用版本
  if (meta && meta.validPatches.length > 0 && !meta.validPatches.includes(_state.patch)) {
    _state.patch = meta.validPatches[meta.validPatches.length - 1]
  }

  return _state
}
