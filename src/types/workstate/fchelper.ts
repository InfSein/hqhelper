import { XivUnpackedFashionClothes } from '@/assets/data'
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import { isGameDataLoaded, isValidItemId } from '@/tools/game'

export interface WorkState {
  patch: string
  hidePrecraftMaterials: boolean
  itemSelected: Record<number, number>
}
export const defaultWorkState: WorkState = {
  patch: '',
  hidePrecraftMaterials: false,
  itemSelected: {},
}

let cachedFcHelperMeta: {
  validPatches: string[]
  validItemIds: Set<number>
} | null = null

const getFcHelperMeta = () => {
  if (!isGameDataLoaded()) {
    const validPatches: string[] = []
    const validItemIds = new Set<number>()
    for (const [patch, itemList] of Object.entries(XivUnpackedFashionClothes)) {
      if (itemList.length > 0) {
        validPatches.push(patch)
        itemList.forEach(id => validItemIds.add(id))
      }
    }
    return { validPatches, validItemIds }
  }
  if (!cachedFcHelperMeta) {
    const validPatches: string[] = []
    const validItemIds = new Set<number>()
    for (const [patch, itemList] of Object.entries(XivUnpackedFashionClothes)) {
      const validItems = itemList.filter(id => isValidItemId(id))
      if (validItems.length > 0) {
        validPatches.push(patch)
        validItems.forEach(id => validItemIds.add(id))
      }
    }
    cachedFcHelperMeta = { validPatches, validItemIds }
  }
  return cachedFcHelperMeta
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState
  _state.hidePrecraftMaterials = Boolean(_state.hidePrecraftMaterials)

  const { validPatches, validItemIds } = getFcHelperMeta()

  // 校验版本选项卡，若旧版本键已移除则自动回退到最新可用版本
  if (validPatches.length > 0 && !validPatches.includes(_state.patch)) {
    _state.patch = validPatches[validPatches.length - 1]
  }

  // 清理已从时装列表或物品数据库移除的历史选择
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

  return _state
}