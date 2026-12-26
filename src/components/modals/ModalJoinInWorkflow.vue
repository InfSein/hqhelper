<script setup lang="ts">
import {
  DoneOutlined,
  WaterDropOutlined,
} from '@vicons/material'
import ItemSelectTable from '@/components/item/ItemSelectTable.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import useUiTools from '@/composables/useUiTools'
import { useElectronSync } from '@/composables/electron-sync'
import { deepCopy } from '@/tools'
import { fixUserConfig } from '@/types/config/user'
import type { WorkflowJoinMode } from '@/types/config/func'
import { _VAR_MAX_WORKFLOW, getDefaultWorkflow } from '@/types/workstate/workflow'

const store = useStore()
const { t } = useLocale()
const NAIVE_UI_MESSAGE = useMessage()
const { optionsRenderer } = useUiTools()
const { emitSync, isElectron } = useElectronSync()

const modalId = 'modal-join-in-workflow'

const showModal = defineModel<boolean>('show', { required: true })

interface ModalAddToWorkflowProps {
  items: Record<number, number>
}
const props = defineProps<ModalAddToWorkflowProps>()

const joinMode = ref<WorkflowJoinMode>('accumulation')
const itemsToAdd = ref<Record<number, number>>({})
const targetWorkflow = ref<number | "add">(0)

const workflowOptions = computed(() => {
  const existedWorkflows : {
      label: string;
      value: number | "add";
      disabled?: boolean;
  }[] = store.userConfig.workflow_cache_work_state.workflows.map((workflow, flowIndex) => {
    return {
      label: workflow.name || t('workflow.text.workflow_with_index', flowIndex + 1),
      value: flowIndex
    }
  })
  existedWorkflows.push({
    label: t('workflow.shared.new_a_workflow'),
    value: 'add',
    disabled: existedWorkflows.length >= _VAR_MAX_WORKFLOW
  })
  return existedWorkflows
})
const joinModeMap = computed(() => {
  return {
    accumulation: {
      label: t('common.summation'),
      value: 'accumulation',
      description: t('workflow.join_in_workflow.desc.desc_3')
    },
    cover: {
      label: t('common.cover'),
      value: 'cover',
      description: t('workflow.join_in_workflow.desc.desc_4')
    },
    overwrite: {
      label: t('common.overwrite'),
      value: 'overwrite',
      description: t('workflow.join_in_workflow.desc.desc_5')
    },
  }
})
const joinModeOptions = computed(() => {
  return Object.values(joinModeMap.value)
})

const onLoad = () => {
  const savedMode = store.funcConfig.workflow_default_join_mode
  joinMode.value = savedMode in joinModeMap.value ? savedMode : 'accumulation'
  itemsToAdd.value = deepCopy(props.items)
  targetWorkflow.value = workflowOptions.value[0].value
  workflowOptions.value.forEach(option => {
    if (option.value === store.funcConfig.workflow_default_join_target) {
      targetWorkflow.value = option.value
    }
  })
}

const handleSubmit = () => {
  const newUserConfig = fixUserConfig(store.userConfig)
  // 过滤并拷贝有效物品数量，避免写入无效值或共享弹窗内部响应式引用
  const validItemsToAdd: Record<number, number> = {}
  for (const _id in itemsToAdd.value) {
    const id = Number(_id)
    const amount = Number(itemsToAdd.value[id])
    if (Number.isInteger(id) && id > 0 && Number.isFinite(amount) && amount > 0) {
      validItemsToAdd[id] = Math.floor(amount)
    }
  }

  let nextDefaultTarget = store.funcConfig.workflow_default_join_target
  if (targetWorkflow.value === 'add') {
    if (newUserConfig.workflow_cache_work_state.workflows.length >= _VAR_MAX_WORKFLOW) {
      NAIVE_UI_MESSAGE.warning(t('workflow.message.max_len', _VAR_MAX_WORKFLOW))
      return
    }
    const workflow = getDefaultWorkflow()
    workflow.targetItems = validItemsToAdd
    newUserConfig.workflow_cache_work_state.workflows.push(workflow)
    nextDefaultTarget = newUserConfig.workflow_cache_work_state.workflows.length - 1
  } else {
    let workflow = newUserConfig.workflow_cache_work_state.workflows[targetWorkflow.value]
    if (!workflow) {
      NAIVE_UI_MESSAGE.error(t('common.message.operation_failed'))
      return
    }
    if (joinMode.value === 'overwrite') {
      const name = workflow.name
      workflow = getDefaultWorkflow()
      workflow.name = name
      workflow.targetItems = validItemsToAdd
    } else {
      for (const _id in validItemsToAdd) {
        const id = Number(_id); const amount = validItemsToAdd[id]
        if (joinMode.value === 'accumulation' && workflow.targetItems[id]) {
          workflow.targetItems[id] += amount
        } else {
          workflow.targetItems[id] = amount
        }
      }
    }
    newUserConfig.workflow_cache_work_state.workflows[targetWorkflow.value] = workflow
    nextDefaultTarget = targetWorkflow.value
  }
  store.setUserConfig(newUserConfig)
  if (isElectron) {
    emitSync('workflowStateChanged', deepCopy(store.userConfig))
  }
  // 仅原地更新默认目标与加入模式并防抖落盘，避免重复深拷贝和重写价格缓存
  let funcConfigChanged = false
  if (store.funcConfig.workflow_default_join_target !== nextDefaultTarget) {
    store.funcConfig.workflow_default_join_target = nextDefaultTarget
    funcConfigChanged = true
  }
  if (joinMode.value !== store.funcConfig.workflow_default_join_mode) {
    store.funcConfig.workflow_default_join_mode = joinMode.value
    funcConfigChanged = true
  }
  if (funcConfigChanged) {
    store.updateFuncConfig()
  }
  NAIVE_UI_MESSAGE.success(t('workflow.join_in_workflow.message.join_succeed'))
  showModal.value = false
}
</script>

<template>
  <MyModal
    v-model:show="showModal"
    :id="modalId"
    :icon="WaterDropOutlined"
    :title="t('workflow.join_in_workflow.title')"
    max-width="500px"
    @on-load="onLoad"
  >
    <div class="wrapper" ref="wrapper">
      <GroupBox id="atw-header">
        <template #title>
          <span class="title">{{ t('common.options') }}</span>
        </template>
        <div class="options-container">
          <CompactForm>
            <CompactFormItem :label="t('common.target')">
              <n-select v-model:value="targetWorkflow" :options="workflowOptions" :placeholder="t('workflow.join_in_workflow.desc.desc_1')" />
            </CompactFormItem>
            <CompactFormItem :label="t('common.mode')">
              <n-select v-model:value="joinMode" :options="joinModeOptions" :render-option="optionsRenderer" />
            </CompactFormItem>
          </CompactForm>
        </div>
      </GroupBox>
      <GroupBox id="atw-content">
        <template #title>
          <span class="title">{{ t('common.preview') }}</span>
        </template>
        <p>{{ t('workflow.join_in_workflow.desc.desc_2') }}</p>
        <p v-show="targetWorkflow !== 'add'">{{ joinModeMap[joinMode]?.description }}</p>
        <ItemSelectTable
          v-model:items="itemsToAdd"
          :show-item-details="false"
          content-height="300px"
          :container-id="modalId"
        />
      </GroupBox>
    </div>

    <template #action>
      <div class="app-modal-footer">
        <n-button type="primary" @click="handleSubmit">
          <template #icon>
            <n-icon><DoneOutlined /></n-icon>
          </template>
          {{ t('common.confirm') }}
        </n-button>
      </div>
    </template>
  </MyModal>
</template>

<style scoped>
/* All */
.wrapper {
  display: flex;
  flex-direction: column;
  gap: 15px;
  user-select: text;

  .options-container {
    display: flex;
    flex-direction: column;
  }
}

.theme-dark .options-container {
  gap: 1px;
}
</style>