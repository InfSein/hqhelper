// WorkState of GatherClock.
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import {
  getLimitedGatherings,
  isGameDataLoaded,
} from '@/tools/game'

export interface AlarmMacroOptions {
  clearOldAlarms: boolean;
  containsJobName: boolean;
  containsMapName: boolean;
  containsAetheryteName: boolean;
  noRepeat: boolean;
}
export const defaultAlarmMacroOptions: AlarmMacroOptions = {
  clearOldAlarms: false,
  containsJobName: false,
  containsMapName: false,
  containsAetheryteName: false,
  noRepeat: false,
}
export const fixAlarmMacroOptions = (oriOptions?: AlarmMacroOptions) => {
  return assignDefaults(deepCopy(defaultAlarmMacroOptions), deepCopy(oriOptions ?? {})) as AlarmMacroOptions
}

export interface WorkState {
  patch: string
  /** 是否将整个窗口置顶 (限v5及以上的客户端使用) */
  pinWindow: boolean
  /** 通知方式 */
  notifyMode: "none" | "system_noti" | "audio" | "bark"
  /** Bark 推送地址 */
  barkUrl: string
  /** 提示音类型 */
  soundSelect?: "default" | "custom"
  /** 已上传的自定义提示音文件名 */
  customAudioName?: string
  /** 排序依据 */
  orderBy: "itemId" | "gatherStartTimeAsc" | "remainingTimeAsc"
  /** 是否将目前可以采集的道具置顶 */
  pinGatherableItems: boolean
  /** 禁用物品按钮悬浮窗 */
  banItemPop: boolean
  /** 是否直接在采集卡片内展示地图 */
  showMap: boolean
  /** 导出闹钟宏选项 */
  alarmMacroOptions: AlarmMacroOptions
  /** 收藏的物品列表 */
  starItems: number[]
  /** 订阅的物品列表 */
  subscribedItems: number[]
}
const defaultWorkState: WorkState = {
  patch: '',
  pinWindow: false,
  notifyMode: 'none',
  barkUrl: '',
  soundSelect: 'default',
  customAudioName: '',
  orderBy: 'remainingTimeAsc',
  pinGatherableItems: false,
  banItemPop: false,
  showMap: true,
  alarmMacroOptions: fixAlarmMacroOptions(),
  starItems: [],
  subscribedItems: [],
}

export const _VAR_GATHERCLOCK_MAX_STARRED = 30
export const _VAR_GATHERCLOCK_MAX_SUBSCRIBED = 30
export const _VAR_GATHERCLOCK_MAX_ALARM_MACRO = 30

let cachedGatherClockMeta: {
  groupKeys: string[]
  validItemIds: Set<number>
} | null = null

const getGatherClockMeta = () => {
  if (!isGameDataLoaded()) return null
  if (!cachedGatherClockMeta) {
    const limitedGatherings = getLimitedGatherings()
    const groupKeys = Object.keys(limitedGatherings)
    const validItemIds = new Set<number>()
    for (const key of groupKeys) {
      limitedGatherings[key].forEach(item => validItemIds.add(item.id))
    }
    cachedGatherClockMeta = { groupKeys, validItemIds }
  }
  return cachedGatherClockMeta
}

const cleanItemIdList = (list: unknown, maxLen: number, validItemIds?: Set<number>): number[] => {
  if (!Array.isArray(list)) return []
  const seen = new Set<number>()
  const result: number[] = []
  for (const raw of list) {
    const id = Number(raw)
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue
    if (validItemIds && !validItemIds.has(id)) continue
    seen.add(id)
    result.push(id)
    if (result.length >= maxLen) break
  }
  return result
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState
  _state.alarmMacroOptions = fixAlarmMacroOptions(_state.alarmMacroOptions)
  if (!['none', 'system_noti', 'audio', 'bark'].includes(_state.notifyMode)) {
    _state.notifyMode = 'none'
  }
  if (!['itemId', 'gatherStartTimeAsc', 'remainingTimeAsc'].includes(_state.orderBy)) {
    _state.orderBy = 'remainingTimeAsc'
  }
  if (_state.soundSelect !== 'default' && _state.soundSelect !== 'custom') {
    _state.soundSelect = 'default'
  }
  _state.customAudioName ??= ''
  _state.barkUrl ??= ''

  const meta = getGatherClockMeta()
  _state.starItems = cleanItemIdList(_state.starItems, _VAR_GATHERCLOCK_MAX_STARRED, meta?.validItemIds)
  _state.subscribedItems = cleanItemIdList(_state.subscribedItems, _VAR_GATHERCLOCK_MAX_SUBSCRIBED, meta?.validItemIds)

  // 校验采集时钟分组选项卡，兼容大版本合并（如 7.4-770 -> 7.x）与失效分组回退
  if (meta) {
    const validPatchKeys = ['stars', 'subscribed', ...meta.groupKeys]
    if (!validPatchKeys.includes(_state.patch)) {
      const majorMatch = typeof _state.patch === 'string' ? _state.patch.match(/^(\d+)\./) : null
      const mergedExpansionKey = majorMatch ? `${majorMatch[1]}.x` : ''
      if (mergedExpansionKey && meta.groupKeys.includes(mergedExpansionKey)) {
        _state.patch = mergedExpansionKey
      } else {
        _state.patch = meta.groupKeys[meta.groupKeys.length - 1] ?? 'stars'
      }
    }
  }

  return _state
}
