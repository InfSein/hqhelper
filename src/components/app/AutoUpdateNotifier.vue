<script setup lang="ts">
import {
  CloseRound,
  DoneOutlined,
  SystemUpdateAltRound,
} from '@vicons/material'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useAppMode } from '@/composables/useAppMode'
import { useResponsive } from '@/composables/useResponsive'
import { useDialog } from '@/composables/useDialog'
import { useAppModals } from '@/composables/useAppModals'
import AppStatus from '@/constants/app'
import { checkAppUpdates, checkElectronUpdates, sleep } from '@/tools'
import type { AppVersionJson, DownloadVersionJson } from '@/types'

type UpdateReadyMode = "client" | "frontend" | "web"

const BUILTIN_PROXIES = [
  'https://ghfast.top/',
  'https://github.moeyy.xyz/',
  'https://gh.jasonzeng.dev/',
]

const store = useStore()
const { t } = useLocale()
const { appMode } = useAppMode()
const { isMobile } = useResponsive()
const { confirm } = useDialog(t)
const { displayCheckUpdatesModal } = useAppModals()

const visible = ref(false)
const readyMode = ref<UpdateReadyMode>('frontend')
const readyVersion = ref('')
const restarting = ref(false)

const useGlass = computed(() => {
  return Boolean(store.userConfig.custom_background) && appMode.value !== 'overlay'
})

/** 将版本号格式化为简洁一致的展示文本 */
const formattedVersion = computed(() => {
  const v = readyVersion.value.trim()
  if (!v) return ''
  return v.startsWith('v') || v.startsWith('V') ? v : `v${v}`
})

/** 规范化加速代理前缀，确保非空时以单斜杠结尾 */
const normalizeProxyPrefix = (raw?: string) => {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

/** 按优先级生成去重后的候选下载地址列表（自定义代理 -> 服务端推荐 -> 内置镜像 -> 直连） */
const buildCandidateUpdateUrls = (
  templateUrl: string,
  version: string,
  recommProxy?: string,
) => {
  const proxies: string[] = []
  if (store.userConfig.use_custom_proxy && store.userConfig.custom_proxy_url?.trim()) {
    proxies.push(normalizeProxyPrefix(store.userConfig.custom_proxy_url))
  }
  if (recommProxy?.trim()) {
    proxies.push(normalizeProxyPrefix(recommProxy))
  }
  proxies.push(...BUILTIN_PROXIES)
  proxies.push('')

  const seen = new Set<string>()
  const urls: string[] = []
  for (const proxyPrefix of proxies) {
    const url = templateUrl
      .replace('~PROXY', proxyPrefix)
      .replace('~VERSION', version)
      .trim()
    if (!url || seen.has(url)) continue
    seen.add(url)
    urls.push(url)
  }
  return urls
}

/** 清理浏览器缓存并刷新页面以加载最新网页端资源 */
const reloadWebApp = async () => {
  try {
    if (typeof caches !== 'undefined') {
      const cacheKeys = await caches.keys()
      for (const name of cacheKeys) {
        await caches.delete(name)
      }
    }
  } catch (err) {
    console.warn('[AutoUpdate] 清理浏览器缓存失败，继续刷新页面:', err)
  }
  location.reload()
}

/** 展示常驻的“新版本已就绪”浮层提示 */
const showUpdateReadyBanner = (mode: UpdateReadyMode, version: string) => {
  if (visible.value) return
  readyMode.value = mode
  readyVersion.value = version
  visible.value = true
}

const handleRestartNow = async () => {
  if (restarting.value) return
  restarting.value = true
  try {
    if (readyMode.value === 'web') {
      await reloadWebApp()
      return
    }
    const applied = await window.electronAPI?.applyPendingUpdate?.(true)
    if (!applied) {
      restarting.value = false
    }
  } catch (err) {
    console.error('[AutoUpdate] 触发重启应用失败:', err)
    restarting.value = false
  }
}

const handleLater = () => {
  if (restarting.value) return
  visible.value = false
}

/** 兼容不支持静默自动更新 API 的旧版桌面客户端 */
const runLegacyClientUpdateCheck = async (
  electronData: DownloadVersionJson | undefined,
  appData: AppVersionJson | undefined,
) => {
  if (!window.electronAPI) return
  if (electronData?.electron) {
    const currentElectronVersion = await window.electronAPI.clientVersion
    if (currentElectronVersion !== electronData.electron) {
      if (await confirm(
        t('update.message.checked_new_client', electronData.electron)
        + '\n' + t('update.message.ask_update_now'),
      )) {
        displayCheckUpdatesModal()
      }
      return
    }
  }
  if (appData?.hqhelper && AppStatus.Version !== appData.hqhelper) {
    if (await confirm(
      t('update.message.checked_new_hqhelper', appData.hqhelper)
      + '\n' + t('update.message.ask_update_now'),
    )) {
      displayCheckUpdatesModal()
    }
  }
}

/** 根据当前桌面端平台解析客户端安装包下载模板与默认文件名 */
const resolveClientDownloadMeta = async (
  electronData: DownloadVersionJson | undefined,
  appData: AppVersionJson | undefined,
) => {
  const platform = window.electronAPI?.clientPlatform
    ? await window.electronAPI.clientPlatform
    : 'win32'

  if (platform === 'darwin') {
    return {
      templateUrl: electronData?.download_link?.electron_mac || appData?.dlink_electron_mac || '',
      fileName: 'HqHelper.Mac.dmg',
    }
  }
  if (platform === 'win32') {
    return {
      templateUrl: electronData?.download_link?.electron_win || appData?.dlink_electron || '',
      fileName: 'HqHelper.WinSetup.exe',
    }
  }
  return {
    templateUrl: '',
    fileName: '',
  }
}

/** 应用初次打开时执行静默自动更新检查与后台准备流程 */
const runAutoUpdate = async () => {
  if (
    store.userConfig.disable_auto_update
    || appMode.value === 'overlay'
    || window.androidAPI?.checkUpdate
  ) {
    return
  }

  try {
    if (window.electronAPI) {
      const [electronResp, appResp] = await Promise.all([
        checkElectronUpdates().catch((err) => {
          console.warn('[AutoUpdate] 检查客户端版本失败:', err)
          return { success: false, message: String(err) } as const
        }),
        checkAppUpdates().catch((err) => {
          console.warn('[AutoUpdate] 检查前端版本失败:', err)
          return { success: false, message: String(err) } as const
        }),
      ])

      const electronData = electronResp.success ? electronResp.data : undefined
      const appData = appResp.success ? appResp.data : undefined

      // 旧版客户端缺少静默更新接口时平滑降级为原有提示
      if (!window.electronAPI.prepareAutoUpdate || !window.electronAPI.applyPendingUpdate) {
        await runLegacyClientUpdateCheck(electronData, appData)
        return
      }

      // 优先检查客户端更新：若客户端与前端同时存在更新，则仅更新客户端
      const currentClientVersion = await window.electronAPI.clientVersion
      const latestClientVersion = electronData?.electron || appData?.electron || ''
      if (latestClientVersion && currentClientVersion !== latestClientVersion) {
        const clientUnderMaintenance = Boolean(electronData?.maintenancing || appData?.maintenance_client)
        if (clientUnderMaintenance) {
          console.info('[AutoUpdate] 客户端更新服务维护中，静默跳过')
          return
        }
        const { templateUrl, fileName } = await resolveClientDownloadMeta(electronData, appData)
        if (!templateUrl) {
          console.info('[AutoUpdate] 当前平台未提供客户端自动更新链接，静默跳过')
          return
        }
        const recommProxy = electronData?.recomm_proxy || appData?.client_info?.recomm_proxy
        const urls = buildCandidateUpdateUrls(templateUrl, latestClientVersion, recommProxy)
        const result = await window.electronAPI.prepareAutoUpdate({
          kind: 'client',
          version: latestClientVersion,
          urls,
          fileName,
        })
        if (result?.ready) {
          showUpdateReadyBanner('client', latestClientVersion)
        } else {
          console.warn('[AutoUpdate] 客户端后台自动更新静默失败:', result?.error)
        }
        return
      }

      // 客户端无需更新时，再检查前端热更新
      const latestWebVersion = appData?.hqhelper || ''
      if (
        latestWebVersion
        && AppStatus.Version !== latestWebVersion
        && !appData?.maintenance_webpack
        && appData?.dlink_hqhelper
      ) {
        const urls = buildCandidateUpdateUrls(
          appData.dlink_hqhelper,
          latestWebVersion,
          appData.client_info?.recomm_proxy,
        )
        const result = await window.electronAPI.prepareAutoUpdate({
          kind: 'frontend',
          version: latestWebVersion,
          urls,
        })
        if (result?.ready) {
          showUpdateReadyBanner('frontend', latestWebVersion)
        } else {
          console.warn('[AutoUpdate] 前端资源后台自动更新静默失败:', result?.error)
        }
      }
      return
    }

    // 网页端检查更新并统一通过内容区右上角常驻浮层提示刷新
    const appResp = await checkAppUpdates()
    if (appResp.success && appResp.data && AppStatus.Version !== appResp.data.hqhelper) {
      showUpdateReadyBanner('web', appResp.data.hqhelper)
    }
  } catch (err) {
    console.warn('[AutoUpdate] 自动更新过程发生异常（已静默忽略）:', err)
  }
}

onMounted(async () => {
  await sleep(500)
  void runAutoUpdate()
})
</script>

<template>
  <Transition name="update-ready-slide">
    <div
      v-if="visible"
      class="update-ready-anchor"
      :class="{
        'is-mobile': isMobile,
        'is-overlay': appMode === 'overlay',
      }"
      role="status"
      aria-live="polite"
    >
      <section
        class="update-ready-card"
        :class="{ 'is-glass': useGlass }"
      >
        <div class="update-ready-body">
          <div class="update-ready-icon shrink-0" aria-hidden="true">
            <n-icon :size="18">
              <SystemUpdateAltRound />
            </n-icon>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 pr-1">
              <span class="font-semibold text-app-sm text-text leading-snug select-none">
                {{ t('update.auto_update.title') }}
              </span>
              <span
                v-if="formattedVersion"
                class="update-ready-version text-app-2xs font-medium select-none"
              >
                {{ formattedVersion }}
              </span>
            </div>
            <p class="mt-1 m-0 text-app-xs text-sub leading-relaxed">
              {{ t('update.auto_update.ready_content') }}
            </p>
          </div>

          <button
            type="button"
            class="update-ready-close shrink-0"
            :disabled="restarting"
            :aria-label="t('common.close')"
            @click="handleLater"
          >
            <n-icon :size="15">
              <CloseRound />
            </n-icon>
          </button>
        </div>

        <div class="update-ready-actions">
          <n-button
            size="tiny"
            quaternary
            :disabled="restarting"
            class="update-action-btn whitespace-nowrap"
            @click="handleLater"
          >
            {{ t('update.auto_update.later') }}
          </n-button>
          <n-button
            size="tiny"
            type="primary"
            :loading="restarting"
            class="update-action-btn whitespace-nowrap"
            @click="handleRestartNow"
          >
            <template #icon>
              <n-icon :size="15">
                <DoneOutlined />
              </n-icon>
            </template>
            {{ t('update.auto_update.restart_now') }}
          </n-button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.update-ready-anchor {
  position: absolute;
  top: 76px;
  right: 20px;
  /* 略低于顶部操作栏 (z-index: 2000)，确保展开通知中心或账号菜单时不会被反向遮挡 */
  z-index: 1990;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;
}

.update-ready-anchor.is-mobile {
  left: 12px;
  right: 12px;
}

.update-ready-anchor.is-overlay {
  top: 12px;
  right: 12px;
}

.update-ready-card {
  position: relative;
  width: 325px;
  max-width: 100%;
  border-radius: 12px;
  overflow: hidden;
  pointer-events: auto;
  background-color: var(--app-color-background-popover);
  border: 1px solid color-mix(in srgb, var(--app-color-text) 10%, transparent);
  box-shadow:
    0 10px 28px -6px rgba(15, 23, 42, 0.14),
    0 2px 8px -2px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.65);
  transition:
    background-color 0.3s ease,
    border-color 0.3s ease,
    box-shadow 0.3s ease;
}

/* 顶部主色微光状态线，强调“更新已就绪”而非阻塞告警 */
.update-ready-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(
    90deg,
    var(--app-color-primary) 0%,
    color-mix(in srgb, var(--app-color-primary) 35%, transparent) 100%
  );
  pointer-events: none;
}

:global(.theme-dark) .update-ready-card {
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow:
    0 14px 32px -6px rgba(0, 0, 0, 0.48),
    0 2px 10px -2px rgba(0, 0, 0, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.07);
}

/* 自定义背景开启时启用 Web 毛玻璃近似材质以融入整体界面 */
.update-ready-card.is-glass {
  background: color-mix(in srgb, var(--app-color-background-popover) 76%, transparent);
  backdrop-filter: blur(12px) saturate(var(--glasscard-saturate, 140%));
  -webkit-backdrop-filter: blur(12px) saturate(var(--glasscard-saturate, 140%));
}

@media (prefers-reduced-transparency: reduce) {
  .update-ready-card.is-glass {
    background: var(--app-color-background-popover);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}

.update-ready-body {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 12px 12px 14px;
}

.update-ready-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  margin-top: 1px;
  border-radius: 8px;
  color: var(--app-color-primary);
  background-color: color-mix(in srgb, var(--app-color-primary) 13%, transparent);
}

.update-ready-version {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 6px;
  line-height: 1.4;
  color: var(--app-color-primary);
  background-color: color-mix(in srgb, var(--app-color-primary) 12%, transparent);
}

.update-ready-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--app-color-text-sub);
  cursor: pointer;
  transition:
    background-color 0.18s ease,
    color 0.18s ease,
    transform 0.12s ease;
}

.update-ready-close:hover:not(:disabled) {
  background-color: var(--app-color-background-hover);
  color: var(--app-color-text);
}

.update-ready-close:focus-visible {
  outline: 2px solid var(--app-color-primary);
  outline-offset: 1px;
}

.update-ready-close:active:not(:disabled) {
  transform: scale(0.94);
}

.update-ready-close:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.update-ready-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 9px 14px 10px;
  border-top: 1px solid var(--app-color-border);
  background-color: color-mix(in srgb, var(--app-color-background-action) 65%, transparent);
}

.update-ready-card.is-glass .update-ready-actions {
  background-color: color-mix(in srgb, var(--app-color-background-action) 42%, transparent);
}

.update-action-btn {
  transition: transform var(--app-duration-fast) var(--app-ease-out);
}

.update-action-btn:active:not(:disabled) {
  transform: scale(0.98);
}

/* 统一项目动效语言的滑入与淡出过渡 */
.update-ready-slide-enter-active {
  transition:
    opacity var(--app-duration-normal) var(--app-ease-out),
    transform var(--app-duration-normal) var(--app-ease-out);
}

.update-ready-slide-leave-active {
  transition:
    opacity var(--app-duration-fast) var(--app-ease-in),
    transform var(--app-duration-fast) var(--app-ease-in);
}

.update-ready-slide-enter-from,
.update-ready-slide-leave-to {
  opacity: 0;
  transform: translate3d(0, -10px, 0) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .update-ready-slide-enter-active,
  .update-ready-slide-leave-active {
    transition: opacity 0.15s linear;
  }

  .update-ready-slide-enter-from,
  .update-ready-slide-leave-to {
    transform: none;
  }

  .update-action-btn:active:not(:disabled),
  .update-ready-close:active:not(:disabled) {
    transform: none;
  }
}
</style>
