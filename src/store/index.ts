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

let priceCacheHydrated = false

export const useStore = defineStore('main', {
  state: () => ({
    userConfig: fixUserConfig(getItem<UserConfigModel>(StorageKeys.UserConfig)),
    funcConfig: fixFuncConfig(getItem<FuncConfigModel>(StorageKeys.FuncConfig)),
    cloudConfig: fixCloudConfig(getItem<CloudConfigModel>(StorageKeys.CloudConfig)),
    mainCache: fixMainCache(getItem<MainCacheModel>(StorageKeys.MainCache)),
  }),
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
    updateUserConfig() {
      // 原地修改后防抖落盘，避免高频操作反复同步序列化整个 userConfig
      scheduleDebouncedPersist('user', () => {
        setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
      })
    },
    setFuncConfig(value: FuncConfigModel) {
      cancelPendingPersist('func')
      this.funcConfig = fixFuncConfig(value)
      setItem(StorageKeys.FuncConfig, packFuncConfigForStorage(this.funcConfig))
      void writePriceCacheToIdb(
        this.funcConfig.cache_item_prices,
        this.funcConfig.cache_item_price_histories,
      )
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
        setItem(StorageKeys.FuncConfig, packFuncConfigForStorage(this.funcConfig))
        void writePriceCacheToIdb(
          this.funcConfig.cache_item_prices,
          this.funcConfig.cache_item_price_histories,
        )
      })
    },
    /** 启动时异步水合价格缓存，并自动将旧版 localStorage 中的价格缓存平滑迁移至 IndexedDB */
    async hydratePriceCache() {
      if (priceCacheHydrated) return
      priceCacheHydrated = true

      const hasLegacyPrices = hasAnyKey(this.funcConfig.cache_item_prices)
      const hasLegacyHistories = hasAnyKey(this.funcConfig.cache_item_price_histories)

      if (hasLegacyPrices || hasLegacyHistories) {
        // 旧版 localStorage 存在价格缓存：迁移至 IndexedDB 并清理 localStorage 中的冗余缓存
        await writePriceCacheToIdb(
          this.funcConfig.cache_item_prices,
          this.funcConfig.cache_item_price_histories,
        )
        setItem(StorageKeys.FuncConfig, packFuncConfigForStorage(this.funcConfig))
        return
      }

      const cached = await readPriceCacheFromIdb()
      if (!cached) return
      if (hasAnyKey(cached.prices)) {
        Object.assign(this.funcConfig.cache_item_prices, cached.prices)
      }
      if (hasAnyKey(cached.histories)) {
        Object.assign(this.funcConfig.cache_item_price_histories, cached.histories)
      }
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
