import { XivJobs, XivUnpackedCollectableSubmissions } from '@/assets/data'
import { ExpansionSpecialItems } from '@/constants/game'
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import { isValidItemId } from '@/tools/game'

export type CsHelperMode = "target" | "free"
export type CsHelperTarget = {
  lesser: CsHelperTargetValue,
  greater: CsHelperTargetValue,
}
export type CsHelperTargetValue = {
  scrip: number,
  item: number | null,
}

export interface WorkState {
  mode: CsHelperMode
  hidePrecraftMaterials: boolean
  target: CsHelperTarget
  free: {
    job: number
    itemSelected: Record<number, number>
  }
}
export const defaultWorkState: WorkState = {
  mode: 'target',
  hidePrecraftMaterials: false,
  target: {
    lesser: {
      scrip: 0, item: null,
    },
    greater: {
      scrip: 0, item: null,
    },
  },
  free: {
    job: 8,
    itemSelected: {},
  },
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState
  _state.hidePrecraftMaterials = Boolean(_state.hidePrecraftMaterials)

  if (_state.mode !== 'target' && _state.mode !== 'free') {
    _state.mode = 'target'
  }

  // 校验目标模式中的工票数量与所选收藏品（防止旧版本收藏品被移除或变更票据等级导致崩溃）
  const fixTargetValue = (targetVal: CsHelperTargetValue, expectedScrip: number) => {
    const scripNum = Number(targetVal?.scrip)
    targetVal.scrip = Number.isFinite(scripNum) && scripNum >= 0 ? Math.floor(scripNum) : 0

    const itemId = targetVal?.item
    if (itemId !== null && itemId !== undefined) {
      const submission = XivUnpackedCollectableSubmissions[itemId]
      const valid = Boolean(
        submission
        && isValidItemId(itemId)
        && submission.rewardScrip === expectedScrip
      )
      if (!valid) {
        targetVal.item = null
      }
    } else {
      targetVal.item = null
    }
  }
  fixTargetValue(_state.target.greater, ExpansionSpecialItems.crafterScripGreater)
  fixTargetValue(_state.target.lesser, ExpansionSpecialItems.crafterScripLesser)

  // 校验自由模式中的生产职业与已选收藏品
  if (!Number.isInteger(_state.free.job) || _state.free.job < 8 || _state.free.job > 15 || !XivJobs[_state.free.job]) {
    _state.free.job = 8
  }

  const cleanedSelected: Record<number, number> = {}
  if (_state.free.itemSelected && typeof _state.free.itemSelected === 'object') {
    for (const [idStr, rawVal] of Object.entries(_state.free.itemSelected)) {
      const id = Number(idStr)
      if (!XivUnpackedCollectableSubmissions[id] || !isValidItemId(id)) continue
      const count = Number(rawVal)
      if (Number.isFinite(count) && count >= 0) {
        cleanedSelected[id] = Math.floor(count)
      }
    }
  }
  _state.free.itemSelected = cleanedSelected

  return _state
}