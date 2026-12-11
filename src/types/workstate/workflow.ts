import { XivJobs, XivUnpackedItems } from '@/assets/data'
import {
  assignDefaults,
  deepCopy,
} from '@/tools'
import { isGameDataLoaded, isValidItemId } from '@/tools/game'

export interface Workflow {
  name?: string;
  /** 临时ID, 目前只用于 vue-draggable 渲染 */
  tempId?: number;
  /** 制作目标; key:item-id, value:amount */
  targetItems: Record<number, number>;
  /** 已有道具; key:item-id, value:amount */
  preparedItems: {
    craftTarget: Record<number, number>,
    materialsLv1: Record<number, number>,
    materialsLvBase: Record<number, number>
  },
  recommData: {
    expandedBlocks: Record<number, string[]>,
    /** (groupId, (itemId, checked)) */
    completedItems: Record<number, Record<number, boolean>>
  }
}
const defaultWorkflow: Workflow = {
  targetItems: {},
  preparedItems: {
    craftTarget: {},
    materialsLv1: {},
    materialsLvBase: {},
  },
  recommData: {
    expandedBlocks: {},
    completedItems: {},
  },
}
export const getDefaultWorkflow = () => deepCopy(defaultWorkflow)
export const _VAR_MAX_WORKFLOW = 8

export interface WorkState {
  pageView: "AB" | "BC";
  selectedJob: number;
  selectedMenu: "common" | "special" | "master";
  selectedContentGroup: `i_${number}`;
  selectedItem: number;
  currentWorkflow: number;
  workflows: Workflow[];
  /** 制作笔记搜索历史（最多保留10条） */
  notebookSearchHistory: string[];
}
export const defaultWorkState: WorkState = {
  pageView: 'AB',
  selectedJob: 8,
  selectedMenu: 'common',
  selectedContentGroup: 'i_96',
  selectedItem: 0,
  currentWorkflow: 0,
  workflows: [getDefaultWorkflow()],
  notebookSearchHistory: [],
}

/** 清理物品数量映射表中的无效物品 ID */
const cleanItemAmountMap = (map: unknown, allowZero: boolean): Record<number, number> => {
  const result: Record<number, number> = {}
  if (!map || typeof map !== 'object') return result
  for (const [idStr, rawVal] of Object.entries(map as Record<string, unknown>)) {
    const id = Number(idStr)
    if (!isValidItemId(id)) continue
    const count = Number(rawVal)
    if (!Number.isFinite(count)) continue
    const normalized = Math.floor(count)
    if (allowZero ? normalized >= 0 : normalized > 0) {
      result[id] = normalized
    }
  }
  return result
}

const fixSingleWorkflow = (workflow: unknown): Workflow => {
  const wf = assignDefaults(getDefaultWorkflow(), deepCopy(workflow && typeof workflow === 'object' ? workflow : {})) as Workflow
  wf.targetItems = cleanItemAmountMap(wf.targetItems, false)
  wf.preparedItems = {
    craftTarget: cleanItemAmountMap(wf.preparedItems?.craftTarget, true),
    materialsLv1: cleanItemAmountMap(wf.preparedItems?.materialsLv1, true),
    materialsLvBase: cleanItemAmountMap(wf.preparedItems?.materialsLvBase, true),
  }

  const expandedBlocks: Record<number, string[]> = {}
  if (wf.recommData?.expandedBlocks && typeof wf.recommData.expandedBlocks === 'object') {
    for (const [groupKey, blocks] of Object.entries(wf.recommData.expandedBlocks)) {
      const idx = Number(groupKey)
      if (!Number.isInteger(idx) || idx < 0) continue
      expandedBlocks[idx] = Array.isArray(blocks) ? blocks.map(String) : []
    }
  }

  const completedItems: Record<number, Record<number, boolean>> = {}
  if (wf.recommData?.completedItems && typeof wf.recommData.completedItems === 'object') {
    for (const [groupKey, itemMap] of Object.entries(wf.recommData.completedItems)) {
      const idx = Number(groupKey)
      if (!Number.isInteger(idx) || idx < 0 || !itemMap || typeof itemMap !== 'object') continue
      const cleanedGroup: Record<number, boolean> = {}
      for (const [idStr, checked] of Object.entries(itemMap)) {
        const id = Number(idStr)
        if (!isValidItemId(id)) continue
        cleanedGroup[id] = Boolean(checked)
      }
      completedItems[idx] = cleanedGroup
    }
  }

  wf.recommData = { expandedBlocks, completedItems }
  return wf
}

export const fixWorkState = (state?: WorkState): WorkState => {
  const _state = assignDefaults(deepCopy(defaultWorkState), deepCopy(state || {})) as WorkState

  if (_state.pageView !== 'AB' && _state.pageView !== 'BC') {
    _state.pageView = 'AB'
  }
  if (!Number.isInteger(_state.selectedJob) || _state.selectedJob < 8 || _state.selectedJob > 15 || !XivJobs[_state.selectedJob]) {
    _state.selectedJob = 8
  }
  if (!['common', 'special', 'master'].includes(_state.selectedMenu)) {
    _state.selectedMenu = 'common'
  }
  if (typeof _state.selectedContentGroup !== 'string' || !/^i_\d+$/.test(_state.selectedContentGroup)) {
    _state.selectedContentGroup = 'i_96'
  }

  // 校验制作笔记当前选中物品（若已从数据库或配方中移除则重置）
  if (!Number.isInteger(_state.selectedItem) || _state.selectedItem <= 0) {
    _state.selectedItem = 0
  } else if (isGameDataLoaded()) {
    const rawItem = XivUnpackedItems[_state.selectedItem]
    if (!rawItem || !rawItem.rids?.length) {
      _state.selectedItem = 0
    }
  }

  // 校验工作流数组及当前索引
  if (!Array.isArray(_state.workflows) || _state.workflows.length === 0) {
    _state.workflows = [getDefaultWorkflow()]
  } else {
    _state.workflows = _state.workflows.slice(0, _VAR_MAX_WORKFLOW).map(fixSingleWorkflow)
  }
  if (!Number.isInteger(_state.currentWorkflow) || _state.currentWorkflow < 0 || _state.currentWorkflow >= _state.workflows.length) {
    _state.currentWorkflow = 0
  }

  _state.notebookSearchHistory = Array.isArray(_state.notebookSearchHistory)
    ? _state.notebookSearchHistory.filter((s): s is string => typeof s === 'string').slice(0, 10)
    : []

  return _state
}
