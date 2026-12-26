import {
  HqData,
  XivPatches,
  XivPatchVers,
  XivUnpackedGatheringItems,
  XivUnpackedItems,
  XivUnpackedRecipes,
  XivUnpackedReduces,
  type HqDataVer,
  type XivPatchVer,
} from '@/assets/data'
import { isCoreGameDataLoaded } from '@/assets/data/loader'
import { getItemInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'

export const getImgCdnUrl = (iconID: number, isHq = false) => {
  const CDN_ICON = 'https://icon.nbbjack.com/'
  const hq = isHq ? 'hq/' : ''
  const icon = iconID.toString().padStart(6, '0')
  return `${CDN_ICON}${icon.substring(0, 3)}000/${hq}${icon}.png`
}

/**
 * 判断核心物品数据库是否已完成异步加载（O(1)）
 */
export const isGameDataLoaded = () => {
  return isCoreGameDataLoaded()
}

/**
 * 判断物品 ID 在当前前端物品数据库中是否有效
 * 核心数据尚未加载时返回 true，避免误删历史缓存
 */
export const isValidItemId = (itemId: number): boolean => {
  if (!Number.isInteger(itemId) || itemId <= 0) return false
  if (!isGameDataLoaded()) return true
  return !!XivUnpackedItems[itemId]
}

/**
 * 判断版本号是否为当前支持的已实装版本
 */
export const isValidPatchVer = (patch?: string): patch is XivPatchVer => {
  if (!patch) return false
  const hasPatchMeta = XivPatches.some(p => p.v === patch && p.updated)
  const patchData = (HqData.patches as Record<string, HqDataVer | null>)[patch]
  return hasPatchMeta && !!patchData
}

/**
 * 获取当前首个已实装的游戏版本号
 */
export const getFirstAvailablePatch = (): XivPatchVer => {
  return XivPatches.find(p => p.updated)?.v ?? XivPatchVers[0]
}

/**
 * 获取当前最新的已实装游戏版本号
 */
export const getLatestAvailablePatch = (): XivPatchVer => {
  for (let i = XivPatches.length - 1; i >= 0; i--) {
    if (XivPatches[i].updated) {
      return XivPatches[i].v
    }
  }
  return XivPatchVers[XivPatchVers.length - 1]
}

/**
 * 获取版本装备数据（兼容任意历史或无效版本号，不存在时返回 null）
 */
export const getPatchData = (patch?: string): HqDataVer | null => {
  if (!patch) return null
  return (HqData.patches as Record<string, HqDataVer | null>)[patch] ?? null
}

/**
 * 根据版本装备数据与精选映射表，推导该版本所有配方用到的灵砂/精选产物 ID 列表
 */
export const getPatchAethersands = (patchData?: HqDataVer | null): number[] => {
  if (!patchData || !isGameDataLoaded()) return []

  const gearSlots = [
    patchData.mainHand,
    patchData.offHand,
    patchData.headAttire,
    patchData.bodyAttire,
    patchData.handsAttire,
    patchData.legsAttire,
    patchData.feetAttire,
    patchData.earrings,
    patchData.necklace,
    patchData.wrist,
    patchData.rings,
  ]
  const visited = new Set<number>()
  const analyzeMaterial = (itemId: number) => {
    if (!itemId || visited.has(itemId)) return
    visited.add(itemId)
    const item = XivUnpackedItems[itemId]
    if (!item?.rids?.length) return
    const recipe = XivUnpackedRecipes[item.rids[0]]
    if (!recipe) return
    for (let i = 0; i < recipe.materials.length; i += 2) {
      analyzeMaterial(recipe.materials[i])
    }
  }
  for (const slot of gearSlots) {
    for (const itemId of Object.values(slot)) {
      analyzeMaterial(itemId)
    }
  }

  return Object.keys(XivUnpackedReduces)
    .map(Number)
    .filter(id => visited.has(id))
    .sort((a, b) => a - b)
}

/**
 * 获取食药列表（按版本分组）
 */
export const getFtData = () => {
  const data = {} as Record<string, {
    count: number
    foods: ItemInfo[]
    tincs: ItemInfo[]
  }>

  const dealItem = (itemID: number, key: "foods" | "tincs") => {
    if (!isValidItemId(itemID)) return
    const itemInfo = getItemInfo(itemID)
    if (!itemInfo.valid) return
    const p = itemInfo.patch
    if (!data[p]) {
      data[p] = {
        count: 0,
        foods: [],
        tincs: [],
      }
    }
    if (data[p][key].map(food => food.id).includes(itemID)) return // 去重
    data[p][key].push(itemInfo)
    data[p].count++
  }

  HqData.meals?.forEach(itemID => {
    dealItem(itemID, 'foods')
  })
  HqData.medicines?.forEach(itemID => {
    dealItem(itemID, 'tincs')
  })
  return data
}

/**
 * 获取限时采集物品（按版本/装等分组）
 */
export const getLimitedGatherings = () => {
  const map = {} as Record<string, ItemInfo[]>

  for (const itemID in XivUnpackedGatheringItems) {
    const id = Number(itemID)
    if (XivUnpackedGatheringItems[id].popTime) {
      if (!XivUnpackedItems[id]) continue
      const itemInfo = getItemInfo(id)
      if (!itemInfo?.gatherInfo?.timeLimitInfo) continue

      const itemPatch = itemInfo.patch
      let key = ''
      if (!itemPatch.startsWith('8.')) {
        let expansion = itemPatch.split('.')[0]
        if (expansion === '1') expansion = '2'
        key = `${expansion}.x`
      } else {
        const itemLevel = itemInfo.itemLevel <= 820 ? '~820' : itemInfo.itemLevel
        key = `${itemInfo.patch}-${itemLevel}`
      }

      if (!map[key]) map[key] = []
      map[key].push(itemInfo)
    }
  }
  return map
}
