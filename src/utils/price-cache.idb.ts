import { openDB, type IDBPDatabase } from 'idb'
import type { ApiPriceHistoryInfo } from '@/types/api/universalis'
import type { ItemPriceInfo } from '@/types/item/price'

const DB_NAME = 'hqhelperPriceCacheDB'
const DB_VERSION = 1
const STORE_NAME = 'priceStore'
const KEY_PRICES = 'item_prices'
const KEY_HISTORIES = 'item_price_histories'

let dbPromise: Promise<IDBPDatabase> | null = null

const canUseIdb = (): boolean => {
  return typeof window !== 'undefined' && 'indexedDB' in window
}

const getDb = (): Promise<IDBPDatabase> => {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      },
    }).catch((err) => {
      // 打开失败时清空缓存的 Promise，避免整个会话期间无法重试
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

/** 剥离响应式代理，确保对象可安全写入 IndexedDB */
const toPlainJson = <T>(val: T): T => {
  return JSON.parse(JSON.stringify(val)) as T
}

export interface PersistedPriceCache {
  prices: Record<number, ItemPriceInfo>
  histories: Record<number, ApiPriceHistoryInfo>
}

export type ReadPriceCacheResult =
  | { ok: true; data: PersistedPriceCache }
  | { ok: false; unavailable?: boolean }

/** 从 IndexedDB 读取物品价格与历史缓存（区分“无缓存”与“读取失败”） */
export const readPriceCacheFromIdb = async (): Promise<ReadPriceCacheResult> => {
  if (!canUseIdb()) return { ok: false, unavailable: true }
  try {
    const db = await getDb()
    const [prices, histories] = await Promise.all([
      db.get(STORE_NAME, KEY_PRICES) as Promise<Record<number, ItemPriceInfo> | undefined>,
      db.get(STORE_NAME, KEY_HISTORIES) as Promise<Record<number, ApiPriceHistoryInfo> | undefined>,
    ])
    return {
      ok: true,
      data: {
        prices: prices && typeof prices === 'object' ? prices : {},
        histories: histories && typeof histories === 'object' ? histories : {},
      },
    }
  } catch (err) {
    console.warn('[PriceCacheIDB] 读取价格缓存失败:', err)
    return { ok: false }
  }
}

/** 将物品价格与历史缓存异步写入 IndexedDB（不占用 localStorage 5MB 配额），返回是否写入成功 */
export const writePriceCacheToIdb = async (
  prices: Record<number, ItemPriceInfo>,
  histories: Record<number, ApiPriceHistoryInfo>,
): Promise<boolean> => {
  if (!canUseIdb()) return false
  try {
    const db = await getDb()
    const tx = db.transaction(STORE_NAME, 'readwrite')
    await Promise.all([
      tx.store.put(toPlainJson(prices), KEY_PRICES),
      tx.store.put(toPlainJson(histories), KEY_HISTORIES),
      tx.done,
    ])
    return true
  } catch (err) {
    console.warn('[PriceCacheIDB] 写入价格缓存失败:', err)
    return false
  }
}
