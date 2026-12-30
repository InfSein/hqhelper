import { computed, markRaw, type ComputedRef } from 'vue'
import { XivSrbMap, XivUnpackedRecipes } from '@/assets/data'
import { isCoreGameDataLoaded } from '@/assets/data/loader'
import { sortRecord } from '@/tools'
import { getItemBaseInfo, sortItems } from '@/tools/item'
import type { ItemInfo } from '@/types/item'
import type { AvailableLocale } from '@/composables/useLocale'

export interface NotebookMenu {
  id: number
  name: string
  contentGroups: Record<number, {
    id: number
    name?: string
    items: ItemInfo[]
  }>
}

export interface NotebookGroup {
  job: number
  menus: {
    /** 分级配方 */
    common: Record<`i_${number}`, NotebookMenu>
    /** 特殊配方 */
    special: Record<`i_${number}`, NotebookMenu>
    /** 秘籍配方 */
    master: Record<`i_${number}`, NotebookMenu>
  }
}

/** 特殊配方分类 ID 枚举 */
export enum SpecialNotebookId {
  /** 房屋：内外装潢 */
  furn_inout = 1,
  /** 房屋：庭具 */
  furn_outdoor = 2,
  /** 房屋：家具 */
  furn_furnishing = 3,
  /** 房屋：桌台&地毯 */
  furn_tableOrFloor = 4,
  /** 房屋：桌上 */
  furn_tableTop = 5,
  /** 房屋：壁挂 */
  furn_wall = 6,

  /** 收藏品交易 */
  collectables = 10,

  /** 职业任务：珠串万货街交易 */
  jobQuest_wachumeqimeqi = 20,
  /** 职业任务：魔法大学交易 */
  jobQuest_studium = 21,
  /** 职业任务：中庸工艺馆交易 */
  jobQuest_crystarium = 22,

  /** 支线任务：天钢工具 */
  sideQuest_skysteel = 30,
  /** 支线任务：莫雯卓越工具 */
  sideQuest_splendorous = 31,
  /** 支线任务：重建伊修加德 */
  sideQuest_ishgardRestoration = 32,
  /** 支线任务：其他 */
  sideQuest_other = 33,

  /** 其他（染剂、头花） */
  other = 99,
}

export interface SpecialMenuTreeNode {
  groupKey: string
  groupLabel: string
  children: {
    menuId: `i_${number}`
    menu: NotebookMenu
    subLabel: string
  }[]
}

/** 特殊配方一级分类定义接口 */
export interface SpecialGroupDef {
  groupKey: string
  labelKey: string
  snidRange?: SpecialNotebookId[]
  match?: (id: number) => boolean
  sortChildren?: (
    a: SpecialMenuTreeNode['children'][number],
    b: SpecialMenuTreeNode['children'][number],
  ) => number
}

/** 特殊配方一级分类定义 */
export const specialGroupDefs: SpecialGroupDef[] = [
  {
    groupKey: 'furnishing',
    labelKey: 'recipe.notebookgroup.group_furnishing',
    snidRange: [
      SpecialNotebookId.furn_inout,
      SpecialNotebookId.furn_outdoor,
      SpecialNotebookId.furn_furnishing,
      SpecialNotebookId.furn_tableOrFloor,
      SpecialNotebookId.furn_tableTop,
      SpecialNotebookId.furn_wall,
    ],
  },
  {
    groupKey: 'collectables',
    labelKey: 'recipe.notebookgroup.collectable',
    match: (id: number) => (id >= 1050 && id < 2000) || id === SpecialNotebookId.collectables,
    sortChildren: (a, b) => b.menu.id - a.menu.id,
  },
  {
    groupKey: 'jobQuest',
    labelKey: 'recipe.notebookgroup.group_jobQuest',
    snidRange: [
      SpecialNotebookId.jobQuest_wachumeqimeqi,
      SpecialNotebookId.jobQuest_studium,
      SpecialNotebookId.jobQuest_crystarium,
    ],
  },
  {
    groupKey: 'sideQuest',
    labelKey: 'recipe.notebookgroup.group_sideQuest',
    snidRange: [
      SpecialNotebookId.sideQuest_skysteel,
      SpecialNotebookId.sideQuest_splendorous,
      SpecialNotebookId.sideQuest_ishgardRestoration,
      SpecialNotebookId.sideQuest_other,
    ],
  },
  {
    groupKey: 'other',
    labelKey: 'recipe.notebookgroup.other',
    snidRange: [SpecialNotebookId.other],
  },
]

export type NotebookSortBy = "recipeOrder" | "recipeOrderSearch" | "itemId"

/** 获取收藏品配方的等级区间 */
const getCollectableLevelRange = (clv: number) => {
  const maxLv = Math.max(60, Math.ceil(clv / 10) * 10)
  const minLv = maxLv === 60 ? 50 : maxLv - 9
  return {
    minLv,
    maxLv,
    name: `${minLv}-${maxLv}`,
  }
}

// 模块级缓存：切换页面/销毁组件时无需重新遍历 1w+ 条配方与重新排序
const rawNotebookCache = new Map<string, Record<number, NotebookGroup>>()
const sortedNotebookCache = new Map<string, Record<number, NotebookGroup>>()
let cachedMaterialReverseMap: Map<number, Set<number>> | null = null

/**
 * 获取“素材 ID -> 使用该素材的产物物品 ID 集合”的反向索引（模块级缓存，O(1) 反查配方）
 */
export const getMaterialReverseRecipeMap = (): Map<number, Set<number>> => {
  if (cachedMaterialReverseMap) return cachedMaterialReverseMap
  const map = new Map<number, Set<number>>()
  const addMapping = (matId: number, targetId: number) => {
    if (matId <= 0) return
    let set = map.get(matId)
    if (!set) {
      set = new Set<number>()
      map.set(matId, set)
    }
    set.add(targetId)
  }
  for (const rid in XivUnpackedRecipes) {
    const recipe = XivUnpackedRecipes[Number(rid)]
    if (!recipe) continue
    const targetId = recipe.target
    const mats = recipe.materials
    for (let i = 0; i < mats.length; i += 2) {
      addMapping(mats[i], targetId)
    }
    const crystals = recipe.crystals
    for (let i = 0; i < crystals.length; i += 2) {
      addMapping(crystals[i], targetId)
    }
  }
  if (isCoreGameDataLoaded()) {
    cachedMaterialReverseMap = map
  }
  return map
}

/** 构建指定语言下的原始制作笔记分组 */
const buildRawNotebookGroups = (
  itemLang: AvailableLocale,
  t: (key: string, args?: any) => string,
): Record<number, NotebookGroup> => {
  const groups: Record<number, NotebookGroup> = {}
  const snid = SpecialNotebookId

  for (const rid in XivUnpackedRecipes) {
    const recipe = XivUnpackedRecipes[Number(rid)]
    if (!recipe || (!recipe.job && recipe.job !== 0)) continue

    const item = getItemBaseInfo(recipe.target)
    const job = recipe.job + 8

    groups[job] ??= {
      job,
      menus: {
        common: {},
        special: {},
        master: {},
      },
    }
    const group = groups[job]

    // * 秘籍
    if (recipe.srb) {
      const srbInfo = XivSrbMap[recipe.srb]
      const menu = group.menus.master
      const srb = recipe.srb
      const srbItem = getItemBaseInfo(srb)
      if (srbInfo) {
        const id = srbInfo.id
        menu[`i_${id}`] ??= { id, name: srbInfo[`name_${itemLang}`], contentGroups: {} }
        menu[`i_${id}`].contentGroups[0] ??= { id: 0, name: srbItem[`name_${itemLang}`], items: [] }
        menu[`i_${id}`].contentGroups[0].items.push(item)
      } else {
        const id = 0
        menu[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.other_master_recipes'), contentGroups: {} }
        menu[`i_${id}`].contentGroups[srb] ??= { id: srb, name: srbItem[`name_${itemLang}`], items: [] }
        menu[`i_${id}`].contentGroups[srb].items.push(item)
      }
    }

    // * 特殊
    else if (item.isFurnishing) {
      let id = snid.furn_inout
      let labelKey = 'recipe.notebookgroup.furn_inout'
      switch (item.uiTypeId) {
        case /*庭具*/76:
          id = snid.furn_outdoor; labelKey = 'recipe.notebookgroup.furn_outdoor'; break
        case /*家具*/57:
          id = snid.furn_furnishing; labelKey = 'recipe.notebookgroup.furn_furnishing'; break
        case /*桌台*/77:
        case /*地毯*/80:
          id = snid.furn_tableOrFloor; labelKey = 'recipe.notebookgroup.furn_tableOrFloor'; break
        case /*桌上*/78:
          id = snid.furn_tableTop; labelKey = 'recipe.notebookgroup.furn_tableTop'; break
        case /*壁挂*/79:
          id = snid.furn_wall; labelKey = 'recipe.notebookgroup.furn_wall'; break
      }
      group.menus.special[`i_${id}`] ??= { id, name: t(labelKey), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (item.id >= 43887 && item.id <= 43898) {
      const id = snid.jobQuest_wachumeqimeqi
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.jobQuest_wachumeqimeqi'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (item.id >= 35588 && item.id <= 35599) {
      const id = snid.jobQuest_studium
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.jobQuest_studium'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (item.id >= 27232 && item.id <= 27251) {
      const id = snid.jobQuest_crystarium
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.jobQuest_crystarium'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (
      (item.id >= 29645 && item.id <= 29660)
      || (item.id >= 31101 && item.id <= 31116)
      || (item.id >= 31750 && item.id <= 31757)
    ) {
      const id = snid.sideQuest_skysteel
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.sideQuest_skysteel'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (item.collectable) {
      if (item.collectInfo || item.name_zh.startsWith('收藏用')) {
        const { name, maxLv } = getCollectableLevelRange(recipe.clv)
        const id = 1000 + maxLv
        group.menus.special[`i_${id}`] ??= {
          id,
          name: `${t('recipe.notebookgroup.collectable')}：${name}`,
          contentGroups: {},
        }
        group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
        group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
      } else if (item.name_zh.includes('重建用')) {
        const id = snid.sideQuest_ishgardRestoration
        group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.sideQuest_ishgardRestoration'), contentGroups: {} }
        group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
        group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
      } else if (item.name_zh.startsWith('面向收藏家的')) {
        const id = snid.sideQuest_splendorous
        group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.splendorous'), contentGroups: {} }
        group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
        group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
      } else {
        const id = snid.other
        group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.collectable_other'), contentGroups: {} }
        group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
        group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
      }
    } else if (
      item.name_zh.endsWith('（复制品）') && (
        item.name_zh.includes('空贼') || item.name_zh.includes('空鼠')
      )
    ) {
      const id = snid.sideQuest_other
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.sideQuest_other'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    } else if (
      item.uiTypeId === /*染剂*/55
      || item.name_zh.endsWith('头花')
      || (item.id >= 21926 && item.id <= 21934)
      || (item.id >= 38560 && item.id <= 38568)
      || (item.id >= 47941 && item.id <= 47949)
      || (item.id >= 47212 && item.id <= 47222)
      || (item.id >= 51199 && item.id <= 51207)
    ) {
      const id = snid.other
      group.menus.special[`i_${id}`] ??= { id, name: t('recipe.notebookgroup.other'), contentGroups: {} }
      group.menus.special[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.special[`i_${id}`].contentGroups[0].items.push(item)
    }

    // * 普通（分级）
    else {
      const minLv = Math.floor(recipe.clv / 5) * 5 + (recipe.clv % 5 === 0 ? -4 : 1)
      const maxLv = minLv + 4
      const id = minLv
      group.menus.common[`i_${id}`] ??= { id, name: `${minLv}-${maxLv}`, contentGroups: {} }
      group.menus.common[`i_${id}`].contentGroups[0] ??= { id: 0, items: [] }
      group.menus.common[`i_${id}`].contentGroups[0].items.push(item)
    }
  }

  Object.values(groups).forEach(group => {
    group.menus.common = sortRecord(group.menus.common, true)
    group.menus.special = sortRecord(group.menus.special)
    group.menus.master = sortRecord(group.menus.master, true)
  })

  return markRaw(groups)
}

const sortMenuRecordItems = (
  menus: Record<`i_${number}`, NotebookMenu>,
  sortBy: NotebookSortBy,
) => {
  const sortedMenus: Record<`i_${number}`, NotebookMenu> = {}
  for (const [key, menu] of Object.entries(menus)) {
    const sortedContentGroups: NotebookMenu['contentGroups'] = {}
    for (const [cgKey, cg] of Object.entries(menu.contentGroups)) {
      sortedContentGroups[Number(cgKey)] = {
        ...cg,
        items: sortItems([...cg.items], sortBy),
      }
    }
    sortedMenus[key as `i_${number}`] = {
      ...menu,
      contentGroups: sortedContentGroups,
    }
  }
  return sortedMenus
}

/**
 * 制作笔记全量分组索引 Composable（模块级缓存，跨路由复用零重建）
 * 注意：activeLocale 必须传入 vue-i18n 实际已生效的语言（如 useLocale().currentLocale），
 * 避免热切换语言时语言包尚未异步加载完成就用新语言键缓存旧翻译结果。
 */
export function useNotebookIndex(
  activeLocale: ComputedRef<AvailableLocale>,
  itemLanguage: ComputedRef<AvailableLocale>,
  sortBy: ComputedRef<NotebookSortBy>,
  t: (key: string, args?: any) => string,
) {
  const rawNotebookGroups = computed(() => {
    const langKey = `${activeLocale.value}|${itemLanguage.value}`
    const cached = rawNotebookCache.get(langKey)
    if (cached) return cached

    const built = buildRawNotebookGroups(itemLanguage.value, t)
    if (isCoreGameDataLoaded()) {
      rawNotebookCache.set(langKey, built)
    }
    return built
  })

  const notebookGroups = computed(() => {
    const cacheKey = `${activeLocale.value}|${itemLanguage.value}|${sortBy.value}`
    const cached = sortedNotebookCache.get(cacheKey)
    if (cached) return cached

    const raw = rawNotebookGroups.value
    const sortedGroups: Record<number, NotebookGroup> = {}
    for (const [jobKey, group] of Object.entries(raw)) {
      sortedGroups[Number(jobKey)] = {
        job: group.job,
        menus: {
          common: sortMenuRecordItems(group.menus.common, sortBy.value),
          special: sortMenuRecordItems(group.menus.special, sortBy.value),
          master: sortMenuRecordItems(group.menus.master, sortBy.value),
        },
      }
    }
    const result = markRaw(sortedGroups)
    if (isCoreGameDataLoaded()) {
      sortedNotebookCache.set(cacheKey, result)
    }
    return result
  })

  return {
    rawNotebookGroups,
    notebookGroups,
  }
}
