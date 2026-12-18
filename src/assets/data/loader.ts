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
  type XivUnpackedItem,
  type XivUnpackedRecipe,
} from '@/assets/data'
import {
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

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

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

/**
 * 初始化核心游戏数据（items + recipes）。
 * 幂等调用：Web 端优先尝试命中 IndexedDB 缓存，未命中时并发拉取所有分片后异步落盘。
 */
export const initGameData = (
  onProgress?: (loaded: number, total: number) => void,
): Promise<void> => {
  if (coreInitPromise) return coreInitPromise

  const total = coreShards.length || 1

  coreInitPromise = (async () => {
    const cached = await readCachedCoreData(coreHash)
    if (cached) {
      Object.assign(XivUnpackedItems, cached.items)
      Object.assign(XivUnpackedRecipes, cached.recipes)
      onProgress?.(total, total)
      return
    }

    let loaded = 0
    const results = await Promise.all(
      coreShards.map(async shard => {
        const data = await importShardWithRetry<Record<number, XivUnpackedItem | XivUnpackedRecipe>>(
          shard.fileName,
          shard.devLoad,
        )
        loaded += 1
        onProgress?.(loaded, total)
        return { key: shard.key, data }
      }),
    )

    for (const res of results) {
      if (res.key === 'items') {
        Object.assign(XivUnpackedItems, res.data as Record<number, XivUnpackedItem>)
      } else {
        Object.assign(XivUnpackedRecipes, res.data as Record<number, XivUnpackedRecipe>)
      }
    }

    // 后台写入 IndexedDB，不阻塞首屏渲染
    void writeCachedCoreData(coreHash, XivUnpackedItems, XivUnpackedRecipes)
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
