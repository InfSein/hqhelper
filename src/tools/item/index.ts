import { markRaw } from 'vue'
import type { ItemInfo } from '@/types/item'

import {
  XivUnpackedGatheringItems,
  XivUnpackedItems, type XivUnpackedItem,
  XivUnpackedPlaceNames,
  XivUnpackedRecipes,
  XivUnpackedTerritories,
  XivItemTypes,
  XivGatheringBonuses,
  XivUnpackedTradeMap,
  XivUnpackedGilShops,
  XivUnpackedCollectableSubmissions,
  XivUnpackedReduces,
} from '@/assets/data'
import {
  XivMaps,
  calculatePosVal,
  getNearestAetheryte,
} from '@/tools/game/map'
import { range } from '@/tools'
import { getImgCdnUrl } from '@/tools/game'
import { isCoreGameDataLoaded } from '@/assets/data/loader'

/**
 * 获取可以精选的道具映射表
 * key: 精选所得道具的 itemID, value: 精选来源的 itemID 数组
 */
const getReduceMap = () => {
  const map: Record<number, number[]> = {}
  Object.entries(XivUnpackedReduces).forEach(([k, v]) => {
    map[Number(k)] = v
  })
  return map
}

/**
 * 获取反转的精选映射表
 * key: 精选来源的 itemID, value: 精选所得道具的 itemID
 */
const getReduceMapReverted = () => {
  const map: Record<number, number> = {}
  Object.entries(XivUnpackedReduces).forEach(([k, v]) => {
    v.forEach(v2 => {
      map[v2] = Number(k)
    })
  })
  return map
}

const reduceMap = getReduceMap()
const revertedReduceMap = getReduceMapReverted()

let cachedMaterialItems: number[] | null = null
let cachedMaterialItemSet: ReadonlySet<number> | null = null
let cachedItemNameRevertMap: Map<string, number> | null = null
let cachedItemNameLowerRevertMap: Map<string, number> | null = null
const itemBaseCache = new Map<number, ItemInfo>()

/** 清理派生缓存（核心数据重载时调用） */
export const invalidateItemCaches = () => {
  cachedMaterialItems = null
  cachedMaterialItemSet = null
  cachedItemNameRevertMap = null
  cachedItemNameLowerRevertMap = null
  itemBaseCache.clear()
}

/**
 * 获取素材物品（模块级缓存，仅构建一次）
 * 素材物品指可以用来制作其他物品的道具
 */
export const getMaterialItems = (): number[] => {
  if (cachedMaterialItems) return cachedMaterialItems
  const idSet = new Set<number>(range(2, 19)) // 碎晶／水晶／晶簇
  for (const rid in XivUnpackedRecipes) {
    const mats = XivUnpackedRecipes[rid].materials
    for (let i = 0; i < mats.length; i += 2) {
      const matId = mats[i]
      if (matId > 0) idSet.add(matId)
    }
  }
  const sorted = Array.from(idSet).sort((a, b) => a - b)
  if (isCoreGameDataLoaded()) {
    cachedMaterialItems = sorted
    cachedMaterialItemSet = idSet
  }
  return sorted
}

/** 获取素材物品 ID 集合（O(1) 判断，模块级缓存） */
export const getMaterialItemSet = (): ReadonlySet<number> => {
  if (cachedMaterialItemSet) return cachedMaterialItemSet
  const list = getMaterialItems()
  if (cachedMaterialItemSet) return cachedMaterialItemSet
  return new Set(list)
}

/**
 * 获取物品名称映射表（模块级缓存）
 * @映射规则 `item_name` -> `item_id`
 * @注释 `item_name` 包括中英日文版本，道具出现重复时会覆盖
 */
export const getItemNameRevertMap = (): Map<string, number> => {
  if (cachedItemNameRevertMap) return cachedItemNameRevertMap
  const map = new Map<string, number>()
  for (const idStr in XivUnpackedItems) {
    const item = XivUnpackedItems[Number(idStr)]
    if (!item?.name) continue
    if (item.name[0]) map.set(item.name[0], item.id)
    if (item.name[1]) map.set(item.name[1], item.id)
    if (item.name[2]) map.set(item.name[2], item.id)
  }
  if (isCoreGameDataLoaded()) {
    cachedItemNameRevertMap = map
  }
  return map
}

/** 获取全小写物品名称映射表（用于大小写不敏感的 O(1) 名称解析） */
export const getItemNameLowerRevertMap = (): Map<string, number> => {
  if (cachedItemNameLowerRevertMap) return cachedItemNameLowerRevertMap
  const map = new Map<string, number>()
  for (const idStr in XivUnpackedItems) {
    const item = XivUnpackedItems[Number(idStr)]
    if (!item?.name) continue
    if (item.name[0]) map.set(item.name[0].toLowerCase(), item.id)
    if (item.name[1]) map.set(item.name[1].toLowerCase(), item.id)
    if (item.name[2]) map.set(item.name[2].toLowerCase(), item.id)
  }
  if (isCoreGameDataLoaded()) {
    cachedItemNameLowerRevertMap = map
  }
  return map
}

/**
 * 对给定物品数组进行排序
 * @param items 要排序的物品数组
 * @param by 排序方式
 *  - recipeOrder: 按照 `游戏内制作笔记` 的优先级进行排序
 *  - recipeOrderSearch: 按照 `游戏内制作笔记搜索` 的优先级进行排序 (ID升序)
 *  - itemId: 按照 `id` 进行升序排序
 * @returns 排序后的物品数组
 */
export const sortItems = (items: ItemInfo[], by: "recipeOrder" | "recipeOrderSearch" | "itemId") => {
  if (by === 'recipeOrder') {
    return items.sort((a, b) =>
      ((a.craftInfo?.craftLevel ?? 0) - (b.craftInfo?.craftLevel ?? 0)) ||
      ((a.craftInfo?.starCount ?? 0) - (b.craftInfo?.starCount ?? 0)) ||
      ((a.craftInfo?.rLv ?? 0) - (b.craftInfo?.rLv ?? 0)) ||
      ((a.craftInfo?.recipeOrder ?? 0) - (b.craftInfo?.recipeOrder ?? 0)) ||
      ((a.uiTypeOrder ?? 0) - (b.uiTypeOrder ?? 0)) ||
      ((a.sortOrder ?? 0) - (b.sortOrder ?? 0)) ||
      (a.id - b.id)
    )
  } else {
    return items.sort((a, b) => a.id - b.id)
  }
}


/** 构建单个物品的基础静态信息（内部函数，结果会被缓存复用） */
const buildItemBaseInfo = (itemID: number): ItemInfo => {
  // 直接读取只读静态表，避免每次深拷贝
  const rawItem = itemID ? XivUnpackedItems?.[itemID] : undefined
  let itemValid = true
  let _item: XivUnpackedItem

  if (itemID) {
    if (rawItem) {
      _item = rawItem
    } else {
      itemValid = false
      console.log('[开发提示] 此物品在items表中缺失:', itemID)
      _item = {
        id: itemID,
        icon: -1,
        name: ['', '', ''],
        uc: -1,
        rids: [], ilv: -1, sc: 0, so: 0, hqable: false, rarity: 0,
        tradable: false, collectable: false,
        elv: 0, bpm: [], aa: undefined,
        jobs: 0, p: '', apm: [],
      }
    }
  } else {
    _item = {
      id: 0,
      icon: -1,
      name: ['', '', ''],
      uc: -1,
      rids: [], ilv: -1, sc: 0, so: 0, hqable: false, rarity: 0,
      tradable: false, collectable: false,
      elv: 0, bpm: [], aa: undefined,
      jobs: 0, p: '', apm: [],
    }
  }

  // * 组装ItemInfo的基本参数
  const itemInfo = {
    id: itemID || _item.id,
    valid: itemValid,
    amount: 0,
  } as ItemInfo
  if (_item.name.length !== 3 || (_item.desc && _item.desc.length !== 3)) {
    console.error('[getItemInfo] 数据不符合规范:', _item)
    return markRaw(itemInfo)
  }
  itemInfo.sortOrder = _item.so
  itemInfo.itemLevel = _item.ilv
  itemInfo.equipLevel = _item.elv ?? 1
  itemInfo.name_ja = _item.name[0]
  itemInfo.name_en = _item.name[1]
  itemInfo.name_zh = _item.name[2]
  // 描述不再在此处调用 getItemDesc()，避免将全应用 computed 绑定到 itemDescsVersion；
  // 展示端（ItemPop）会自动回退按需读取 getItemDesc(id, lang)
  itemInfo.descJA = _item.desc?.[0] ?? ''
  itemInfo.descEN = _item.desc?.[1] ?? ''
  itemInfo.descZH = _item.desc?.[2] ?? ''
  itemInfo.classJobId = _item.jobs
  itemInfo.patch = _item.p || '???'
  itemInfo.hqable = _item.hqable
  itemInfo.tradable = _item.tradable && !_item.collectable
  itemInfo.collectable = _item.collectable

  // * 组装物品图标URL
  itemInfo.iconUrl = getImgCdnUrl(_item.icon)
  itemInfo.hqIconUrl = getImgCdnUrl(_item.icon, true)

  // * 尝试根据道具的UI类型ID获取类型名称和图标URL
  const typeMap = XivItemTypes
  const itemType : number = _item.uc
  if (typeMap?.[itemType]) {
    itemInfo.uiTypeId = itemType
    itemInfo.uiTypeOrder = typeMap[itemType].order[0] * 256 + typeMap[itemType].order[1]
    itemInfo.uiTypeNameJA = typeMap[itemType].name[0]
    itemInfo.uiTypeNameEN = typeMap[itemType].name[1]
    itemInfo.uiTypeNameZH = typeMap[itemType].name[2].replace(/（/, '(').replace(/）/, ')')
    itemInfo.uiTypeIconUrl = getImgCdnUrl(typeMap[itemType].icon)
  }

  // * 组装物品特殊属性
  itemInfo.attrsProvided = []
  if (_item.bpm?.length) {
    _item.bpm.forEach(sp => {
      const attr = []
      attr.push(sp[0])
      attr.push(sp[1])
      const hqAttr = (sp.length > 2 && _item.hqable) ? sp[1] + sp[2] : 0
      attr.push(hqAttr)
      itemInfo.attrsProvided.push(attr)
    })
  }
  if (_item.aa?.length) {
    const nqVal = _item.aa[0]
    const hqVal = (_item.aa.length > 1 && _item.hqable)
      ? Number((nqVal + _item.aa[1]).toFixed(2))
      : 0
    itemInfo.autoAttack = [nqVal, hqVal]
  }
  itemInfo.tempAttrsProvided = _item.apm

  // * 组装物品精选信息
  itemInfo.canReduceFrom = []
  if (reduceMap[itemID]) {
    itemInfo.canReduceFrom = reduceMap[itemID]
  }
  if ((revertedReduceMap[itemID])) {
    itemInfo.canReduceTo = revertedReduceMap[itemID]
  }

  // * 组装物品采集信息
  const gatherData = XivUnpackedGatheringItems[itemID]
  if (gatherData) {
    let gatherJob = 0
    let gntype_zh = '???', gntype_en = '???', gntype_ja = '???'
    switch (gatherData.type) {
      case 0: gatherJob = 16; gntype_zh = '矿脉'; gntype_en = 'mineral deposit'; gntype_ja = '採掘'; break
      case 1: gatherJob = 16; gntype_zh = '石场'; gntype_en = 'rocky outcrop'; gntype_ja = '砕岩'; break
      case 2: gatherJob = 17; gntype_zh = '良材'; gntype_en = 'mature tree'; gntype_ja = '伐採'; break
      case 3: gatherJob = 17; gntype_zh = '草场'; gntype_en = 'lush vegetation'; gntype_ja = '草刈'; break
      case 4: gatherJob = 18; gntype_zh = '刺鱼'; gntype_en = 'spearfishing'; gntype_ja = '刺突漁'; break
      case 5: gatherJob = 18; gntype_zh = '垂钓'; gntype_en = 'fishing'; gntype_ja = '釣り'; break
    }
    const nodeLevel = gatherData.pointLevel
    if (gatherData.type <= 3) { // 钓鱼的场地等级好像有点问题，先不显示
      gntype_zh = nodeLevel + '级' + '★'.repeat(gatherData.star) + gntype_zh
      gntype_en = 'Lv ' + nodeLevel + '★'.repeat(gatherData.star) + ' ' + gntype_en
      gntype_ja = 'レベル' + nodeLevel + '★'.repeat(gatherData.star) + gntype_ja
    }
    const territoryID = gatherData.territory
    if (territoryID && XivUnpackedTerritories[territoryID]) {
      const territoryData = XivUnpackedTerritories[territoryID]
      const placeID = territoryData[2]
      const gatherPlaceData = XivUnpackedPlaceNames[placeID]
      if (gatherPlaceData) {
        const posX = Number(gatherData!.coords!.x)
        const posY = Number(gatherData!.coords!.y)
        const posVal = calculatePosVal(posX, posY)
        itemInfo.gatherInfo = {
          jobId: gatherJob,
          level: gatherData.level,
          nodelevel: nodeLevel,
          star: gatherData.star,
          placeID: placeID,
          placeNameZH: gatherPlaceData[2],
          placeNameJA: gatherPlaceData[0],
          placeNameEN: gatherPlaceData[1],
          gntype_zh, gntype_en, gntype_ja,
          posX, posY, posVal,
          timeLimitInfo: [],
          timeLimitDescription: '',
          difficulty: [gatherData.difficulty[0], gatherData.difficulty[1]],
          requirement: gatherData.requirement,
          bonuses: gatherData.bonuses.map(bonus => {
            const [condi, condiVal, bonusId, bonusVal] = bonus
            const r = (s: string) => s.replace(/{val1}/g, bonusVal.toString())
            return {
              condition: {
                attribute: condi === 19 ? 10 : condi + 58,
                value: condiVal
              },
              bonus: {
                text_zh: r(XivGatheringBonuses[bonusId].text_zh),
                text_en: r(XivGatheringBonuses[bonusId].text_en),
                text_ja: r(XivGatheringBonuses[bonusId].text_ja),
              }
            }
          })
        };
        if (gatherData.folkloreBook) {
          itemInfo.gatherInfo.folkloreId = gatherData.folkloreBook
        }
        if (XivMaps[placeID]) {
          itemInfo.gatherInfo.recommAetheryte = getNearestAetheryte(XivMaps[placeID], itemInfo.gatherInfo.posX, itemInfo.gatherInfo.posY)
        }
        const timelimitdesc : string[] = [];
        [1,2,3].forEach(i => {
          if (gatherData?.popTime) {
            const index = i as 1|2|3
            const start = gatherData.popTime?.[`start${index}`]
            let end = gatherData.popTime?.[`end${index}`]
            if (end === '00:00') end = '24:00'
            if (start && end && start !== '--:--' && end !== '--:--') {
              itemInfo.gatherInfo.timeLimitInfo.push({ start, end })
              timelimitdesc.push(`${start.split(':')[0]}~${end.split(':')[0]}`)
            }
          }
        });
        if (timelimitdesc.length > 0) {
          itemInfo.gatherInfo.timeLimitDescription = 'ET ' + timelimitdesc.join('/')
        }
      }
    }
  }

  // * 组装物品配方
  itemInfo.craftRequires = []
  itemInfo.craftRequireCrystals = []
  if (_item.rids?.length) {
    const recipeID = _item.rids[0]
    const recipe = XivUnpackedRecipes[recipeID]
    if (recipe) {
      // console.log('item:', _item, '\nrecipe:', recipe, '\n')
      const items = recipe.materials
      if (items?.length % 2 === 0) {
        for (let ptr = 0; ptr < items.length; ptr += 2) {
          const requiredItemID = items[ptr]
          const requiredItemCount = items[ptr + 1]
          itemInfo.craftRequires.push({
            id: requiredItemID, count: requiredItemCount
          })
        }
      }

      const crystals = recipe.crystals
      if (crystals?.length % 2 === 0) {
        for (let ptr = 0; ptr < crystals.length; ptr += 2) {
          const requiredItemID = crystals[ptr]
          const requiredItemCount = crystals[ptr + 1]
          if (requiredItemID && requiredItemID !== -1) {
            itemInfo.craftRequireCrystals.push({
              id: requiredItemID, count: requiredItemCount
            })
          }
        }
      }

      itemInfo.craftInfo = {
        jobId: recipe.job + 8, // 解包配方的jobId是从0开始
        recipeId: recipeID,
        recipeOrder: recipe.num,
        craftLevel: recipe.clv,
        yields: recipe.yields,
        starCount: recipe.star,
        rLv: recipe.rlv,
        qsable: recipe.qsable,
        hqable: recipe.hqable,
        durability: recipe.sp?.[2],
        progress: recipe.sp?.[0],
        quality: recipe.sp?.[1],
        thresholds: {
          craftsmanship: recipe.thresholds[0],
          control: recipe.thresholds[1]
        },
        qsThresholds: {
          craftsmanship: recipe.thresholds[2],
          control: recipe.thresholds[3]
        },
        suggestedCraftsmanship: recipe.thresholds[4],
        masterRecipeId: recipe.srb
      }
    }
  }

  itemInfo.isCrystal = itemInfo.uiTypeId === 59
  itemInfo.isAethersand = itemInfo.name_en.endsWith('Aethersand')

  // * 处理物品是否为家具/庭具
  itemInfo.isFurnishing = itemType === 57 || (itemType >= 65 && itemType <= 80)

  // * 组装物品兑换信息
  itemInfo.tradeInfo = XivUnpackedTradeMap[itemInfo.id]

  // * 组装物品NPC商店购买信息与售价
  const gilShop = XivUnpackedGilShops[itemInfo.id]
  if (gilShop) {
    itemInfo.gilShopInfo = gilShop
  }

  // * 处理物品是钓鱼采集品的场合
  // 目前也没有数据，给个标识让人去饿猫鱼糕找吧！
  // 如果可以兑换，那一般不是钓鱼采集品(例如 [44174]ロイヤルロブスター)
  itemInfo.isFishingItem = !itemInfo.tradeInfo && itemType === 47

  // * 组装物品收藏品交易信息
  const csd = XivUnpackedCollectableSubmissions[itemInfo.id]
  if (csd) {
    itemInfo.collectInfo = {
      levelMin: csd.levels[0],
      levelMax: csd.levels[1],
      rewardScrip: csd.rewardScrip,
      rewards: [],
    }
    for (let i = 0; i < csd.rewards.length; i++) {
      const currReward = csd.rewards[i]
      const nextReward = csd.rewards[i + 1]
      itemInfo.collectInfo.rewards.push({
        collectabilityMin: currReward[0],
        collectabilityMax: nextReward?.[0] ? nextReward[0]-1 : undefined,
        scripAmount: currReward[1],
      })
    }
  }

  // * 组装完毕，标记 markRaw 避免 Vue 深层代理大型静态对象
  return markRaw(itemInfo)
}

/**
 * 获取只读缓存的基础物品信息（零分配，适用于不修改 amount 的高频只读场景）
 */
export const getItemBaseInfo = (item: `${number}` | number): ItemInfo => {
  const itemID = Number(item)
  if (!Number.isFinite(itemID)) {
    return buildItemBaseInfo(0)
  }
  const cached = itemBaseCache.get(itemID)
  if (cached) return cached
  const built = buildItemBaseInfo(itemID)
  if (isCoreGameDataLoaded() || itemID === 0) {
    itemBaseCache.set(itemID, built)
  }
  return built
}

/**
 * 获取道具信息（复用基础信息缓存，仅浅克隆顶层对象以安全承载独立 amount）
 * @param item 物品ID
 * @param amount 数量（可选，默认为 0）
 * @returns 处理后的道具信息
 */
export const getItemInfo = (item: `${number}` | number, amount = 0): ItemInfo => {
  const base = getItemBaseInfo(item)
  return markRaw({
    ...base,
    amount,
  })
}

/**
 * 将物品数量映射表转换为 ItemInfo 列表（过滤数量 <= 0 的项）
 * @param itemMap key: 道具 id, value: 数量
 */
export const item_map2list = (itemMap: Record<number, number>): ItemInfo[] => {
  const list: ItemInfo[] = []
  const hasLoadedItems = isCoreGameDataLoaded()
  for (const _id in itemMap) {
    const id = Number(_id)
    const amount = itemMap[id]
    if (amount > 0 && Number.isInteger(id) && id > 0) {
      if (hasLoadedItems && !XivUnpackedItems[id]) continue
      list.push(getItemInfo(id, amount))
    }
  }
  return list
}
