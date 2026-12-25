import { assignDefaults, deepCopy } from '@/tools'
import { isGameDataLoaded, isValidItemId } from '@/tools/game'
import type { ItemPriceInfo } from '@/types/item/price'
import type { ApiPriceHistoryInfo } from '@/types/api/universalis'

/** 功能配置中属于背包库存模块的字段（供云端同步拆分使用） */
export const FUNC_CONFIG_INVENTORY_KEYS = [
  'inventory_use_plugin_data',
  'inventory_statement_enable_sync',
  'inventory_workflow_enable_sync',
  'inventory_workflow_enable_sync_reverse',
  'inventory_other_items_way',
  'inventory_sync_reverse_mode',
  'inventory_data',
] as const

/** 功能配置中属于本地临时缓存的字段（不参与云端/偏好设置同步） */
export const FUNC_CONFIG_CACHE_KEYS = [
  'cache_item_prices',
  'cache_item_price_histories',
] as const

export const itemPriceTypes = [
  'averagePrice',
  'currentAveragePrice',
  'minPrice',
  'maxPrice',
  'marketLowestPrice',
  'marketPrice',
  'purchasePrice'
] as const
export type ItemPriceType = typeof itemPriceTypes[number]

export type FuncConfigKey = "copy_macro" | "craft_macro" | "craft_statement" | "recomm_process" | "cost_benefit"

export type MacroGenerateMode = 'singleLine' | 'multiLine'
export type WorkflowJoinMode = "accumulation" | "cover" | "overwrite"

export interface FuncConfigModel {
  // #region 在偏好设置弹窗中设置的配置项
  // * 复制宏
  /** 点击“复制宏”时直接复制 */
  macro_direct_copy: boolean
  /** 默认宏前缀 */
  macro_copy_prefix: string
  /** 宏生成模式 */
  macro_generate_mode: MacroGenerateMode

  // * 生产宏
  /** 在每个生产宏的开头使用 `锁定宏指令 (/macrolock)` */
  cmacro_use_macrolock: boolean
  /** 移除生产宏技能名两端的双引号 */
  cmacro_remove_quotes: boolean
  /** 过渡生产宏执行结束后要提醒的内容 */
  cmacro_transition_tipper_content: string
  /** 所有生产宏执行结束后要提醒的内容 */
  cmacro_end_tipper_content: string

  // * 制作报表
  /** 使用旧版本制作报表 */
  use_traditional_statement: boolean
  /** 制作报表不统计碎晶/水晶/晶簇 */
  statement_ignore_crystals: boolean
  /** 制作报表禁用高亮展示关联素材 */
  statement_no_highlights: boolean
  /** 专业版制作报表：使用简洁模式展示物品 */
  prostate_concise_mode: boolean

  // * 推荐流程
  /** 推荐流程：显示物品采集信息 */
  processes_show_item_details: boolean
  /** 推荐流程：显示物品购买信息 */
  processes_show_purchase_info: boolean
  /** 推荐流程：合并采集物品 */
  processes_merge_gatherings: boolean
  /** 推荐流程：制作物品排序规则 */
  processes_craftable_item_sortby: "itemId" | "recipeOrder" | "recipeOrderSearch"

  // * 物品价格
  /** 物品价格服务器 */
  universalis_server: string
  /** 物品价格类型 */
  universalis_priceType: ItemPriceType
  /** 物品价格有效期 */
  universalis_expireTime: number
  /** 导出Excel时导出成本/收益分析 */
  export_item_price: boolean
  /** 成本/收益分析：显示物品详情 */
  costandbenefit_show_item_details: boolean
  /** 成本/收益分析：物品排序规则 */
  costandbenefit_item_sort_by: "itemId" | "priceAsc" | "priceDesc" | "subTotalAsc" | "subTotalDesc"
  /** 成本/收益分析：收益计算规则 */
  costandbenefit_benefit_calculation_rule: "total" | "net"
  /** 在物品悬浮窗中展示物品价格 */
  universalis_showpriceinpop: boolean
  /** 在物品悬浮窗中展示的物品价格类型 */
  universalis_poppricetypes: ItemPriceType[]
  // #endregion

  // #region 在其他弹窗中设置的配置项
  // * 背包库存
  /** 接收第三方数据并自动同步 */
  inventory_use_plugin_data: boolean
  /** 在制作报表弹窗中启用背包库存自动同步 */
  inventory_statement_enable_sync: boolean
  /** 在工作流中启用背包库存手动同步 */
  inventory_workflow_enable_sync: boolean
  /** 在工作流中启用背包库存反向同步 */
  inventory_workflow_enable_sync_reverse: boolean
  /** 对不在库存中物品的处理方式 */
  inventory_other_items_way: "ignore" | "clear"
  /** 反向同步模式 */
  inventory_sync_reverse_mode: "loose" | "strict" | "overwrite"
  /** 用户库存数据 key:item_id, val:amount */
  inventory_data: Record<number, number>
  // #endregion

  // #region 隐藏的配置项
  workflow_default_join_mode: WorkflowJoinMode
  workflow_default_join_target: number
  /** 成本/收益分析：是否启用自定义价格模式 */
  costandbenefit_custom_price_enabled: boolean
  // #endregion

  // #region 缓存
  cache_item_prices: Record<number, ItemPriceInfo>
  cache_item_price_histories: Record<number, ApiPriceHistoryInfo>
  /** 用户自定义物品价格 key:物品ID, value:自定义单价 */
  cache_custom_item_prices: Record<number, number>
  // #endregion
}

const defaultFuncConfig: FuncConfigModel = {
  // * 复制宏
  macro_direct_copy: false,
  macro_copy_prefix: '',
  macro_generate_mode: 'singleLine',
  // * 生产宏
  cmacro_use_macrolock: false,
  cmacro_remove_quotes: false,
  cmacro_transition_tipper_content: '',
  cmacro_end_tipper_content: '',
  // * 制作报表
  use_traditional_statement: false,
  statement_ignore_crystals: false,
  statement_no_highlights: false,
  prostate_concise_mode: false,
  // * 推荐流程
  processes_show_item_details: true,
  processes_show_purchase_info: true,
  processes_merge_gatherings: true,
  processes_craftable_item_sortby: 'recipeOrder',
  // * 物品价格
  universalis_server: '陆行鸟',
  universalis_priceType: 'averagePrice',
  universalis_expireTime: 6 * 60 * 60 * 1000, // 默认6小时
  export_item_price: false,
  costandbenefit_show_item_details: false,
  costandbenefit_item_sort_by: 'itemId',
  costandbenefit_benefit_calculation_rule: 'total',
  costandbenefit_custom_price_enabled: false,
  universalis_showpriceinpop: true,
  universalis_poppricetypes: ['marketLowestPrice', 'purchasePrice'],
  // * 背包库存
  inventory_use_plugin_data: false,
  inventory_statement_enable_sync: false,
  inventory_workflow_enable_sync: false,
  inventory_workflow_enable_sync_reverse: false,
  inventory_other_items_way: 'ignore',
  inventory_sync_reverse_mode: 'loose',
  inventory_data: {},
  // * 隐藏的配置项
  workflow_default_join_mode: 'accumulation',
  workflow_default_join_target: 0,
  // * 缓存
  cache_item_prices: {},
  cache_item_price_histories: {},
  cache_custom_item_prices: {},
}

/**
 * 修正用户配置，将其合并到默认配置中
 * 如果用户配置中有未定义的字段，则会使用默认配置中的值覆盖
 * 这样可以在添加配置项后保持对旧版本缓存的兼容性
 * @returns 修正后的用户配置
 */
/** 过滤以物品 ID 为键的字典，移除已从前端数据库删除的物品 ID */
const filterItemIdRecord = <T>(record: unknown, valueFilter?: (val: T) => boolean): Record<number, T> => {
  const result: Record<number, T> = {}
  if (!record || typeof record !== 'object') return result
  for (const [idStr, val] of Object.entries(record as Record<string, T>)) {
    const id = Number(idStr)
    if (!isValidItemId(id)) continue
    if (valueFilter && !valueFilter(val)) continue
    result[id] = val
  }
  return result
}

/**
 * 生成用于 localStorage 持久化的瘦身功能配置：
 * 剥离大体积的易失价格/历史缓存（改为异步存 IndexedDB），防止占满 localStorage 5MB 配额与阻塞主线程。
 */
export const packFuncConfigForStorage = (config: FuncConfigModel): FuncConfigModel => {
  return {
    ...config,
    cache_item_prices: {},
    cache_item_price_histories: {},
  }
}

export const fixFuncConfig = (config?: FuncConfigModel) => {
  // 处理特定环境下的设置项
  const source = config ? deepCopy(config) : ({} as FuncConfigModel)

  // 处理其他的设置项
  const fixed = assignDefaults(deepCopy(defaultFuncConfig), source) as FuncConfigModel

  if (!['total', 'net'].includes(fixed.costandbenefit_benefit_calculation_rule)) {
    fixed.costandbenefit_benefit_calculation_rule = 'total'
  }
  if (!['ignore', 'clear'].includes(fixed.inventory_other_items_way)) {
    fixed.inventory_other_items_way = 'ignore'
  }
  if (!['loose', 'strict', 'overwrite'].includes(fixed.inventory_sync_reverse_mode)) {
    fixed.inventory_sync_reverse_mode = 'loose'
  }
  if (!['accumulation', 'cover', 'overwrite'].includes(fixed.workflow_default_join_mode)) {
    fixed.workflow_default_join_mode = 'accumulation'
  }

  // 核心物品数据已加载时，清理背包与价格缓存中已不存在于数据库的物品 ID
  if (isGameDataLoaded()) {
    fixed.inventory_data = filterItemIdRecord<number>(
      fixed.inventory_data,
      val => typeof val === 'number' && Number.isFinite(val) && val > 0,
    )
    fixed.cache_item_prices = filterItemIdRecord<ItemPriceInfo>(fixed.cache_item_prices)
    fixed.cache_item_price_histories = filterItemIdRecord<ApiPriceHistoryInfo>(fixed.cache_item_price_histories)
    fixed.cache_custom_item_prices = filterItemIdRecord<number>(
      fixed.cache_custom_item_prices,
      val => typeof val === 'number' && Number.isFinite(val) && val >= 0,
    )
  }

  return fixed
}