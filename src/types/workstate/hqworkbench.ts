// WorkState of HqWorkBench.
import { XivJobs, type XivPatchVer } from '@/assets/data'
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import { isValidPatchVer } from '@/tools/game'
import { fixGearSelections, type GearSelections } from '../game/gear'

export interface WorkState {
  patch?: XivPatchVer
  job?: number
  gears: GearSelections
}
const defaultWorkState: WorkState = {
  patch: undefined,
  job: undefined,
  gears: fixGearSelections(),
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState

  // 若旧缓存中的版本号已不在当前支持的版本列表中，重置版本并清空旧版本的装备选择
  if (_state.patch !== undefined && !isValidPatchVer(_state.patch)) {
    console.warn(`[HqWorkbench] 旧版本 "${_state.patch}" 已失效，已自动重置版本与装备选择`)
    _state.patch = undefined
    _state.gears = fixGearSelections()
  } else {
    _state.gears = fixGearSelections(_state.gears)
  }

  // 校验已选职业是否存在
  if (_state.job !== undefined && !XivJobs[_state.job]) {
    _state.job = undefined
  }

  return _state
}
