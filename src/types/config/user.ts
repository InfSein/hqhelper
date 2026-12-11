import { XivUnpackedItems } from '@/assets/data'
import { assignDefaults, deepCopy } from '@/tools'
import { isGameDataLoaded } from '@/tools/game'
import { fixWorkState as fixHqwbWorkState, type WorkState as HqwbWorkState } from '@/types/workstate/hqworkbench'
import { fixWorkState as fixMmHelperWorkState, type WorkState as MmHelperWorkState } from '@/types/workstate/mmhelper'
import { fixWorkState as fixGatherClockWorkState, type WorkState as GatherClockWorkState } from '@/types/workstate/gatherclock'
import { fixWorkState as fixWorkflowWorkState, type WorkState as WorkflowWorkState } from '@/types/workstate/workflow'
import { fixWorkState as fixMacromanageWorkState, type WorkState as MacromanageWorkState } from '@/types/workstate/macromanage'
import { fixWorkState as fixFashionclothWorkState, type WorkState as FashionclothWorkState } from '@/types/workstate/fchelper'
import { fixWorkState as fixCsHelperWorkState, type WorkState as CsHelperWorkState } from '@/types/workstate/cshelper'

/** 用户配置中所有页面工作状态字段（供云端同步与导入导出统一剥离/保留） */
export const USER_CONFIG_WORKSTATE_KEYS = [
  'hqwb_cache_work_state',
  'mmhelper_cache_work_state',
  'gatherclock_cache_work_state',
  'workflow_cache_work_state',
  'macromanage_cache_work_state',
  'fashioncloth_cache_work_state',
  'cshelper_cache_work_state',
] as const

/** 已废弃的历史工作状态字段 */
export const LEGACY_USER_CONFIG_WORKSTATE_KEYS = [
  'cache_work_state',
  'fthelper_cache_work_state',
] as const

export type UserConfigKey = "general" | "appearance" | "enhancements" | "performance" | "special" | "update"

export interface UserCustomQueue {
  name: string
  code: string
}

export interface UserConfigModel {
  // #region 在偏好设置弹窗中设置的配置项
  // * general
  /** 界面语言 */
  language_ui: "zh" | "en" | "ja"
  /** 物品语言 */
  language_item: "auto" | "zh" | "en" | "ja"
  /** 默认首页 */
  default_homepage: "hqwb" | "workflow"
  /** 保存偏好设置后执行的操作 */
  action_after_savesettings: "ask" | "reload" | "none"

  // * appearance
  /** 主题 */
  theme: "light" | "dark" | "system"
  /** 自定义背景 */
  custom_background: string
  /** 英文字体 */
  custom_en_font: "google_sans" | "lato" | "custom"
  /** 自定义字体 */
  custom_font: string
  /** 字体大小 */
  custom_font_size: string
  /** 隐藏物品按钮的职业图标 */
  hide_collector_icons: boolean

  // * enhancements
  /** 禁用选择版本后自动折叠 */
  disable_patchcard_autofold: boolean
  /** 禁用重复点击已选择的职业按钮时添加主副手 */
  disable_jobbtn_doubleclick: boolean
  /** 拆分快速操作中的主副手选项 */
  split_quick_operate_options_main_off: boolean
  /** 物品悬浮窗制作素材显示水晶 */
  item_pop_craft_show_crystals: boolean
  /** 手动控制二级悬浮窗 */
  click_to_show_pop_in_span: boolean
  /** 物品数量按千分号格式化 */
  item_amount_use_comma: boolean
  /** 点击物品按钮时的行为 */
  item_button_click_event: "none" | "copy_name" | "copy_isearch"
  /** 点击物品信息图标时的行为 */
  item_info_icon_click_event: "none" | "copy_name" | "copy_isearch"
  /** 材料清单格式 */
  item_list_style: "standard" | "tight" | "modern" | "teamcraft"
  /** 配方计算器切换快捷键 */
  workflow_switch_shortcut: "disabled" | "arrow" | "ctrl_arrow"

  // * performance
  /** 禁用工作状态记忆 */
  disable_workstate_cache: boolean
  /** 启用开发者模式 */
  enable_dev_mode: boolean
  /** 接收第三方数据 */
  receive_third_party_data: boolean
  /** 第三方数据的 WebSocket 端口 */
  tpd_ws_port: number
  /** 第三方数据的 WebSocket 密钥 */
  tpd_ws_token: string

  // * update
  /** 禁用自动更新 */
  disable_auto_update: boolean
  /** 使用内置更新功能来进行客户端更新 */
  update_client_builtin: boolean
  /** 使用自定义加速服务 */
  use_custom_proxy: boolean
  /** 自定义加速服务地址 */
  custom_proxy_url: string
  // #endregion

  // #region 在其他界面中设置的配置项
  // * tome-script-button
  /** 在点数按钮的统计中显示双色宝石兑换物 */
  tomescript_show_bicolor_items: boolean
  // * patch-guide
  /** 版本攻略中新装备表格的查看模式：'tile' 平铺模式 | 'overview' 总览模式 */
  patchguide_gear_table_mode: 'tile' | 'overview'
  // * workflow
  /** 制作笔记：物品列表排序规则 */
  notebook_item_sortby: "recipeOrder" | "recipeOrderSearch" | "itemId"
  /** 制作笔记：物品列表操作按钮显示配置 */
  notebook_action_buttons: ("reverse_lookup" | "star_recipe" | "add_to_workflow")[]
  // #endregion

  // #region 隐藏的配置项/缓存
  last_triggered_egg: number
  preference_menu_folded: boolean
  cache_lasttime_version: string
  cache_ui_fold: Record<string, boolean>
  onboarding_completed: boolean
  hqwb_cache_work_state: HqwbWorkState
  mmhelper_cache_work_state: MmHelperWorkState
  gatherclock_cache_work_state: GatherClockWorkState
  workflow_cache_work_state: WorkflowWorkState
  macromanage_cache_work_state: MacromanageWorkState
  fashioncloth_cache_work_state: FashionclothWorkState
  cshelper_cache_work_state: CsHelperWorkState
  /** 收藏的配方物品ID列表（最多100个） */
  notebook_starred_recipes: number[]
  /** 自定队列列表 */
  notebook_custom_queues: UserCustomQueue[]
  // #endregion
}

const defaultUserConfig: UserConfigModel = {
  // general
  language_ui: 'zh',
  language_item: 'auto',
  default_homepage: 'hqwb',
  action_after_savesettings: 'ask',
  // appearance
  theme: 'light',
  custom_background: '',
  custom_en_font: 'google_sans',
  custom_font: '',
  custom_font_size: '14px',
  hide_collector_icons: false,
  // enhancements
  disable_patchcard_autofold: false,
  disable_jobbtn_doubleclick: false,
  split_quick_operate_options_main_off: false,
  item_pop_craft_show_crystals: false,
  click_to_show_pop_in_span: false,
  item_amount_use_comma: false,
  item_button_click_event: 'none',
  item_info_icon_click_event: 'none',
  item_list_style: 'standard',
  // performance
  disable_workstate_cache: false,
  enable_dev_mode: false,
  receive_third_party_data: false,
  tpd_ws_port: 17814,
  tpd_ws_token: '',
  // update
  disable_auto_update: false,
  update_client_builtin: false,
  use_custom_proxy: false,
  custom_proxy_url: '',

  // tome-script-button
  tomescript_show_bicolor_items: false,

  // patch-guide
  patchguide_gear_table_mode: 'tile',
  // workflow
  workflow_switch_shortcut: 'disabled',
  notebook_item_sortby: 'recipeOrder',
  notebook_action_buttons: ['add_to_workflow'],

  // hidden options
  last_triggered_egg: 0,
  preference_menu_folded: false,
  cache_lasttime_version: 'none',
  cache_ui_fold: {},
  onboarding_completed: false,
  hqwb_cache_work_state: fixHqwbWorkState(),
  mmhelper_cache_work_state: fixMmHelperWorkState(),
  gatherclock_cache_work_state: fixGatherClockWorkState(),
  workflow_cache_work_state: fixWorkflowWorkState(),
  macromanage_cache_work_state: fixMacromanageWorkState(),
  fashioncloth_cache_work_state: fixFashionclothWorkState(),
  cshelper_cache_work_state: fixCsHelperWorkState(),
  notebook_starred_recipes: [],
  notebook_custom_queues: [],
}

// 对密钥做基础编码，避免在缓存中直接裸存。
export const encodeInventoryToken = (token: string) => {
  if (!token) return ''
  return btoa(token)
}

// 读取缓存时还原密钥，兼容旧字段。
export const decodeInventoryToken = (token: string) => {
  if (!token) return ''
  try {
    return atob(token)
  } catch {
    return token
  }
}

// 生成用于本地缓存的用户配置。
export const packUserConfigForStorage = (config: UserConfigModel) => {
  const packed = { ...config } as UserConfigModel & { inventory_ws_token_encoded?: string }
  packed.inventory_ws_token_encoded = encodeInventoryToken(config.tpd_ws_token)
  packed.tpd_ws_token = ''
  return packed
}

/**
 * 修正用户配置，将其合并到默认配置中
 * 如果用户配置中有未定义的字段，则会使用默认配置中的值覆盖
 * 这样可以在添加配置项后保持对旧版本缓存的兼容性
 * @returns 修正后的用户配置
 */
export const fixUserConfig = (config?: UserConfigModel) => {
  // 处理特定环境下的设置项
  if (!config) {
    config = {} as UserConfigModel

    // 用户初次访问时，尝试根据系统语言自动设置UI语言
    const systemLanguage = navigator?.language ?? ''
    if (systemLanguage?.startsWith('en')) {
      config.language_ui = 'en'
    } else if (systemLanguage.startsWith('ja')) {
      config.language_ui = 'ja'
    }
  } else {
    config = deepCopy(config)
  }

  // 处理旧版本(2.x.x)设置项
  const oldConf = config as any
  if (oldConf.cache_work_state) {
    delete oldConf.cache_work_state
  }
  if (oldConf.fthelper_cache_work_state) {
    if (!config.mmhelper_cache_work_state) {
      config.mmhelper_cache_work_state = fixMmHelperWorkState(oldConf.fthelper_cache_work_state)
    }
    delete oldConf.fthelper_cache_work_state
  }
  if (oldConf.inventory_ws_token_encoded) {
    if (!config.tpd_ws_token) {
      config.tpd_ws_token = decodeInventoryToken(oldConf.inventory_ws_token_encoded)
    }
    delete oldConf.inventory_ws_token_encoded
  }

  // 处理结构体设置项
  config.hqwb_cache_work_state = fixHqwbWorkState(config.hqwb_cache_work_state)
  config.mmhelper_cache_work_state = fixMmHelperWorkState(config.mmhelper_cache_work_state)
  config.gatherclock_cache_work_state = fixGatherClockWorkState(config.gatherclock_cache_work_state)
  config.workflow_cache_work_state = fixWorkflowWorkState(config.workflow_cache_work_state)
  config.macromanage_cache_work_state = fixMacromanageWorkState(config.macromanage_cache_work_state)
  config.fashioncloth_cache_work_state = fixFashionclothWorkState(config.fashioncloth_cache_work_state)
  config.cshelper_cache_work_state = fixCsHelperWorkState(config.cshelper_cache_work_state)

  if (config.notebook_action_buttons && !config.notebook_action_buttons.includes('add_to_workflow')) {
    config.notebook_action_buttons.push('add_to_workflow')
  }

  // 清理制作笔记收藏配方中已从数据库或配方表移除的旧物品 ID
  if (Array.isArray(config.notebook_starred_recipes)) {
    const hasLoaded = isGameDataLoaded()
    const seen = new Set<number>()
    const cleanedStarred: number[] = []
    for (const rawId of config.notebook_starred_recipes) {
      const id = Number(rawId)
      if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue
      if (hasLoaded && !XivUnpackedItems[id]?.rids?.length) continue
      seen.add(id)
      cleanedStarred.push(id)
      if (cleanedStarred.length >= 100) break
    }
    config.notebook_starred_recipes = cleanedStarred
  } else {
    config.notebook_starred_recipes = []
  }

  // 校验自定队列数组结构
  if (Array.isArray(config.notebook_custom_queues)) {
    config.notebook_custom_queues = config.notebook_custom_queues.filter(
      q => q && typeof q === 'object' && typeof q.code === 'string' && q.code.length > 0
    ).map(q => ({
      name: typeof q.name === 'string' ? q.name : '',
      code: q.code,
    }))
  } else {
    config.notebook_custom_queues = []
  }

  // 处理其他的设置项
  const fixed = assignDefaults(deepCopy(defaultUserConfig), config || {}) as UserConfigModel
  if (!['zh', 'en', 'ja'].includes(fixed.language_ui)) {
    fixed.language_ui = 'zh'
  }
  if (!['auto', 'zh', 'en', 'ja'].includes(fixed.language_item)) {
    fixed.language_item = 'auto'
  }
  if (!['hqwb', 'workflow'].includes(fixed.default_homepage)) {
    fixed.default_homepage = 'hqwb'
  }
  return fixed
}
