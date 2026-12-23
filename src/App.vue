<script setup lang="ts">
import {
  type GlobalThemeOverrides,
  darkTheme, dateEnUS, dateJaJP, dateZhCN, enUS, jaJP, lightTheme, zhCN,
} from 'naive-ui'
import Dialog from "@/components/app/Dialog.vue"
import AppHeader from './components/app/AppHeader.vue'
import AppTopActions from './components/app/AppTopActions.vue'
import AutoUpdateNotifier from './components/app/AutoUpdateNotifier.vue'
import AppLoadingBridge from './components/app/AppLoadingBridge.vue'
import RouteLoadingView from './components/app/RouteLoadingView.vue'
import GlobalItemContextMenu from './components/item/GlobalItemContextMenu.vue'
import { useStore } from '@/store/index'
import { useLocale } from './locales'
import { ensureItemDescLoaded } from '@/assets/data/loader'
import { useAppMode } from '@/composables/useAppMode'
import useConfig from '@/composables/useConfig'
import { useAppModals } from '@/composables/useAppModals'
import { useLazyMount } from '@/composables/useLazyMount'
import { useRouteLoading } from '@/composables/useRouteLoading'
import { registerDialogProvider } from '@/composables/useDialog'
import { useResponsive } from '@/composables/useResponsive'
import { useElectronSync } from '@/composables/electron-sync'
import AppStatus from './constants/app'
import { deepCopy, getAppBackground, sleep } from './tools'
import { buildAppFontFamily } from './tools/preferences'
import { fixFuncConfig, type FuncConfigModel } from './types/config/func'
import { fixUserConfig, type UserConfigModel } from './types/config/user'
import { fixCloudConfig, type CloudConfigModel } from './types/config/cloud'
import { fixMainCache, type MainCacheModel } from './types/config/cache-main'
import { useInventoryPluginAutoConnect } from '@/composables/useInventoryPlugin.ts'
import { useNbbCloud } from '@/composables/useNbbCloud'

const ModalCopyAsMacro = defineAsyncComponent(() => import('@/components/modals/ModalCopyAsMacro.vue'))
const ModalJoinInWorkflow = defineAsyncComponent(() => import('@/components/modals/ModalJoinInWorkflow.vue'))
const ModalCheckUpdates = defineAsyncComponent(() => import('@/components/modals/ModalCheckUpdates.vue'))
const ModalLogin = defineAsyncComponent(() => import('@/components/modals/ModalLogin.vue'))
const ModalCloudSync = defineAsyncComponent(() => import('@/components/modals/ModalCloudSync.vue'))
const ModalFestivalEgg = defineAsyncComponent(() => import('@/components/modals/ModalFestivalEgg.vue'))
const ModalItemPriceDetail = defineAsyncComponent(() => import('@/components/modals/ModalItemPriceDetail.vue'))
const ModalGearOverview = defineAsyncComponent(() => import('@/components/modals/ModalGearOverview.vue'))
const ModalMatchedMacros = defineAsyncComponent(() => import('@/components/modals/ModalMatchedMacros.vue'))
const ModalFeedback = defineAsyncComponent(() => import('@/components/modals/ModalFeedback.vue'))
const ModalFeedbackHistory = defineAsyncComponent(() => import('@/components/modals/ModalFeedbackHistory.vue'))
const ModalPreferences = defineAsyncComponent(() => import('@/components/modals/ModalPreferences.vue'))

const store = useStore()
const { t, setLocale } = useLocale()
const { theme, itemLanguage } = useConfig()
const { isMobile, layoutMode, isTouchDevice } = useResponsive()
const { appMode } = useAppMode()
const { isRouteLoading } = useRouteLoading()
const { emitSync, onSync } = useElectronSync()
const { updateUserInfoExt } = useNbbCloud()
useInventoryPluginAutoConnect()
const {
  showCopyMacroModal, macroMapValue,
  showModalJoinInWorkflow, itemsToJoinInWorkflow,
  showCheckUpdatesModal,
  showModalLogin, loginAction,
  showModalCloudSync,
  showModalItemPriceDetail, modalItemPriceDetailItems,
  showModalGearOverview, modalGearOverviewData,
  showModalMatchedMacros, modalMatchedMacrosData,
  showModalFeedback,
  showModalFeedbackHistory,
  showModalPreferences, modalPreferencesOptions,
} = useAppModals()

// 所有全局异步弹窗在首次打开前均不挂载，避免首屏提前下载图表/表单等大体积 chunk
const mountedCopyMacroModal = useLazyMount(showCopyMacroModal)
const mountedJoinInWorkflowModal = useLazyMount(showModalJoinInWorkflow)
const mountedCheckUpdatesModal = useLazyMount(showCheckUpdatesModal)
const mountedLoginModal = useLazyMount(showModalLogin)
const mountedCloudSyncModal = useLazyMount(showModalCloudSync)
const mountedItemPriceDetailModal = useLazyMount(showModalItemPriceDetail)
const mountedGearOverviewModal = useLazyMount(showModalGearOverview)
const mountedMatchedMacrosModal = useLazyMount(showModalMatchedMacros)
const mountedFeedbackModal = useLazyMount(showModalFeedback)
const mountedFeedbackHistoryModal = useLazyMount(showModalFeedbackHistory)
const mountedPreferencesModal = useLazyMount(showModalPreferences)

const locale = computed(() => {
  return store.userConfig?.language_ui ?? 'zh'
})
setLocale(locale.value)
watch(locale, (newVal) => {
  setLocale(newVal)
  if (store.cloudConfig.nbb_account_token) {
    updateUserInfoExt()
  }
})

watch(theme, () => {
  console.log('theme changed:', theme.value)
  const isDarkMode = theme.value !== 'light'
  if (window.electronAPI?.updateTitleBarTheme) {
    window.electronAPI.updateTitleBarTheme(isDarkMode)
  }
}, { immediate: true })
const naiveUiTheme = computed(() => {
  return theme.value === 'light' ? lightTheme : darkTheme
})
const naiveUiLocale = computed(() => {
  switch (locale.value) {
    case 'en': return enUS
    case 'ja': return jaJP
    default: return zhCN
  }
})
const naiveUiDateLocale = computed(() => {
  switch (locale.value) {
    case 'en': return dateEnUS
    case 'ja': return dateJaJP
    default: return dateZhCN
  }
})
const naiveUiMessagePlacement = computed(() => {
  return isMobile.value ? 'bottom' : 'top'
})

const handleAppUpdate = (
  _userConfig: UserConfigModel | undefined,
  _funcConfig: FuncConfigModel | undefined,
  _cloudConfig: CloudConfigModel | undefined,
  _mainCache: MainCacheModel | undefined
) => {
  // Update store
  store.userConfig = fixUserConfig(_userConfig)
  store.updateUserConfig()
  store.funcConfig = fixFuncConfig(_funcConfig)
  store.updateFuncConfig()
  store.cloudConfig = fixCloudConfig(_cloudConfig)
  store.updateCloudConfig()
  store.mainCache = fixMainCache(_mainCache)
  store.updateMainCache()
  // Update i18n
  setLocale(locale.value)
  // Update vue
  const instance = getCurrentInstance()
  instance?.proxy?.$forceUpdate()
  // Load app background
  getAppBackground(store.userConfig.custom_background).then(val => appBg.value = val)
}
const appForceUpdate = () => {
  // update app
  handleAppUpdate(
    store.userConfig,
    store.funcConfig,
    store.cloudConfig,
    store.mainCache
  )
  // 仅在 Electron 多窗口环境下同步完整配置，避免 Web 端白白深拷贝 4 个 Store
  if (window.electronAPI) {
    emitSync('update-setting', deepCopy({
      userConfig: store.userConfig,
      funcConfig: store.funcConfig,
      cloudConfig: store.cloudConfig,
      mainCache: store.mainCache,
    }))
  }
}
provide('appForceUpdate', appForceUpdate)
onSync('update-setting', (value) => {
  const {
    userConfig: _userConfig, funcConfig: _funcConfig, cloudConfig: _cloudConfig, mainCache: _mainCache
  } = value
  handleAppUpdate(_userConfig, _funcConfig, _cloudConfig, _mainCache)
})

const appClass = computed(() => {
  const classes = [
    'lang-' + locale.value,
    'theme-' + theme.value,
    'app-' + (isMobile.value ? 'mobile' : 'desktop'),
    'bp-' + layoutMode.value,
    isTouchDevice.value ? 'input-touch' : 'input-mouse',
    window.electronAPI ? 'env-electron' : 'env-web',
    appMode.value === 'overlay' ? 'env-overlay' : ''
  ]
  return classes.filter(Boolean).join(' ')
})
const appStyle = computed(() => {
  const fontSize = store.userConfig.custom_font_size || '14px'
  const styles = [
    appMode.value === 'overlay' ? '' : '--app-bg: ' + appBg.value,
    `--app-font-size: ${fontSize}`,
  ]
  return styles.filter(Boolean).join(';')
})

const showFestivalEgg = ref(false)
const mountedFestivalEggModal = useLazyMount(showFestivalEgg)
const dialogRef = ref<InstanceType<typeof Dialog> | null>(null)

const appBg = ref('')

onMounted(async () => {
  // 注册对话框
  if (dialogRef.value) {
    registerDialogProvider(dialogRef.value)
  } else {
    console.warn('dialogRef is not set, dialog provider will not be registered.')
  }
  await sleep(500)
  // 处理彩蛋
  const now = new Date()
  const date = now.getDate()
  const eggId = 20241225
  if (
    store.userConfig.last_triggered_egg !== eggId &&
    (now.getMonth() === 11) && ((date === 24 && now.getHours() >= 18) || date === 25)
  ) {
    showFestivalEgg.value = true
    const newConfig = fixUserConfig(store.userConfig)
    newConfig.last_triggered_egg = eggId
    store.setUserConfig(newConfig)
  }
  // 处理 UI
  updateDraggableArea()
  window.addEventListener('resize', updateDraggableArea)
  // 后台水合 IndexedDB 物品价格缓存（不阻塞首屏）
  void store.hydratePriceCache()
  // 加载背景
  appBg.value = await getAppBackground(store.userConfig.custom_background)
  // 后台静默预载当前物品描述
  setTimeout(() => {
    ensureItemDescLoaded(itemLanguage.value).catch(err => {
      console.warn('[App] 后台预载物品描述失败:', err)
    })
  }, 1000)
})
watch(itemLanguage, (newLang) => {
  ensureItemDescLoaded(newLang).catch(err => {
    console.warn('[App] 切换物品语言后预载物品描述失败:', err)
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateDraggableArea)
})
const updateDraggableArea = () => {
  const dragArea = document.getElementById('drag-area')
  const appLayoutHeader = document.getElementById('app-layout-header')
  if (dragArea && appLayoutHeader && window.electronAPI && appMode.value !== 'overlay') {
    dragArea.innerHTML = ''

    const regions = [
      { top: 0, left: 0, width: appLayoutHeader.offsetWidth - 145, height: appLayoutHeader.offsetHeight },
    ]

    for (const { top, left, width, height } of regions) {
      const div = document.createElement('div')
      Object.assign(div.style, {
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        width: `${width}px`,
        height: `${height}px`,
        WebkitAppRegion: 'drag',
        'z-index': '-1',
      })
      dragArea.appendChild(div)
    }
  }
}

const naiveUIThemeOverrides = computed(() : GlobalThemeOverrides => {
  const fontFamily = buildAppFontFamily(store.userConfig.custom_en_font, store.userConfig.custom_font)
  const fontSize = store.userConfig.custom_font_size || '14px'

  return {
    common: {
      fontFamily,
      fontSize,
      fontSizeMedium: fontSize,
      fontSizeSmall: fontSize,
      fontSizeTiny: `calc(${fontSize} - 2px)`,
      fontSizeMini: `calc(${fontSize} - 1px)`,
      fontSizeLarge: `calc(${fontSize} + 1px)`,
      fontSizeHuge: `calc(${fontSize} + 2px)`
    }
  }
})
</script>

<template>
  <n-config-provider
    :theme="naiveUiTheme"
    :locale="naiveUiLocale"
    :date-locale="naiveUiDateLocale"
    :namespace="appClass"
    :theme-overrides="naiveUIThemeOverrides"
  >
    <n-global-style />
    <n-loading-bar-provider>
    <AppLoadingBridge />
    <n-dialog-provider>
    <n-message-provider :placement="naiveUiMessagePlacement">
      <div :class="appClass" :style="appStyle" :data-theme="theme">
        <n-layout id="main-layout" position="absolute">
          <n-layout-header v-if="appMode !== 'overlay'" bordered id="app-layout-header">
            <AppHeader class="app-header" />
          </n-layout-header>

          <n-layout id="main-content" position="absolute" :native-scrollbar="isMobile">
            <router-view />
            <Transition name="route-loading-fade">
              <div
                v-if="isRouteLoading"
                class="route-loading-overlay"
                role="status"
                aria-live="polite"
              >
                <RouteLoadingView />
              </div>
            </Transition>
          </n-layout>

          <div v-if="!isMobile && appMode !== 'overlay'" class="top-actions-wrapper">
            <AppTopActions />
          </div>

          <AutoUpdateNotifier />

          <div
            v-if="AppStatus.IsDevOrBeta && !isMobile"
            class="absolute bottom-1 left-2 text-app-xs text-sub select-none"
          >
            ◈ {{ t('common.message.app_beta_tooltip') }}
          </div>
        </n-layout>

        <Dialog ref="dialogRef" />
        <GlobalItemContextMenu />
        <ModalCopyAsMacro
          v-if="mountedCopyMacroModal"
          v-model:show="showCopyMacroModal"
          :macro-map="macroMapValue"
        />
        <ModalJoinInWorkflow
          v-if="mountedJoinInWorkflowModal"
          v-model:show="showModalJoinInWorkflow"
          :items="itemsToJoinInWorkflow"
        />
        <ModalCheckUpdates
          v-if="mountedCheckUpdatesModal"
          v-model:show="showCheckUpdatesModal"
        />
        <ModalLogin
          v-if="mountedLoginModal"
          v-model:show="showModalLogin"
          :default-tab="loginAction"
        />
        <ModalCloudSync
          v-if="mountedCloudSyncModal"
          v-model:show="showModalCloudSync"
        />
        <ModalFestivalEgg
          v-if="mountedFestivalEggModal"
          v-model:show="showFestivalEgg"
        />
        <ModalItemPriceDetail
          v-if="mountedItemPriceDetailModal"
          v-model:show="showModalItemPriceDetail"
          :items="modalItemPriceDetailItems"
        />
        <ModalGearOverview
          v-if="mountedGearOverviewModal"
          v-model:show="showModalGearOverview"
          :patch-data="modalGearOverviewData.patchData"
          :patch-ver="modalGearOverviewData.patchVer"
          :job-id="modalGearOverviewData.jobId"
          :attire-affix="modalGearOverviewData.attireAffix"
          :accessory-affix="modalGearOverviewData.accessoryAffix"
        />
        <ModalMatchedMacros
          v-if="mountedMatchedMacrosModal"
          v-model:show="showModalMatchedMacros"
          :data="modalMatchedMacrosData"
        />
        <ModalFeedback
          v-if="mountedFeedbackModal"
          v-model:show="showModalFeedback"
        />
        <ModalFeedbackHistory
          v-if="mountedFeedbackHistoryModal"
          v-model:show="showModalFeedbackHistory"
        />
        <ModalPreferences
          v-if="mountedPreferencesModal"
          v-model:show="showModalPreferences"
          :setting-group="modalPreferencesOptions.settingGroup"
          :app-show-up="modalPreferencesOptions.appShowUp"
          :app-show-fp="modalPreferencesOptions.appShowFp"
        />
      </div>
    </n-message-provider>
    </n-dialog-provider>
    </n-loading-bar-provider>
  </n-config-provider>
</template>

<style scoped>
.app-header {
  height: 69px;
  padding: 10px 20px;
  position: relative;
  z-index: 1;
}
#main-content {
  top: 70px;
  background-image: var(--app-bg);
  background-position: center;
  background-repeat: no-repeat;
  background-size: 100% auto;

  #main-container {
    padding: 1rem;
  }
}
.app-mobile .app-header {
  height: calc(54px + var(--safe-top));
  padding: var(--safe-top) 10px 0;
}
.app-mobile #main-content {
  top: calc(55px + var(--safe-top));
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: contain;
}
.app-mobile #main-content :deep(#main-container) {
  padding: 10px 10px calc(76px + var(--safe-bottom));
}
.env-overlay #main-content {
  top: 0;
}
.top-actions-wrapper {
  position: absolute;
  top: 36px;
  right: 20px;
  z-index: 2000;
  display: flex;
  align-items: center;
  gap: 8px;
  -webkit-app-region: no-drag;
}
.route-loading-overlay {
  position: fixed;
  top: 70px;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 1500;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: color-mix(in srgb, var(--app-color-background) 72%, transparent);
  backdrop-filter: blur(2px);
}
.app-mobile .route-loading-overlay {
  top: calc(55px + var(--safe-top));
}
.env-overlay .route-loading-overlay {
  top: 0;
}
.route-loading-fade-enter-active,
.route-loading-fade-leave-active {
  transition: opacity 0.15s ease;
}
.route-loading-fade-enter-from,
.route-loading-fade-leave-to {
  opacity: 0;
}
</style>
