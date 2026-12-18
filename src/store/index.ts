import { defineStore } from 'pinia'
import { getItem, setItem } from './storage'
import StorageKeys from './keys'
import { fixUserConfig, packUserConfigForStorage, type UserConfigModel } from '@/types/config/user'
import { fixCloudConfig, type CloudConfigModel } from '@/types/config/cloud'
import { fixMainCache, type MainCacheModel } from '@/types/config/cache-main'
import { fixFuncConfig, type FuncConfigModel } from '@/types/config/func'

export const useStore = defineStore('main', {
  state: () => ({
    userConfig: fixUserConfig(getItem<UserConfigModel>(StorageKeys.UserConfig)),
    funcConfig: fixFuncConfig(getItem<FuncConfigModel>(StorageKeys.FuncConfig)),
    cloudConfig: fixCloudConfig(getItem<CloudConfigModel>(StorageKeys.CloudConfig)),
    mainCache: fixMainCache(getItem<MainCacheModel>(StorageKeys.MainCache)),
  }),
  actions: {
    setUserConfig(value: UserConfigModel) {
      this.userConfig = fixUserConfig(value)
      setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
    },
    reloadUserConfig() {
      this.userConfig = fixUserConfig(getItem<UserConfigModel>(StorageKeys.UserConfig))
    },
    updateUserConfig() {
      // 原地修改后直接持久化，避免替换整个 userConfig 引用触发全应用无关 computed 重算
      setItem(StorageKeys.UserConfig, packUserConfigForStorage(this.userConfig))
    },
    setFuncConfig(value: FuncConfigModel) {
      this.funcConfig = fixFuncConfig(value)
      setItem(StorageKeys.FuncConfig, this.funcConfig)
    },
    reloadFuncConfig() {
      this.funcConfig = fixFuncConfig(getItem<FuncConfigModel>(StorageKeys.FuncConfig))
    },
    updateFuncConfig() {
      this.funcConfig = fixFuncConfig(this.funcConfig)
      setItem(StorageKeys.FuncConfig, this.funcConfig)
    },
    setCloudConfig(value: CloudConfigModel) {
      this.cloudConfig = fixCloudConfig(value)
      setItem(StorageKeys.CloudConfig, this.cloudConfig)
    },
    reloadCloudConfig() {
      this.cloudConfig = fixCloudConfig(getItem<CloudConfigModel>(StorageKeys.CloudConfig))
    },
    updateCloudConfig() {
      this.cloudConfig = fixCloudConfig(this.cloudConfig)
      setItem(StorageKeys.CloudConfig, this.cloudConfig)
    },
    setMainCache(value: MainCacheModel) {
      this.mainCache = fixMainCache(value)
      setItem(StorageKeys.MainCache, this.mainCache)
    },
    reloadMainCache() {
      this.mainCache = fixMainCache(getItem<MainCacheModel>(StorageKeys.MainCache))
    },
    updateMainCache() {
      this.mainCache = fixMainCache(this.mainCache)
      setItem(StorageKeys.MainCache, this.mainCache)
    },
  }
})
