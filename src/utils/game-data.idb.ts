import { openDB, type IDBPDatabase } from 'idb'
import type { XivUnpackedItem, XivUnpackedRecipe } from '@/assets/data'

const DB_NAME = 'hqhelperGameDataDB'
const DB_VERSION = 1
const STORE_NAME = 'dataStore'
const CORE_CACHE_KEY = 'core'

export type ItemDescLang = "ja" | "en" | "zh"

interface CachedCorePayload {
  hash: string
  items: Record<number, XivUnpackedItem>
  recipes: Record<number, XivUnpackedRecipe>
  updatedAt: number
}

interface CachedDescPayload {
  hash: string
  data: Record<number, string>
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
    })
  }
  return dbPromise
}

/** 从 IndexedDB 读取核心游戏数据缓存；哈希不匹配或异常时返回 null */
export const readCachedCoreData = async (
  expectedHash: string,
): Promise<{ items: Record<number, XivUnpackedItem>, recipes: Record<number, XivUnpackedRecipe> } | null> => {
  if (!canUseGameDataIdbCache()) return null
  try {
    const db = await getDb()
    const payload = await db.get(STORE_NAME, CORE_CACHE_KEY) as CachedCorePayload | undefined
    if (!payload || payload.hash !== expectedHash || !payload.items || !payload.recipes) {
      return null
    }
    return {
      items: payload.items,
      recipes: payload.recipes,
    }
  } catch (err) {
    console.warn('[GameDataIDB] 读取核心数据缓存失败，将回退网络加载:', err)
    return null
  }
}

/** 将核心游戏数据写入 IndexedDB（覆盖旧版本） */
export const writeCachedCoreData = async (
  hash: string,
  items: Record<number, XivUnpackedItem>,
  recipes: Record<number, XivUnpackedRecipe>,
): Promise<void> => {
  if (!canUseGameDataIdbCache()) return
  try {
    const db = await getDb()
    const payload: CachedCorePayload = {
      hash,
      items,
      recipes,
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
    const payload = await db.get(STORE_NAME, `desc-${lang}`) as CachedDescPayload | undefined
    if (!payload || payload.hash !== expectedHash || !payload.data) {
      return null
    }
    return payload.data
  } catch (err) {
    console.warn(`[GameDataIDB] 读取物品描述缓存 (${lang}) 失败:`, err)
    return null
  }
}

/** 将指定语言的物品描述写入 IndexedDB（覆盖旧版本） */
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
      data,
      updatedAt: Date.now(),
    }
    await db.put(STORE_NAME, payload, `desc-${lang}`)
  } catch (err) {
    console.warn(`[GameDataIDB] 写入物品描述缓存 (${lang}) 失败:`, err)
  }
}
