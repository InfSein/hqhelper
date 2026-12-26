import { openDB, type IDBPDatabase } from 'idb'

const DB_NAME = 'hqhelperGameDataDB'
const DB_VERSION = 1
const STORE_NAME = 'dataStore'
const CORE_CACHE_KEY = 'core-v2'

export type ItemDescLang = "ja" | "en" | "zh"

interface CachedCorePayload {
  hash: string
  /** 紧凑物品元组数组的 JSON 字符串，避免 IDB 结构化克隆数万个对象 */
  itemsJson: string
  /** 紧凑配方元组数组的 JSON 字符串 */
  recipesJson: string
  /** 辅助表（gathering/tradeMap/gilShops）的 JSON 字符串 */
  auxJson: string
  updatedAt: number
}

interface CachedDescPayload {
  hash: string
  dataJson: string
  updatedAt: number
}

let dbPromise: Promise<IDBPDatabase> | null = null

/**
 * 判断当前是否适合启用游戏数据 IndexedDB 缓存。
 * 仅在纯 Web HTTP(S) 环境启用；Electron (file://) 与 Android 客户端直接读取本地资源，无需缓存。
 */
export const canUseGameDataIdbCache = (): boolean => {
  if (typeof window === 'undefined') return false
  if (window.electronAPI || window.androidAPI) return false
  if (!/^https?:$/.test(window.location.protocol)) return false
  return 'indexedDB' in window
}

const getDb = async (): Promise<IDBPDatabase> => {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      },
    }).catch((err) => {
      // 首次打开失败时清空缓存的 Promise，避免整个会话期间无法重试
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

/** 从 IndexedDB 读取核心游戏数据紧凑字符串缓存；哈希不匹配或异常时返回 null */
export const readCachedCoreData = async (
  expectedHash: string,
): Promise<{ itemsJson: string; recipesJson: string; auxJson: string } | null> => {
  if (!canUseGameDataIdbCache()) return null
  try {
    const db = await getDb()
    const payload = await db.get(STORE_NAME, CORE_CACHE_KEY) as CachedCorePayload | undefined
    if (
      !payload
      || payload.hash !== expectedHash
      || typeof payload.itemsJson !== 'string'
      || typeof payload.recipesJson !== 'string'
      || typeof payload.auxJson !== 'string'
    ) {
      return null
    }
    return {
      itemsJson: payload.itemsJson,
      recipesJson: payload.recipesJson,
      auxJson: payload.auxJson,
    }
  } catch (err) {
    console.warn('[GameDataIDB] 读取核心数据缓存失败，将回退网络加载:', err)
    return null
  }
}

/** 将紧凑核心游戏数据字符串异步写入 IndexedDB（规避巨型对象结构化克隆） */
export const writeCachedCoreData = async (
  hash: string,
  itemsJson: string,
  recipesJson: string,
  auxJson: string,
): Promise<void> => {
  if (!canUseGameDataIdbCache()) return
  try {
    const db = await getDb()
    const payload: CachedCorePayload = {
      hash,
      itemsJson,
      recipesJson,
      auxJson,
      updatedAt: Date.now(),
    }
    await db.put(STORE_NAME, payload, CORE_CACHE_KEY)
  } catch (err) {
    console.warn('[GameDataIDB] 写入核心数据缓存失败:', err)
  }
}

/** 从 IndexedDB 读取指定语言的物品描述缓存 */
export const readCachedItemDesc = async (
  lang: ItemDescLang,
  expectedHash: string,
): Promise<Record<number, string> | null> => {
  if (!canUseGameDataIdbCache()) return null
  try {
    const db = await getDb()
    const payload = await db.get(STORE_NAME, `desc-v2-${lang}`) as CachedDescPayload | undefined
    if (!payload || payload.hash !== expectedHash || typeof payload.dataJson !== 'string') {
      return null
    }
    return JSON.parse(payload.dataJson) as Record<number, string>
  } catch (err) {
    console.warn(`[GameDataIDB] 读取物品描述缓存 (${lang}) 失败:`, err)
    return null
  }
}

/** 将指定语言的物品描述以 JSON 字符串写入 IndexedDB */
export const writeCachedItemDesc = async (
  lang: ItemDescLang,
  hash: string,
  data: Record<number, string>,
): Promise<void> => {
  if (!canUseGameDataIdbCache()) return
  try {
    const db = await getDb()
    const payload: CachedDescPayload = {
      hash,
      dataJson: JSON.stringify(data),
      updatedAt: Date.now(),
    }
    await db.put(STORE_NAME, payload, `desc-v2-${lang}`)
  } catch (err) {
    console.warn(`[GameDataIDB] 写入物品描述缓存 (${lang}) 失败:`, err)
  }
}
