import { ref } from 'vue'
import {
  isDev,
  coreHash,
  descHash,
  coreShards,
  descLoaders,
} from 'virtual:game-data-manifest'
import {
  XivUnpackedItems,
  XivUnpackedRecipes,
  XivUnpackedGatheringItems,
  XivUnpackedTradeMap,
  XivUnpackedGilShops,
  type XivUnpackedItem,
  type XivUnpackedRecipe,
  type XivUnpackedGatheringItem,
  type ItemTradeInfo,
  type ItemGilShopInfo,
} from '@/assets/data'
import {
  canUseGameDataIdbCache,
  readCachedCoreData,
  writeCachedCoreData,
  readCachedItemDesc,
  writeCachedItemDesc,
  type ItemDescLang,
} from '@/utils/game-data.idb'

export type { ItemDescLang }

const DESC_LANG_INDEX: Record<ItemDescLang, number> = {
  ja: 0,
  en: 1,
  zh: 2,
}

const EMPTY_NUM_ARR: number[] = []
const EMPTY_NUM2_ARR: number[][] = []
const EMPTY_ANY2_ARR: any[][] = []

interface AuxShardPayload {
  gathering: Record<number, XivUnpackedGatheringItem>
  tradeMap: Record<number, ItemTradeInfo>
  gilShops: Record<number, ItemGilShopInfo>
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** 将紧凑物品元组数组原地水合到 XivUnpackedItems */
const hydrateCompactItems = (tuples: any[][]) => {
  for (let i = 0; i < tuples.length; i++) {
    const t = tuples[i]
    const id = t[0] as number
    const flags = t[9] as number
    const item: XivUnpackedItem = {
      id,
      name: t[1],
      icon: t[2],
      ilv: t[3],
      elv: t[4],
      uc: t[5],
      sc: t[6],
      so: t[7],
      jobs: t[8],
      hqable: (flags & 1) !== 0,
      tradable: (flags & 2) !== 0,
      collectable: (flags & 4) !== 0,
      rarity: t[10],
      p: t[11],
      rids: (t[12] || EMPTY_NUM_ARR) as number[],
      bpm: (t[13] || EMPTY_NUM2_ARR) as number[][],
      apm: (t[14] || EMPTY_ANY2_ARR) as any[][],
    }
    if (t[15]) {
      item.aa = t[15] as number[]
    }
    if (t[16]) {
      Object.assign(item, t[16])
    }
    XivUnpackedItems[id] = item
  }
}

/** 将紧凑配方元组数组原地水合到 XivUnpackedRecipes */
const hydrateCompactRecipes = (tuples: any[][]) => {
  for (let i = 0; i < tuples.length; i++) {
    const t = tuples[i]
    const id = t[0] as number
    const flags = t[9] as number
    const recipe: XivUnpackedRecipe = {
      id,
      num: t[1],
      clv: t[2],
      star: t[3],
      target: t[4],
      rlv: t[5],
      job: t[6],
      yields: t[7],
      sp: t[8],
      qsable: (flags & 1) !== 0,
      hqable: (flags & 2) !== 0,
      thresholds: t[10],
      srb: t[11],
      materials: t[12],
      crystals: t[13],
    }
    if (t[14]) {
      Object.assign(recipe, t[14])
    }
    XivUnpackedRecipes[id] = recipe
  }
}

/** 将辅助分片数据写入对应的解包映射表 */
const hydrateAuxData = (aux: AuxShardPayload) => {
  if (aux.gathering) Object.assign(XivUnpackedGatheringItems, aux.gathering)
  if (aux.tradeMap) Object.assign(XivUnpackedTradeMap, aux.tradeMap)
  if (aux.gilShops) Object.assign(XivUnpackedGilShops, aux.gilShops)
}

/**
 * 加载单个静态 ES Module 分片，带自动重试机制。
 * 重试时附加查询参数以绕过浏览器对失败 ES Module 的负缓存。
 */
const importShardWithRetry = async <T>(
  fileName: string,
  devLoad?: () => Promise<{ default: T }>,
  maxRetries = 3,
): Promise<T> => {
  if (isDev && devLoad) {
    const mod = await devLoad()
    return mod.default
  }

  const baseUrl = new URL('./' + fileName, import.meta.url).href
  let lastError: unknown

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const targetUrl = attempt === 0
        ? baseUrl
        : `${baseUrl}?r=${attempt}&t=${Date.now()}`
      const mod = await import(/* @vite-ignore */ targetUrl) as { default: T }
      return mod.default
    } catch (err) {
      lastError = err
      console.warn(`[GameDataLoader] 分片 ${fileName} 加载失败 (第 ${attempt + 1} 次):`, err)
      if (attempt < maxRetries) {
        await sleep(1000 * (attempt + 1))
      }
    }
  }

  throw new Error(
    `[GameDataLoader] 分片 ${fileName} 多次重试后仍加载失败: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
  )
}

let coreInitPromise: Promise<void> | null = null
let coreDataLoaded = false

/** O(1) 判断核心游戏数据（items + recipes + aux）是否已完成加载 */
export const isCoreGameDataLoaded = (): boolean => coreDataLoaded

/** 内部标记核心数据加载状态 */
export const markCoreGameDataLoaded = (loaded = true): void => {
  coreDataLoaded = loaded
}

/**
 * 初始化核心游戏数据（items + recipes + gathering/trade/gilShops）。
 * 幂等调用：Web 端优先命中 IndexedDB 紧凑字符串缓存，未命中时并发拉取所有分片并在空闲时异步落盘。
 */
export const initGameData = (
  onProgress?: (loaded: number, total: number) => void,
): Promise<void> => {
  if (coreInitPromise) return coreInitPromise

  const total = coreShards.length || 1

  coreInitPromise = (async () => {
    const cached = await readCachedCoreData(coreHash)
    if (cached) {
      try {
        // 先全部解析并校验基础结构，全部通过后再原地水合全局表，避免半水合或空表污染
        const parsedItems = JSON.parse(cached.itemsJson)
        const parsedRecipes = JSON.parse(cached.recipesJson)
        const parsedAux = JSON.parse(cached.auxJson)
        if (
          !Array.isArray(parsedItems) || parsedItems.length === 0
          || !Array.isArray(parsedRecipes) || parsedRecipes.length === 0
          || !parsedAux || typeof parsedAux !== 'object' || Array.isArray(parsedAux)
        ) {
          throw new Error('Cached core data structure is invalid')
        }
        hydrateCompactItems(parsedItems as any[][])
        hydrateCompactRecipes(parsedRecipes as any[][])
        hydrateAuxData(parsedAux as AuxShardPayload)
        coreDataLoaded = true
        onProgress?.(total, total)
        return
      } catch (err) {
        // 本地缓存 JSON 损坏时自动回退至网络分片加载并覆写修复缓存
        console.warn('[GameDataLoader] 解析本地核心数据缓存失败，回退至网络加载:', err)
      }
    }

    let loaded = 0
    const results = await Promise.all(
      coreShards.map(async shard => {
        const data = await importShardWithRetry<any>(
          shard.fileName,
          shard.devLoad,
        )
        loaded += 1
        onProgress?.(loaded, total)
        return { key: shard.key, data }
      }),
    )

    const allItemTuples: any[][] = []
    const allRecipeTuples: any[][] = []
    let auxPayload: AuxShardPayload = { gathering: {}, tradeMap: {}, gilShops: {} }

    for (const res of results) {
      if (res.key === 'items') {
        const chunk = res.data as any[][]
        hydrateCompactItems(chunk)
        for (let i = 0; i < chunk.length; i++) allItemTuples.push(chunk[i])
      } else if (res.key === 'recipes') {
        const chunk = res.data as any[][]
        hydrateCompactRecipes(chunk)
        for (let i = 0; i < chunk.length; i++) allRecipeTuples.push(chunk[i])
      } else if (res.key === 'aux') {
        auxPayload = res.data as AuxShardPayload
        hydrateAuxData(auxPayload)
      }
    }
    coreDataLoaded = true

    // 空闲时再将紧凑字符串写入 IndexedDB，绝不阻塞首屏交互帧
    if (canUseGameDataIdbCache()) {
      const persistTask = () => {
        void writeCachedCoreData(
          coreHash,
          JSON.stringify(allItemTuples),
          JSON.stringify(allRecipeTuples),
          JSON.stringify(auxPayload),
        )
      }
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        window.requestIdleCallback(persistTask, { timeout: 3000 })
      } else {
        setTimeout(persistTask, 1500)
      }
    }
  })().catch(err => {
    coreInitPromise = null
    throw err
  })

  return coreInitPromise
}

// #region 物品描述按语言懒加载

const itemDescCache: Partial<Record<ItemDescLang, Record<number, string>>> = {}
const itemDescPending = new Map<ItemDescLang, Promise<void>>()

/** 物品描述版本号，用于在懒加载完成后自动触发依赖组件的响应式重渲染 */
export const itemDescsVersion = ref(0)

/** 确保指定语言的物品描述分片已加载（带并发去重和 IndexedDB 缓存） */
export const ensureItemDescLoaded = (lang: ItemDescLang): Promise<void> => {
  if (itemDescCache[lang]) return Promise.resolve()

  const pending = itemDescPending.get(lang)
  if (pending) return pending

  const loaderInfo = descLoaders[lang]
  if (!loaderInfo) {
    return Promise.resolve()
  }

  const task = (async () => {
    try {
      const cached = await readCachedItemDesc(lang, descHash)
      if (cached) {
        itemDescCache[lang] = cached
        itemDescsVersion.value += 1
        return
      }

      const data = await importShardWithRetry<Record<number, string>>(
        loaderInfo.fileName,
        loaderInfo.devLoad,
      )
      itemDescCache[lang] = data
      itemDescsVersion.value += 1
      void writeCachedItemDesc(lang, descHash, data)
    } catch (err) {
      console.error(`[GameDataLoader] 加载物品描述 (${lang}) 失败:`, err)
      throw err
    } finally {
      itemDescPending.delete(lang)
    }
  })()

  itemDescPending.set(lang, task)
  return task
}

/** 读取指定物品在对应语言下的描述（建立对 itemDescsVersion 的响应式追踪） */
export const getItemDesc = (itemId: number, lang: ItemDescLang): string => {
  void itemDescsVersion.value
  const loaded = itemDescCache[lang]?.[itemId]
  if (loaded !== undefined) return loaded
  return XivUnpackedItems[itemId]?.desc?.[DESC_LANG_INDEX[lang]] ?? ''
}

// #endregion
