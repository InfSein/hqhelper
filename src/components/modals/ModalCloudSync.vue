<script setup lang="ts">
import {
  ChecklistRtlOutlined,
  CloudDownloadRound,
  CloudOutlined,
  CloudSyncOutlined,
  CloudUploadRound,
} from '@vicons/material'
import { useStore } from '@/store'
import { useDialog } from '@/composables/useDialog'
import { useLocale } from '@/composables/useLocale'
import { useNbbCloud } from '@/composables/useNbbCloud'
import { useResponsive } from '@/composables/useResponsive'
import { deepCopy } from '@/tools'
import {
  FUNC_CONFIG_CACHE_KEYS,
  FUNC_CONFIG_INVENTORY_KEYS,
  fixFuncConfig,
  type FuncConfigModel,
} from '@/types/config/func'
import {
  LEGACY_USER_CONFIG_WORKSTATE_KEYS,
  USER_CONFIG_WORKSTATE_KEYS,
  fixUserConfig,
  type UserConfigModel,
} from '@/types/config/user'
import { HqList, type NbbResponse } from '@/types/api/nbb-cloud'
import { fixWorkState as fixHqwbWorkState } from '@/types/workstate/hqworkbench'
import { fixWorkState as fixMmHelperWorkState } from '@/types/workstate/mmhelper'
import { fixWorkState as fixGatherClockWorkState } from '@/types/workstate/gatherclock'
import { fixWorkState as fixCsHelperWorkState } from '@/types/workstate/cshelper'
import { fixWorkState as fixWorkflowWorkState } from '@/types/workstate/workflow'
import { fixWorkState as fixFashionclothWorkState } from '@/types/workstate/fchelper'
import { fixWorkState as fixMacromanageWorkState } from '@/types/workstate/macromanage'
import AppStatus from '@/constants/app'

const appForceUpdate = inject<() => {}>('appForceUpdate') ?? (() => {})

const store = useStore()
const { t } = useLocale()
const { isMobile } = useResponsive()
const NAIVE_UI_MESSAGE = useMessage()
const { alertInfo, alertError, confirm } = useDialog()
const {
  getListBatch, addList, editList,
  resolveListTitle,
} = useNbbCloud()

const showModal = defineModel<boolean>('show', { required: true })

const cloudLists = ref<Record<HqList, CloudList>>()
const syncRange = ref<Record<HqList, boolean>>(
  Object.values(HqList)
    .filter((v): v is HqList => typeof v === 'number')
    .reduce((acc, key) => {
      acc[key] = true
      return acc
    }, {} as Record<HqList, boolean>)
)
const loading = ref(false)
const syncing = ref(false)

const onLoad = () => {
  loadLists()
}

interface CloudList {
  load_succeed: boolean
  last_update: number
  upload_version: string
  id: number
  content: string
}

const loadLists = async () => {
  loading.value = true

  // 从远程拉取数据
  const clists = {} as Record<HqList, CloudList>
  const listTypes = Object.values(HqList).filter((v): v is HqList => typeof v === 'number')
  const response = await getListBatch(listTypes)
  const load_succeed = !response.errno
  for (const tp of listTypes) {
    let last_update = 0, upload_version = '', id = 0, content = ''
    if (load_succeed) {
      if (response.data[tp]) {
        const data = response.data[tp]
        const { uploadVersion, uploadTime } = resolveListTitle(data.desc)
        last_update = uploadTime
        upload_version = uploadVersion
        id = data.id
        content = data.content
      }
    }
    clists[tp] = {
      load_succeed, last_update, upload_version, id, content,
    }
  }
  cloudLists.value = clists

  // 设置默认同步范围
  if (store.cloudConfig.nbb_sync_targets === 'all') {
    for (const listtype of listTypes) {
      syncRange.value[listtype] = true
    }
  } else {
    for (const listtype of listTypes) {
      syncRange.value[listtype] = store.cloudConfig.nbb_sync_targets.includes(listtype)
    }
  }

  loading.value = false
}

const syncRangeGroups = computed(() => {
  return [
    {
      key: 'preferences',
      title: t('common.appfunc.user_preference'),
      children: [
        {
          value: HqList.ConfigBackupUserConfig,
          label: t('common.appsetting.basic_setting'),
        },
        {
          value: HqList.ConfigBackupFuncConfig,
          label: t('common.appfunc.func_setting'),
        },
        {
          value: HqList.DataBackupInventory,
          label: t('common.appfunc.ingame_inventory'),
        },
      ]
    },
    {
      key: 'workstates',
      title: t('common.work_state'),
      children: [
        {
          value: HqList.WorkstateBackupMain,
          label: t('common.main_ui'),
        },
        {
          value: HqList.WorkstateBackupGatherClock,
          label: t('common.appfunc.gather_clock'),
        },
        {
          value: HqList.WorkstateBackupFtHelper,
          label: t('common.appfunc.fthelper'),
        },
        {
          value: HqList.WorkstateBackupCsHelper,
          label: t('common.appfunc.cshelper'),
        },
        {
          value: HqList.WorkstateBackupFashioncloth,
          label: t('common.appfunc.fchelper'),
        },
        {
          value: HqList.WorkstateBackupWorkflow,
          label: t('common.appfunc.workflow'),
        },
        {
          value: HqList.WorkstateBackupMacromanage,
          label: t('macro_manage.title'),
        },
      ]
    },
  ]
})
const syncTypeLabelMap = computed(() => {
  const map = {} as Record<HqList, string>
  syncRangeGroups.value.forEach(group => {
    group.children.forEach(child => {
      map[child.value] = child.label
    })
  })
  return map
})
const syncTargets = computed(() =>
  Object.values(HqList)
    .filter((v): v is HqList => typeof v === 'number')
    .filter(listtype => syncRange.value[listtype])
)
const getFailedLabels = computed(() => {
  return syncTargets.value
    .filter(target => !cloudLists.value?.[target]?.load_succeed)
    .map(target => syncTypeLabelMap.value[target])
})

const getUpdateTimeText = (time: number) => {
  if (time) {
    return t('cloud.text.last_upload', new Date(time).toLocaleString())
  }
  return t('cloud.text.not_uploaded')
}

const handleSelectAll = () => {
  for (const listtype of Object.values(HqList)) {
    if (typeof listtype === 'number') {
      syncRange.value[listtype] = true
    }
  }
}
const handleSelectRevert = () => {
  for (const listtype of Object.values(HqList)) {
    if (typeof listtype === 'number') {
      syncRange.value[listtype] = !syncRange.value[listtype]
    }
  }
}

const handleUpload = async () => {
  if (AppStatus.IsBeta) return

  syncing.value = true

  if (getFailedLabels.value.length) {
    await alertError(
      t('cloud.message.cannot_sync_because_modules_data_load_failed') + '\n'
      + '-> ' + getFailedLabels.value.join(', ') + '\n'
      + t('cloud.message.please_refresh_and_retry')
    )
    syncing.value = false
    return
  }

  if (!await confirm(
    t('cloud.message.confirm_upload_1') + '\n'
    + t('cloud.message.confirm_upload_2')
  )) {
    syncing.value = false
    return
  }

  const failedModules : string[] = []
  for (const listtype of syncTargets.value) {
    const response = await dealUpload(listtype)
    if (response.errno) {
      failedModules.push(t('cloud.message.sync_error', {
        mod: syncTypeLabelMap.value[listtype],
        err: response.errmsg,
      }))
    }
  }

  if (failedModules.length) {
    await alertError(
      t('cloud.message.following_modules_sync_failed') + '\n'
      + failedModules.join('\n')
    )
  } else {
    NAIVE_UI_MESSAGE.success(t('cloud.message.sync_succeed'))
  }

  // 将同步范围保存到缓存
  const newCloudConfig = deepCopy(store.cloudConfig)
  newCloudConfig.nbb_sync_targets = syncTargets.value
  store.setCloudConfig(newCloudConfig)
  appForceUpdate()

  await loadLists()
  syncing.value = false

  async function dealUpload (listtype: HqList) {
    let content = ''
    switch (listtype) {
      case HqList.ConfigBackupUserConfig: {
        const obj = deepCopy(fixUserConfig(store.userConfig)) as Record<string, any>
        // 剥离所有页面工作状态与本地敏感凭据，避免与独立工作状态槽位冲突
        for (const key of USER_CONFIG_WORKSTATE_KEYS) delete obj[key]
        for (const key of LEGACY_USER_CONFIG_WORKSTATE_KEYS) delete obj[key]
        delete obj.tpd_ws_token
        delete obj.inventory_ws_token_encoded
        content = JSON.stringify(obj)
        break
      }
      case HqList.ConfigBackupFuncConfig: {
        const obj = deepCopy(fixFuncConfig(store.funcConfig)) as Record<string, any>
        // 剥离背包库存相关字段与本地价格缓存
        for (const key of FUNC_CONFIG_INVENTORY_KEYS) delete obj[key]
        for (const key of FUNC_CONFIG_CACHE_KEYS) delete obj[key]
        content = JSON.stringify(obj)
        break
      }
      case HqList.WorkstateBackupMain: {
        const workstate = fixHqwbWorkState(store.userConfig.hqwb_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupFtHelper: {
        const workstate = fixMmHelperWorkState(store.userConfig.mmhelper_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupGatherClock: {
        const workstate = fixGatherClockWorkState(store.userConfig.gatherclock_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupWorkflow: {
        const workstate = fixWorkflowWorkState(store.userConfig.workflow_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupMacromanage: {
        const workstate = fixMacromanageWorkState(store.userConfig.macromanage_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupFashioncloth: {
        const workstate = fixFashionclothWorkState(store.userConfig.fashioncloth_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.WorkstateBackupCsHelper: {
        const workstate = fixCsHelperWorkState(store.userConfig.cshelper_cache_work_state)
        content = JSON.stringify(workstate)
        break
      }
      case HqList.DataBackupInventory: {
        const fixedFunc = fixFuncConfig(store.funcConfig)
        content = JSON.stringify({
          inventory_statement_enable_sync: fixedFunc.inventory_statement_enable_sync,
          inventory_workflow_enable_sync: fixedFunc.inventory_workflow_enable_sync,
          inventory_workflow_enable_sync_reverse: fixedFunc.inventory_workflow_enable_sync_reverse,
          inventory_other_items_way: fixedFunc.inventory_other_items_way,
          inventory_sync_reverse_mode: fixedFunc.inventory_sync_reverse_mode,
          inventory_data: fixedFunc.inventory_data,
        })
        break
      }
      default:
        return {
          errno: 1,
          errmsg: 'Unexpected listtype' + listtype,
          data: {},
        } as NbbResponse
    }
    const isNewList = !cloudLists.value![listtype].id
    let response: NbbResponse
    if (isNewList) {
      response = await addList(listtype, content)
    } else {
      const id = cloudLists.value![listtype].id
      response = await editList(id, content)
    }
    return response
  }
}

/** 判断物品数量表中是否存在正数项在清洗后被移除 */
const hasRemovedPositiveItems = (rawMap: unknown, cleanedMap: Record<number, number>): boolean => {
  if (!rawMap || typeof rawMap !== 'object') return false
  for (const [idStr, val] of Object.entries(rawMap as Record<string, unknown>)) {
    const id = Number(idStr)
    if (Number(val) > 0 && !(cleanedMap[id] > 0)) {
      return true
    }
  }
  return false
}

const handleDownload = async () => {
  syncing.value = true

  try {
    if (getFailedLabels.value.length) {
      await alertError(
        t('cloud.message.cannot_sync_because_modules_data_load_failed') + '\n'
        + '-> ' + getFailedLabels.value.join(', ') + '\n'
        + t('cloud.message.please_refresh_and_retry')
      )
      return
    }

    const novalLabels = syncTargets.value
      .filter(target => !cloudLists.value?.[target]?.last_update)
      .map(target => syncTypeLabelMap.value[target])
    if (novalLabels.length) {
      await alertError(
        t('cloud.message.cannot_sync_because_modules_data_not_uploaded') + '\n'
        + '-> ' + novalLabels.join(', ') + '\n'
        + t('cloud.message.please_upload_first')
      )
      return
    }

    if (!await confirm(
      t('cloud.message.confirm_download_1') + '\n'
      + t('cloud.message.confirm_download_2')
    )) {
      return
    }

    // 预解析所有待下载的云端 JSON，若存在损坏数据则中止写入，避免覆盖半成品状态
    const parsedMap = new Map<HqList, Record<string, any>>()
    const parseFailedLabels: string[] = []
    for (const target of syncTargets.value) {
      const rawContent = cloudLists.value?.[target]?.content
      try {
        const parsed = JSON.parse(rawContent || '')
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Parsed cloud content is not an object')
        }
        parsedMap.set(target, parsed)
      } catch (err) {
        console.error(`[CloudSync] 解析模块 ${target} 失败:`, err)
        parseFailedLabels.push(syncTypeLabelMap.value[target])
      }
    }
    if (parseFailedLabels.length) {
      await alertError(
        t('cloud.message.parse_failed') + '\n'
        + '-> ' + parseFailedLabels.join(', ')
      )
      return
    }

    let configChanged = false
    let hasLegacyCompatAdjusted = false

    // #region Sync user config
    const oldUserConfig = fixUserConfig(store.userConfig)
    let newUserConfig = deepCopy(oldUserConfig) as UserConfigModel

    if (syncTargets.value.includes(HqList.ConfigBackupUserConfig)) {
      const cloudUser = deepCopy(parsedMap.get(HqList.ConfigBackupUserConfig)!)
      // 剥离旧版基础设置中可能夹带的新旧工作状态与本机密钥，避免误覆盖未勾选的工作状态
      for (const key of USER_CONFIG_WORKSTATE_KEYS) delete cloudUser[key]
      for (const key of LEGACY_USER_CONFIG_WORKSTATE_KEYS) delete cloudUser[key]
      delete cloudUser.tpd_ws_token
      delete cloudUser.inventory_ws_token_encoded
      newUserConfig = cloudUser as UserConfigModel
      newUserConfig.tpd_ws_token = oldUserConfig.tpd_ws_token
    }

    newUserConfig.cache_lasttime_version = oldUserConfig.cache_lasttime_version

    if (syncTargets.value.includes(HqList.WorkstateBackupMain)) {
      const raw = parsedMap.get(HqList.WorkstateBackupMain)!
      const fixed = fixHqwbWorkState(raw as any)
      if (raw.patch && raw.patch !== fixed.patch) hasLegacyCompatAdjusted = true
      newUserConfig.hqwb_cache_work_state = fixed
    } else {
      newUserConfig.hqwb_cache_work_state = oldUserConfig.hqwb_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupFtHelper)) {
      const raw = parsedMap.get(HqList.WorkstateBackupFtHelper)!
      const fixed = fixMmHelperWorkState(raw as any)
      if ((raw.patch && raw.patch !== fixed.patch) || hasRemovedPositiveItems(raw.itemSelected, fixed.itemSelected)) {
        hasLegacyCompatAdjusted = true
      }
      newUserConfig.mmhelper_cache_work_state = fixed
    } else {
      newUserConfig.mmhelper_cache_work_state = oldUserConfig.mmhelper_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupGatherClock)) {
      const raw = parsedMap.get(HqList.WorkstateBackupGatherClock)!
      const fixed = fixGatherClockWorkState(raw as any)
      if (
        (raw.patch && raw.patch !== fixed.patch)
        || (Array.isArray(raw.starItems) && raw.starItems.length > fixed.starItems.length)
        || (Array.isArray(raw.subscribedItems) && raw.subscribedItems.length > fixed.subscribedItems.length)
      ) {
        hasLegacyCompatAdjusted = true
      }
      newUserConfig.gatherclock_cache_work_state = fixed
    } else {
      newUserConfig.gatherclock_cache_work_state = oldUserConfig.gatherclock_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupWorkflow)) {
      const raw = parsedMap.get(HqList.WorkstateBackupWorkflow)!
      const fixed = fixWorkflowWorkState(raw as any)
      if (
        Array.isArray(raw.workflows)
        && raw.workflows.some((wf: any, idx: number) =>
          hasRemovedPositiveItems(wf?.targetItems, fixed.workflows[idx]?.targetItems ?? {})
        )
      ) {
        hasLegacyCompatAdjusted = true
      }
      newUserConfig.workflow_cache_work_state = fixed
    } else {
      newUserConfig.workflow_cache_work_state = oldUserConfig.workflow_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupMacromanage)) {
      const raw = parsedMap.get(HqList.WorkstateBackupMacromanage)!
      newUserConfig.macromanage_cache_work_state = fixMacromanageWorkState(raw as any)
    } else {
      newUserConfig.macromanage_cache_work_state = oldUserConfig.macromanage_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupFashioncloth)) {
      const raw = parsedMap.get(HqList.WorkstateBackupFashioncloth)!
      const fixed = fixFashionclothWorkState(raw as any)
      if ((raw.patch && raw.patch !== fixed.patch) || hasRemovedPositiveItems(raw.itemSelected, fixed.itemSelected)) {
        hasLegacyCompatAdjusted = true
      }
      newUserConfig.fashioncloth_cache_work_state = fixed
    } else {
      newUserConfig.fashioncloth_cache_work_state = oldUserConfig.fashioncloth_cache_work_state
    }

    if (syncTargets.value.includes(HqList.WorkstateBackupCsHelper)) {
      const raw = parsedMap.get(HqList.WorkstateBackupCsHelper)!
      const fixed = fixCsHelperWorkState(raw as any)
      if (
        (raw.target?.greater?.item && !fixed.target.greater.item)
        || (raw.target?.lesser?.item && !fixed.target.lesser.item)
        || hasRemovedPositiveItems(raw.free?.itemSelected, fixed.free.itemSelected)
      ) {
        hasLegacyCompatAdjusted = true
      }
      newUserConfig.cshelper_cache_work_state = fixed
    } else {
      newUserConfig.cshelper_cache_work_state = oldUserConfig.cshelper_cache_work_state
    }

    const fixedNewUserConfig = fixUserConfig(newUserConfig)
    if (JSON.stringify(oldUserConfig) !== JSON.stringify(fixedNewUserConfig)) {
      console.log('userconfig json diff.\n', JSON.stringify(oldUserConfig), JSON.stringify(fixedNewUserConfig))
      configChanged = true
      store.setUserConfig(fixedNewUserConfig)
    } else {
      console.log('[CloudSync] Tip: no changes for userConfig.')
    }
    // #endregion

    // #region Sync func config
    const oldFuncConfig = fixFuncConfig(store.funcConfig)
    let newFuncConfig = deepCopy(oldFuncConfig) as FuncConfigModel

    if (syncTargets.value.includes(HqList.ConfigBackupFuncConfig)) {
      const cloudFunc = deepCopy(parsedMap.get(HqList.ConfigBackupFuncConfig)!)
      for (const key of FUNC_CONFIG_INVENTORY_KEYS) delete cloudFunc[key]
      for (const key of FUNC_CONFIG_CACHE_KEYS) delete cloudFunc[key]
      newFuncConfig = cloudFunc as FuncConfigModel
    }

    // 本机第三方插件开关始终保留本地值
    newFuncConfig.inventory_use_plugin_data = oldFuncConfig.inventory_use_plugin_data
    if (syncTargets.value.includes(HqList.DataBackupInventory)) {
      const content = parsedMap.get(HqList.DataBackupInventory)!
      newFuncConfig.inventory_statement_enable_sync = content.inventory_statement_enable_sync ?? oldFuncConfig.inventory_statement_enable_sync
      newFuncConfig.inventory_workflow_enable_sync = content.inventory_workflow_enable_sync ?? oldFuncConfig.inventory_workflow_enable_sync
      newFuncConfig.inventory_workflow_enable_sync_reverse = content.inventory_workflow_enable_sync_reverse ?? oldFuncConfig.inventory_workflow_enable_sync_reverse
      newFuncConfig.inventory_other_items_way = content.inventory_other_items_way ?? oldFuncConfig.inventory_other_items_way
      newFuncConfig.inventory_sync_reverse_mode = content.inventory_sync_reverse_mode ?? oldFuncConfig.inventory_sync_reverse_mode
      newFuncConfig.inventory_data = deepCopy(content.inventory_data || {})
    } else {
      newFuncConfig.inventory_statement_enable_sync = oldFuncConfig.inventory_statement_enable_sync
      newFuncConfig.inventory_workflow_enable_sync = oldFuncConfig.inventory_workflow_enable_sync
      newFuncConfig.inventory_workflow_enable_sync_reverse = oldFuncConfig.inventory_workflow_enable_sync_reverse
      newFuncConfig.inventory_other_items_way = oldFuncConfig.inventory_other_items_way
      newFuncConfig.inventory_sync_reverse_mode = oldFuncConfig.inventory_sync_reverse_mode
      newFuncConfig.inventory_data = deepCopy(oldFuncConfig.inventory_data)
    }

    let itemPriceCacheCleaned = false
    if (oldFuncConfig.universalis_server !== (newFuncConfig.universalis_server ?? oldFuncConfig.universalis_server)) {
      newFuncConfig.cache_item_prices = {}
      newFuncConfig.cache_item_price_histories = {}
      itemPriceCacheCleaned = true
    } else {
      newFuncConfig.cache_item_prices = oldFuncConfig.cache_item_prices
      newFuncConfig.cache_item_price_histories = oldFuncConfig.cache_item_price_histories
    }

    const rawInventoryForDiff = syncTargets.value.includes(HqList.DataBackupInventory)
      ? parsedMap.get(HqList.DataBackupInventory)?.inventory_data
      : undefined
    const fixedNewFuncConfig = fixFuncConfig(newFuncConfig)
    if (rawInventoryForDiff && hasRemovedPositiveItems(rawInventoryForDiff, fixedNewFuncConfig.inventory_data)) {
      hasLegacyCompatAdjusted = true
    }

    if (JSON.stringify(oldFuncConfig) !== JSON.stringify(fixedNewFuncConfig)) {
      console.log('funcconfig json diff.\n', JSON.stringify(oldFuncConfig), JSON.stringify(fixedNewFuncConfig))
      configChanged = true
      store.setFuncConfig(fixedNewFuncConfig)
    } else {
      console.log('[CloudSync] Tip: no changes for funcConfig.')
    }
    // #endregion

    // 将同步范围保存到缓存
    const newCloudConfig = deepCopy(store.cloudConfig)
    newCloudConfig.nbb_sync_targets = syncTargets.value
    store.setCloudConfig(newCloudConfig)

    if (configChanged) {
      const tips = [t('cloud.message.sync_succeed')]
      if (itemPriceCacheCleaned) tips.push(t('cloud.message.cache_cleaned'))
      tips.push(t('cloud.message.page_would_be_reloaded'))
      await alertInfo(tips.join('\n'))
      setTimeout(() => {
        window.electronAPI?.closeAllChildWindows?.()
        location.reload()
      }, 500)
    } else {
      NAIVE_UI_MESSAGE.success(t('cloud.message.data_consistent'))
    }
  } finally {
    syncing.value = false
  }
}
</script>

<template>
  <MyModal
    v-model:show="showModal"
    :icon="CloudSyncOutlined"
    :title="t('cloud.text.data_sync')"
    max-width="600px"
    @on-load="onLoad"
  >
    <n-spin :show="loading">
      <div class="wrapper">
        <n-alert v-if="AppStatus.IsBeta" type="warning" :title="t('cloud.message.beta_upload_disabled_title')">
          {{ t('cloud.message.beta_upload_disabled') }}
        </n-alert>
        <n-card size="small" embedded>
          <template #header>
            <div class="card-title">
              <n-icon><ChecklistRtlOutlined /></n-icon>
              <span class="title">{{ t('cloud.text.sync_range') }}</span>
              <div class="card-title__actions text-app-xs">
                <a href="javascript:void(0)" @click="handleSelectAll">[{{ t('common.select_all') }}]</a>
                <a href="javascript:void(0)" @click="handleSelectRevert">[{{ t('common.select_invert') }}]</a>
              </div>
            </div>
          </template>

          <div class="sync-range-wrapper">
            <GroupBox
              v-for="group in syncRangeGroups"
              :key="group.key"
              :title="group.title"
            >
              <div class="sync-range-container">
                <div
                  v-for="item in group.children"
                  :key="`syncrange-${item.value}`"
                  class="item"
                >
                  <n-checkbox v-model:checked="syncRange[item.value]">
                    {{ item.label }}
                  </n-checkbox>
                  <div class="desc">
                    <div v-if="loading" class="text">{{ t('cloud.text.loading') }}</div>
                    <div v-else-if="!cloudLists?.[item.value]?.load_succeed" class="text error">{{ t('common.load_failed') }}</div>
                    <div v-else class="text">{{ getUpdateTimeText(cloudLists[item.value].last_update) }}</div>
                  </div>
                </div>
              </div>
            </GroupBox>
          </div>
        </n-card>
        <n-card size="small" embedded>
          <template #header>
            <div class="card-title">
              <n-icon><CloudOutlined /></n-icon>
              <span class="title">{{ t('cloud.text.start_sync') }}</span>
            </div>
          </template>

          <div class="start-sync-wrapper">
            <n-button
              :text="!isMobile"
              :loading="syncing"
              :disabled="AppStatus.IsBeta || syncing || !syncTargets.length"
              @click="handleUpload"
            >
              <div class="sync-button-container">
                <n-icon :size="isMobile ? 16 : 48"><CloudUploadRound /></n-icon>
                {{ t('cloud.text.upload_data') }}
              </div>
            </n-button>
            <n-button :text="!isMobile" :loading="syncing" :disabled="syncing || !syncTargets.length" @click="handleDownload">
              <div class="sync-button-container">
                <n-icon :size="isMobile ? 16 : 48"><CloudDownloadRound /></n-icon>
                {{ t('cloud.text.download_data') }}
              </div>
            </n-button>
          </div>
        </n-card>
      </div>
    </n-spin>
  </MyModal>
</template>

<style scoped>
.wrapper {
  display: flex;
  flex-direction: column;
  gap: 5px;

  .sync-range-wrapper {
    display: grid;
    grid-template-columns: repeat(2, minmax(0,1fr));
    gap: 10px;
    padding: 3px 12px;

    .sync-range-container {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 1px 6px 3px;

      .desc>.text {
        line-height: 1;
        font-size: 12px;
        padding-left: 2em;
      }
    }
  }
  .start-sync-wrapper {
    display: grid;
    grid-template-columns: repeat(2, minmax(0,1fr));
    gap: 10px;
    padding: 0 12px;

    button {
      padding: 12px 12px 24px;
      border: 1px solid transparent;
      border-radius: 3px;

      .sync-button-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
      }
    }
    button:hover {
      border-color: var(--n-text-color-hover);
    }
  }
}
.text.error {
  color: var(--color-error);
}

/* Mobile */
@media screen and (max-width: 767px) {
  .wrapper {
    .sync-range-wrapper {
      display: flex;
      flex-direction: column;
      gap: 15px;
    }
    .start-sync-wrapper {
      display: flex;
      flex-direction: column;
      gap: 4px;

      button {
        --n-height: 40px !important;
        padding: var(--n-padding);
        .sync-button-container {
          flex-direction: row;
          gap: 4px;
        }
      }
    }
  }
}
</style>