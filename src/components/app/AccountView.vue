<script setup lang="ts">
import {
  CloudSyncOutlined,
  ContentCopyRound,
  EditNoteOutlined,
  LogInOutlined,
  LogOutOutlined,
  PersonAddAlt1Filled,
} from '@vicons/material'
import { useStore } from '@/store'
import useCloud from '@/composables/useCloud'
import { useDialog } from '@/composables/useDialog'
import { useLocale } from '@/composables/useLocale'
import { useNbbCloud } from '@/composables/useNbbCloud'
import { useServerNotice } from '@/composables/useServerNotice'
import { useAppModals } from '@/composables/useAppModals'
import { useResponsive } from '@/composables/useResponsive'
import { CopyToClipboard, deepCopy } from '@/tools'
import { fixCloudConfig } from '@/types/config/cloud'

const appForceUpdate = inject<() => {}>('appForceUpdate') ?? (() => {})

const { t } = useLocale()
const store = useStore()
const NAIVE_UI_MESSAGE = useMessage()
const { confirmWarning } = useDialog()
const { isMobile } = useResponsive()
const { displayLoginModal, displayCloudSyncModal } = useAppModals()
const {
  updateUserInfo,
  updateUserInfoExt,
  getUserInfoExt,
  resolveUserInfo,
} = useNbbCloud()
const { clearPersonalServerNotices } = useServerNotice()
const {
  avatarUrl,
  userId,
  userNickName,
  userLoggedIn,
  userTitle,
  userSpecialTitle,
} = useCloud()

interface AccountViewProps {
  triggerClass?: string
}
defineProps<AccountViewProps>()

const wrapper = ref<HTMLElement>()

onMounted(async () => {
  const nextUpdateTime = store.cloudConfig.nbb_userinfo_last_update + 5000
  if (store.cloudConfig.nbb_account_token) {
    if (Date.now() >= nextUpdateTime) {
      const [response, extResponse] = await Promise.all([
        updateUserInfo(),
        getUserInfoExt(),
      ])
      let newCloudConfig = deepCopy(store.cloudConfig)
      if (response.errno) {
        console.warn('User info auto update failed.\n', response)
      } else {
        newCloudConfig = resolveUserInfo(response.data, newCloudConfig)
      }
      if (!extResponse.errno && extResponse.data) {
        newCloudConfig.nbb_account_user_group = (extResponse.data.userGroup as any) || ''
        newCloudConfig.nbb_account_avatar_vip = extResponse.data.userAvatar || ''
      }
      if (JSON.stringify(newCloudConfig) !== JSON.stringify(store.cloudConfig)) {
        store.setCloudConfig(newCloudConfig)
        appForceUpdate()
      }
    } else {
      const extUpdated = await updateUserInfoExt()
      if (extUpdated) {
        appForceUpdate()
      }
    }
  }
})

const handleLogin = () => {
  displayLoginModal('login')
}
const handleRegister = () => {
  displayLoginModal('register')
}
const handleEditUserInfo = () => {
  displayLoginModal('edituser')
}
const handleCloudSync = () => {
  displayCloudSyncModal()
}
const handleCopyUserId = async () => {
  const errored = await CopyToClipboard(userId.value.toString(), wrapper.value)
  if (errored) {
    NAIVE_UI_MESSAGE.error(t('common.message.copy_failed'))
    return
  }
  NAIVE_UI_MESSAGE.success(t('common.message.copy_succeed'))
}
const handleLogout = async () => {
  if (!await confirmWarning(t('cloud.message.confirm_logout'))) {
    return
  }
  const newCloudConfig = fixCloudConfig()
  store.setCloudConfig(newCloudConfig)
  clearPersonalServerNotices()
  appForceUpdate()
  NAIVE_UI_MESSAGE.success(t('cloud.message.logged_out'))
}
</script>

<template>
  <n-popover
    placement="bottom-end"
    :width="isMobile ? 'trigger' : undefined"
    :trigger="isMobile ? 'click' : 'hover'"
  >
    <template #trigger>
      <n-button v-if="isMobile" class="w-full" style="--n-height: 50px; padding: 0 10px;">
        <div class="button-container w-full justify-between" style="--isize: 30px; --tsize: 15px;">
          <n-avatar
            :size="30"
            :src="avatarUrl"
            class="button-avatar shrink-0"
            style="background-color: var(--app-color-background-modal);"
          />
          <div class="user-block flex-1 min-w-0 ml-2">
            <div class="button-text-sub truncate">{{ userTitle }}</div>
            <div class="button-text truncate">{{ userNickName }}</div>
          </div>
        </div>
      </n-button>
      <n-button
        v-else
        round strong secondary
        size="small"
        :class="triggerClass"
      >
        <div class="button-container">
          <n-avatar
            :size="14"
            :src="avatarUrl"
            class="button-avatar"
          />
          <div class="button-text">{{ userNickName }}</div>
          <div class="button-text-tag" v-if="userSpecialTitle" :style="{
            '--tag-color': userSpecialTitle.tagColor,
          }" :title="userSpecialTitle.desc">
            {{ userSpecialTitle.tag }}
          </div>
        </div>
      </n-button>
    </template>

    <div class="avpop-wrapper" ref="wrapper">
      <div class="user-base" v-show="!isMobile">
        <n-avatar
          :size="32"
          :src="avatarUrl"
          class="user-avatar"
        />
        <div class="user-name-container">
          <div class="user-title">{{ userTitle }}</div>
          <div class="user-name">{{ userNickName }}</div>
        </div>
      </div>
      <div v-if="isMobile" style="height: 3px;" />
      <n-divider v-else style="margin: 4px 0" />
      <template v-if="userLoggedIn">
        <div class="user-props">
          <div class="flex items-center gap-0.5">
            <div>
              <span class="select-none">{{ t('common.uid') }}: </span>
              <span>{{ userId }}</span>
            </div>
            <n-button text @click="handleCopyUserId" style="--n-text-color: gray;">
              <n-icon><ContentCopyRound /></n-icon>
            </n-button>
          </div>
          <div v-if="userSpecialTitle" class="select-none">
            <i class="xiv diaem-nm"></i>
            {{ userSpecialTitle.desc }}
          </div>
        </div>
        <n-divider style="margin: 4px 0" />
      </template>
      <div v-if="!userLoggedIn" class="unlogged-wrapper">
        <div class="group-title">
          {{ t('common.account') }}
        </div>
        <n-button
          type="primary"
          @click="handleLogin"
        >
          <template #icon><n-icon><LogInOutlined /></n-icon></template>
          {{ t('common.login') }}
        </n-button>
        <n-button
          @click="handleRegister"
        >
          <template #icon><n-icon><PersonAddAlt1Filled /></n-icon></template>
          {{ t('common.register') }}
        </n-button>
      </div>
      <div v-else class="logged-wrapper">
        <div class="group-title">
          {{ t('common.data') }}
        </div>
        <n-button
          type="primary"
          @click="handleCloudSync"
        >
          <template #icon><n-icon><CloudSyncOutlined /></n-icon></template>
          {{ t('common.sync') }}
        </n-button>
        <div class="group-title">
          {{ t('common.account') }}
        </div>
        <n-button @click="handleEditUserInfo">
          <template #icon><n-icon><EditNoteOutlined /></n-icon></template>
          {{ t('common.edit') }}
        </n-button>
        <n-button
          type="error"
          @click="handleLogout"
        >
          <template #icon><n-icon><LogOutOutlined /></n-icon></template>
          {{ t('common.logout') }}
        </n-button>
      </div>
      <div class="copyright">Powered by NBB Cloud</div>
    </div>
  </n-popover>
</template>

<style scoped>
.button-container {
  display: flex;
  align-items: center;
  gap: 2px;
  --isize: 14px;
  --tsize: 14px;
  --tsize-sub: 12px;

  .button-avatar {
    display: flex;
    height: var(--isize);
    line-height: var(--isize);
  }
  .button-text {
    font-weight: bold;
    font-size: var(--tsize);
    height: var(--tsize);
    line-height: var(--tsize);
  }
  .button-text-tag {
    font-size: 10px;
    line-height: 10px;
    padding: 2px 4px;
    margin-left: 2px;
    border: 1px solid var(--tag-color);
    border-radius: 28px;
    color: white;
    background-color: var(--tag-color);
  }
  .button-text-sub {
    font-size: var(--tsize-sub);
    height: var(--tsize-sub);
    line-height: var(--tsize-sub);
  }
  .user-block {
    text-align: end;
  }
}
.avpop-wrapper {
  min-width: 140px;

  .user-base {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px;

    .user-avatar {
      background-color: var(--color-background-popover);
    }
    .user-name-container {
      line-height: 1;
      text-align: end;
      .user-title {
        font-size: 12px;
        user-select: none;
      }
      .user-name {
        font-size: 18px;
        font-weight: bold;
      }
    }
  }
  .user-props {
    line-height: 1.2;
    font-size: 12px;
    color: gray;
  }
  .unlogged-wrapper,
  .logged-wrapper {
    display: flex;
    flex-direction: column;
    gap: 2px;

    button {
      width: 100%;
      margin-bottom: 2px;
    }
    .group-title {
      line-height: 1.2;
      font-size: 12px;
      color: var(--color-text-sub);
      user-select: none;
    }
  }
  .copyright {
    line-height: 1.2;
    font-size: 12px;
    color: gray;
    text-align: center;
    margin-top: 5px;
  }
}
</style>