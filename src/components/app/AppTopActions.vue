<script setup lang="ts">
import {
  DevicesOutlined,
  NotificationsOutlined,
  DarkModeTwotone,
  LightModeTwotone,
  RefreshOutlined,
} from '@vicons/material'
import IconGithub from '@/assets/icons/external/github.svg'
import AccountView from './AccountView.vue'
import { useStore } from '@/store'
import { useLazyMount } from '@/composables/useLazyMount'

const ModalDonate = defineAsyncComponent(() => import('@/components/modals/ModalDonate.vue'))
import useConfig from '@/composables/useConfig'
import { useLocale } from '@/composables/useLocale'
import { useAppModals } from '@/composables/useAppModals'
import { useAnnouncements } from '@/composables/useAnnouncements'
import { githubInfo } from '@/constants'
import { visitUrl } from '@/tools'

const store = useStore()
const { t } = useLocale()
const { theme, switchTheme } = useConfig()
const { displayCheckUpdatesModal } = useAppModals()

const isClient = computed(() => !!window.electronAPI)
const showDonateModal = ref(false)
const mountedDonateModal = useLazyMount(showDonateModal)
const notifyBtnRef = ref<any>(null)

// #region 公告与通知逻辑
// 面板显示控制与固定逻辑
const isPinned = ref(false)
const isHovered = ref(false)
let hideTimer: ReturnType<typeof setTimeout> | null = null

const isPanelOpen = computed(() => isPinned.value || isHovered.value)

const {
  isLoggedIn,
  isRefreshingNotices,
  activeAnnouncements,
  unreadCount,
  formatNotifyTime,
  markAllAsRead,
  handleRefreshNotices: refreshNoticesCore,
  handleDeleteMessage,
  getAnnouncementIcon,
  getAnnouncementTypeClass,
  handleIgnoreAnnouncement,
  handleIgnoreAll,
} = useAnnouncements(() => {
  isPinned.value = false
  isHovered.value = false
})

const handleRefreshNotices = () => refreshNoticesCore(isPanelOpen.value)

const handleMouseEnter = () => {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  isHovered.value = true
}

const handleMouseLeave = () => {
  if (hideTimer) {
    clearTimeout(hideTimer)
  }
  hideTimer = setTimeout(() => {
    isHovered.value = false
  }, 150)
}

const handleButtonClick = () => {
  if (isPinned.value) {
    isPinned.value = false
    isHovered.value = false
  } else {
    isPinned.value = true
  }
}

const handleClickOutside = (e: MouseEvent) => {
  const target = e.target as HTMLElement | null
  if (!target) return
  if (notifyBtnRef.value?.$el?.contains(target)) return
  if (target.closest('.n-modal-container') || target.closest('.n-dialog') || target.closest('.n-modal-mask')) {
    return
  }
  isPinned.value = false
  isHovered.value = false
}

watch(isPanelOpen, open => {
  if (open) {
    markAllAsRead()
  }
})
// #endregion

// #region 客户端与 GitHub 操作
const handleClientBtnClick = () => {
  if (isClient.value) {
    displayCheckUpdatesModal()
  } else {
    const params = [
      `lang=${store.userConfig.language_ui}`,
      `theme=${theme.value}`,
    ].join('&')
    window.open(`https://download.hqhelper.com?${params}`, '_blank')
  }
}

const handleOpenGithub = () => {
  visitUrl(githubInfo.repoUrl)
}
// #endregion
</script>

<template>
  <div class="app-top-actions">
    <!-- 工具操作组 -->
    <n-button-group size="small">
      <!-- 切换主题 -->
      <n-tooltip trigger="hover">
        <template #trigger>
          <n-button
            round
            strong
            secondary
            size="small"
            class="top-action-btn__edge-left"
            @click="switchTheme"
          >
            <template #icon>
              <n-icon :size="16">
                <LightModeTwotone v-if="theme === 'light'" />
                <DarkModeTwotone v-else />
              </n-icon>
            </template>
          </n-button>
        </template>
        <div class="whitespace-pre-line">
          {{ theme === 'light' ? t('appheader.tooltip.theme_tip_light') : t('appheader.tooltip.theme_tip_dark') }}
        </div>
      </n-tooltip>

      <!-- 下载客户端 -->
      <n-tooltip v-if="!isClient" trigger="hover">
        <template #trigger>
          <n-button
            strong
            secondary
            size="small"
            class="top-action-btn"
            @click="handleClientBtnClick"
          >
            <template #icon>
              <n-icon :size="16">
                <DevicesOutlined />
              </n-icon>
            </template>
          </n-button>
        </template>
        {{ t('common.appfunc.download_client') }}
      </n-tooltip>

      <!-- GitHub -->
      <n-tooltip trigger="hover">
        <template #trigger>
          <n-button
            round
            strong
            secondary
            size="small"
            class="top-action-btn__edge-right"
            @click="handleOpenGithub"
          >
            <template #icon>
              <n-icon :size="16">
                <component :is="IconGithub" />
              </n-icon>
            </template>
          </n-button>
        </template>
        GitHub
      </n-tooltip>
    </n-button-group>

    <!-- 账号与通知组 -->
    <n-button-group>
      <!-- 账号登录 -->
      <AccountView trigger-class="top-action-account-btn account" />

      <!-- 通知中心 -->
      <n-popover
        :show="isPanelOpen"
        trigger="manual"
        placement="bottom-end"
        :style="{ width: '320px', maxWidth: '90vw' }"
        :on-clickoutside="handleClickOutside"
      >
        <template #trigger>
          <n-button
            ref="notifyBtnRef"
            round
            strong
            secondary
            size="small"
            class="top-action-btn__edge-right"
            :class="{ 'is-active': isPinned }"
            @mouseenter="handleMouseEnter"
            @mouseleave="handleMouseLeave"
            @click="handleButtonClick"
          >
            <template #icon>
              <n-badge dot :show="unreadCount > 0" :offset="[-1, 1]">
                <n-icon :size="16"><NotificationsOutlined /></n-icon>
              </n-badge>
            </template>
          </n-button>
        </template>

        <div
          class="notification-panel"
          @mouseenter="handleMouseEnter"
          @mouseleave="handleMouseLeave"
        >
          <div class="flex items-center justify-between text-app-base font-bold text-text px-1">
            <div class="flex items-center gap-1.5">
              <n-icon :size="16"><NotificationsOutlined /></n-icon>
              <span>{{ t('announcement.title.notification_center') }}</span>
            </div>
            <div class="flex items-center gap-1">
              <n-button
                v-if="isLoggedIn"
                quaternary
                circle
                size="tiny"
                :loading="isRefreshingNotices"
                :title="t('common.refresh')"
                @click="handleRefreshNotices"
              >
                <template #icon>
                  <n-icon :size="14"><RefreshOutlined /></n-icon>
                </template>
              </n-button>
              <n-button
                v-show="false"
                quaternary
                size="tiny"
                type="error"
                @click="handleIgnoreAll"
              >
                {{ t('announcement.action.ignore_all') }}
              </n-button>
            </div>
          </div>
          <n-divider style="margin: 6px 0 4px;" />

          <n-scrollbar trigger="none" style="max-height: 450px">
            <div v-if="activeAnnouncements.length" class="flex flex-col">
              <template
                v-for="(item, index) in activeAnnouncements"
                :key="'anno-' + item.id"
              >
                <!-- 多个通知之间的分隔线 -->
                <n-divider v-if="index > 0" style="margin: 6px 0;" />

                <!-- 单个通知项 -->
                <div class="px-2 py-1 rounded transition-colors duration-150 hover:bg-bg-hover">
                  <!-- [图标] 标题与时间 -->
                  <div class="flex items-start gap-1 leading-snug">
                    <n-icon :size="24" class="shrink-0" :class="getAnnouncementTypeClass(item.type)">
                      <component :is="getAnnouncementIcon(item.type)" />
                    </n-icon>
                    <div class="flex flex-col min-w-0 flex-1">
                      <span class="font-semibold text-app-base text-text wrap-break-word">{{ item.title }}</span>
                      <span v-if="item.notifyTime" class="text-app-2xs text-sub select-none">
                        {{ formatNotifyTime(item.notifyTime) }}
                      </span>
                    </div>
                  </div>

                  <!-- 内容 -->
                  <div class="mt-1 ml-7 text-app-xs text-sub leading-relaxed space-y-1">
                    <p v-for="(line, idx) in item.content" :key="idx" class="m-0 wrap-break-word">
                      <br v-if="!line.trim()"><template v-else>{{ line }}</template>
                    </p>
                  </div>

                  <!-- 操作按钮 -->
                  <template v-if="item.actions?.length || item.deletable">
                    <n-divider class="my-1!" />
                    <div class="flex items-center flex-wrap gap-1 ml-6">
                      <n-button
                        v-for="(act, actIdx) in item.actions"
                        :key="actIdx"
                        quaternary
                        type="info"
                        size="tiny"
                        @click="act.onClick"
                      >
                        {{ act.label }}
                      </n-button>
                      <n-button
                        v-if="item.deletable"
                        quaternary
                        type="error"
                        size="tiny"
                        @click="handleDeleteMessage(item.id)"
                      >
                        {{ t('common.delete') }}
                      </n-button>
                      <n-button
                        v-show="false"
                        quaternary
                        type="error"
                        size="tiny"
                        @click="handleIgnoreAnnouncement(item.id)"
                      >
                        {{ t('announcement.action.ignore') }}
                      </n-button>
                    </div>
                  </template>
                </div>
              </template>
            </div>
            <n-empty
              v-else
              size="small"
              :description="t('announcement.message.no_announcements')"
              class="py-8"
            />
          </n-scrollbar>
        </div>
      </n-popover>
    </n-button-group>

    <!-- 弹窗 -->
    <ModalDonate v-if="mountedDonateModal" v-model:show="showDonateModal" />
  </div>
</template>

<style scoped>
.app-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;

  :deep(button:not(:first-child)) {
    border-left: 1px solid var(--app-color-background-embedded);
  }
}

.top-action-btn {
  width: 32px;
  height: 28px;
  padding: 0 !important;
  border-left: 1px solid var(--app-color-background-embedded) !important;
}
.top-action-btn__edge-left {
  padding: 0 6px 0 8px !important;
}
.top-action-btn__edge-right {
  padding: 0 8px 0 6px !important;
  border-left: 1px solid var(--app-color-background-embedded) !important;
}
.top-action-account-btn,
:deep(.n-button.top-action-account-btn.account) {
  padding: 0 8px 0 14px !important;
}

:deep(.n-button.top-action-btn:hover),
:deep(.n-button.top-action-btn:focus),
:deep(.n-button.top-action-btn__edge-left:hover),
:deep(.n-button.top-action-btn__edge-left:focus),
:deep(.n-button.top-action-btn__edge-right:hover),
:deep(.n-button.top-action-btn__edge-right:focus),
:deep(.n-button.top-action-account-btn.account:hover),
:deep(.n-button.top-action-account-btn.account:focus) {
  z-index: 2;
}

:deep(.n-button.top-action-btn__edge-left.is-active),
:deep(.n-button.top-action-btn__edge-right.is-active) {
  color: var(--app-color-primary);
  z-index: 2;
}

/* 通知面板样式 */
.notification-panel {
  display: flex;
  flex-direction: column;
}
</style>
