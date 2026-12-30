import { defineStore } from 'pinia'
import { getItem, setItem } from './storage'
import StorageKeys from './keys'
import { fixUserConfig, packUserConfigForStorage, type UserConfigModel } from '@/types/config/user'
import { fixCloudConfig, type CloudConfigModel } from '@/types/config/cloud'
import { fixMainCache, type MainCacheModel } from '@/types/config/cache-main'
import { fixFuncConfig, packFuncConfigForStorage, type FuncConfigModel } from '@/types/config/func'
import { readPriceCacheFromIdb, writePriceCacheToIdb } from '@/utils/price-cache.idb'

type PersistBucket = 'user' | 'func' | 'cloud' | 'cache'

const PERSIST_DEBOUNCE_MS = 300
const persistTimers = new Map<PersistBucket, ReturnType<typeof setTimeout>>()
const pendingFlushers = new Map<PersistBucket, () => void>()
let unloadHookRegistered = false

const flushAllPendingPersists = () => {
  for (const [bucket, timer] of persistTimers.entries()) {
    clearTimeout(timer)
    persistTimers.delete(bucket)
  }
  const tasks = Array.from(pendingFlushers.values())
  pendingFlushers.clear()
  for (const run of tasks) {
    try {
      run()
    } catch (err) {
      console.error('[Store] 页面卸载前落盘失败:', err)
    }
  }
}

const ensureUnloadHook = () => {
  if (unloadHookRegistered || typeof window === 'undefined') return
  unloadHookRegistered = true
  window.addEventListener('beforeunload', flushAllPendingPersists)
  window.addEventListener('pagehide', flushAllPendingPersists)
}

const scheduleDebouncedPersist = (bucket: PersistBucket, task: () => void) => {
  ensureUnloadHook()
  pendingFlushers.set(bucket, task)
  const existing = persistTimers.get(bucket)
  if (existing !== undefined) {
    clearTimeout(existing)
  }
  const timer = setTimeout(() => {
    persistTimers.delete(bucket)
    const run = pendingFlushers.get(bucket)
    pendingFlushers.delete(bucket)
    if (run) {
      try {
        run()
      } catch (err) {
        console.error(`[Store] 持久化 ${bucket} 失败:`, err)
      }
    }
  }, PERSIST_DEBOUNCE_MS)
  persistTimers.set(bucket, timer)
}

const cancelPendingPersist = (bucket: PersistBucket) => {
  const existing = persistTimers.get(bucket)
  if (existing !== undefined) {
    clearTimeout(existing)
    persistTimers.delete(bucket)
  }
  pendingFlushers.delete(bucket)
}

const hasAnyKey = (obj?: Record<number, unknown>): boolean => {
  if (!obj || typeof obj !== 'object') return false
  for (const _k in obj) {
    return true
  }
  return false
}

let priceCacheReady = false
let priceCacheHydratePromise: Promise<void> | null = null
let pendingPriceCacheWrite = false
let hasLegacyLocalStoragePriceCache = false
let priceCacheEpoch = 0

/** 序列化 FuncConfig 供 localStorage 落盘：旧版价格缓存尚未完成 IDB 迁移前暂不剥离，避免提前丢失 */
const serializeFuncConfigForStorage = (config: FuncConfigModel): FuncConfigModel => {
  return hasLegacyLocalStoragePriceCache ? config : packFuncConfigForStorage(config)
}

export const useStore = defineStore('main', {
  state: () => {
    const initialFuncConfig = fixFuncConfig(getItem<FuncConfigModel>(StorageKeys.FuncConfig))
    hasLegacyLocalStoragePriceCache =
      hasAnyKey(initialFuncConfig.cache_item_prices) ||
      hasAnyKey(initialFuncConfig.cache_item_price_histories)
    return {
      userConfig: fixUserConfig(getItem<UserConfigModel>(StorageKeys.UserConfig)),
      funcConfig: initialFuncConfig,
      cloudConfig: fixCloudConfig(getItem<CloudConfigModel>(StorageKeys.CloudConfig)),
      mainCache: fixMainCache(getItem<MainCacheModel>(StorageKeys.MainCache)),
    }
  },
  actions: {
    setUserConfig(value: UserConfigModel) {
      cancelPendingPersist('user')
      this.userConfig = fixUserConfig(value)
      setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
    },
    reloadUserConfig() {
      cancelPendingPersist('user')
      this.userConfig = fixUserConfig(getItem<UserConfigModel>(StorageKeys.UserConfig))
    },
    updateUserConfig(immediate = false) {
      if (immediate) {
        cancelPendingPersist('user')
        setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
        return
      }
      // 原地修改后防抖落盘，避免高频操作反复同步序列化整个 userConfig
      scheduleDebouncedPersist('user', () => {
        setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
      })
    },
    setFuncConfig(value: FuncConfigModel) {
      cancelPendingPersist('func')
      const prevServer = this.funcConfig.universalis_server
      const prevPrices = this.funcConfig.cache_item_prices
      const prevHistories = this.funcConfig.cache_item_price_histories
      const nextConfig = fixFuncConfig(value)
      const serverChanged = nextConfig.universalis_server !== prevServer
      if (serverChanged) {
        // 切换物价服务器时作废旧水合任务并清空旧服务器价格与历史缓存，避免后续水合将旧区物价“复活”
        nextConfig.cache_item_prices = {}
        nextConfig.cache_item_price_histories = {}
        priceCacheEpoch += 1
        hasLegacyLocalStoragePriceCache = false
        priceCacheReady = true
        pendingPriceCacheWrite = false
        priceCacheHydratePromise = Promise.resolve()
      } else {
        // 未切换物价服务器时，合并保留内存中已有或更新的物价/历史缓存，防止旧快照覆盖新价格或清空缓存
        if (hasAnyKey(prevPrices)) {
          for (const idStr in prevPrices) {
            const id = Number(idStr)
            const prevEntry = prevPrices[id]
            const nextEntry = nextConfig.cache_item_prices[id]
            if (nextEntry === undefined || (prevEntry?.updateTime ?? 0) > (nextEntry?.updateTime ?? 0)) {
              nextConfig.cache_item_prices[id] = prevEntry
            }
          }
        }
        if (hasAnyKey(prevHistories)) {
          for (const idStr in prevHistories) {
            const id = Number(idStr)
            const prevEntry = prevHistories[id]
            const nextEntry = nextConfig.cache_item_price_histories[id]
            if (nextEntry === undefined || (prevEntry?.lastUploadTime ?? 0) > (nextEntry?.lastUploadTime ?? 0)) {
              nextConfig.cache_item_price_histories[id] = prevEntry
            }
          }
        }
      }
      this.funcConfig = nextConfig
      setItem(StorageKeys.FuncConfig, serializeFuncConfigForStorage(this.funcConfig))
      if (priceCacheReady) {
        void writePriceCacheToIdb(
          this.funcConfig.cache_item_prices,
          this.funcConfig.cache_item_price_histories,
        )
      } else {
        // 水合未完成前禁止直接写回空缓存，待水合合并后再统一落盘；若先前读取失败则触发重试
        pendingPriceCacheWrite = true
        if (!priceCacheHydratePromise) {
          void this.hydratePriceCache()
        }
      }
    },
    reloadFuncConfig() {
      cancelPendingPersist('func')
      const prevPrices = this.funcConfig.cache_item_prices
      const prevHistories = this.funcConfig.cache_item_price_histories
      const reloaded = fixFuncConfig(getItem<FuncConfigModel>(StorageKeys.FuncConfig))
      if (!hasAnyKey(reloaded.cache_item_prices) && hasAnyKey(prevPrices)) {
        reloaded.cache_item_prices = prevPrices
      }
      if (!hasAnyKey(reloaded.cache_item_price_histories) && hasAnyKey(prevHistories)) {
        reloaded.cache_item_price_histories = prevHistories
      }
      this.funcConfig = reloaded
    },
    updateFuncConfig() {
      // 原地修改后防抖落盘；价格缓存异步写入 IndexedDB，不再替换根引用触发全应用雪崩重算
      scheduleDebouncedPersist('func', () => {
        setItem(StorageKeys.FuncConfig, serializeFuncConfigForStorage(this.funcConfig))
        if (priceCacheReady) {
          void writePriceCacheToIdb(
            this.funcConfig.cache_item_prices,
            this.funcConfig.cache_item_price_histories,
          )
        } else {
          pendingPriceCacheWrite = true
          if (!priceCacheHydratePromise) {
            void this.hydratePriceCache()
          }
        }
      })
    },
    /** 启动时异步水合价格缓存，并自动将旧版 localStorage 中的价格缓存平滑迁移至 IndexedDB */
    hydratePriceCache() {
      if (priceCacheHydratePromise) return priceCacheHydratePromise

      priceCacheHydratePromise = (async () => {
        const startEpoch = priceCacheEpoch
        if (hasLegacyLocalStoragePriceCache) {
          // 仅在启动初始读取时 localStorage 确实存在旧版价格缓存才执行迁移，避免误将水合前新查价当成全量旧缓存
          const hadPendingBefore = pendingPriceCacheWrite
          pendingPriceCacheWrite = false
          const written = await writePriceCacheToIdb(
            this.funcConfig.cache_item_prices,
            this.funcConfig.cache_item_price_histories,
          )
          if (startEpoch !== priceCacheEpoch) return
          if (!written) {
            if (hadPendingBefore) pendingPriceCacheWrite = true
            // 迁移写入失败或环境不支持 IDB 时保留 localStorage 旧缓存，避免丢失数据；IDB 可用时允许后续重试
            if (typeof window !== 'undefined' && 'indexedDB' in window) {
              priceCacheHydratePromise = null
            }
            return
          }
          hasLegacyLocalStoragePriceCache = false
          setItem(StorageKeys.FuncConfig, packFuncConfigForStorage(this.funcConfig))
          priceCacheReady = true
          // 迁移在途期间若有新查价或配置写入，补刷一次最新内存缓存至 IDB
          if (pendingPriceCacheWrite) {
            pendingPriceCacheWrite = false
            void writePriceCacheToIdb(
              this.funcConfig.cache_item_prices,
              this.funcConfig.cache_item_price_histories,
            )
          }
          return
        }

        const readResult = await readPriceCacheFromIdb()
        if (startEpoch !== priceCacheEpoch) return
        if (!readResult.ok) {
          // 读取失败时不放开 IDB 写入，避免后续重试成功时用不完整内存覆盖旧缓存；若非环境不支持则允许后续重试水合
          if (!readResult.unavailable) {
            priceCacheHydratePromise = null
          }
          return
        }

        const cached = readResult.data
        // 合并 IDB 缓存时保留内存中已写入的新查价，避免旧缓存覆盖最新数据
        for (const idStr in cached.prices) {
          const id = Number(idStr)
          if (this.funcConfig.cache_item_prices[id] === undefined) {
            this.funcConfig.cache_item_prices[id] = cached.prices[id]
          }
        }
        for (const idStr in cached.histories) {
          const id = Number(idStr)
          if (this.funcConfig.cache_item_price_histories[id] === undefined) {
            this.funcConfig.cache_item_price_histories[id] = cached.histories[id]
          }
        }

        priceCacheReady = true
        if (pendingPriceCacheWrite) {
          pendingPriceCacheWrite = false
          void writePriceCacheToIdb(
            this.funcConfig.cache_item_prices,
            this.funcConfig.cache_item_price_histories,
          )
        }
      })()

      return priceCacheHydratePromise
    },
    setCloudConfig(value: CloudConfigModel) {
      cancelPendingPersist('cloud')
      this.cloudConfig = fixCloudConfig(value)
      setItem(StorageKeys.CloudConfig, this.cloudConfig)
    },
    reloadCloudConfig() {
      cancelPendingPersist('cloud')
      this.cloudConfig = fixCloudConfig(getItem<CloudConfigModel>(StorageKeys.CloudConfig))
    },
    updateCloudConfig() {
      scheduleDebouncedPersist('cloud', () => {
        setItem(StorageKeys.CloudConfig, this.cloudConfig)
      })
    },
    setMainCache(value: MainCacheModel) {
      cancelPendingPersist('cache')
      this.mainCache = fixMainCache(value)
      setItem(StorageKeys.MainCache, this.mainCache)
    },
    reloadMainCache() {
      cancelPendingPersist('cache')
      this.mainCache = fixMainCache(getItem<MainCacheModel>(StorageKeys.MainCache))
    },
    updateMainCache() {
      scheduleDebouncedPersist('cache', () => {
        setItem(StorageKeys.MainCache, this.mainCache)
      })
    },
  },
})
