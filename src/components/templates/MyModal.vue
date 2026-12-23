<script setup lang="ts">
import { type Component } from 'vue'
import {
  SettingsSharp,
} from '@vicons/material'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'

const { t } = useLocale()
const { isMobile } = useResponsive()

const showModal = defineModel<boolean>('show', { required: true })
interface MyModalProps {
  /** 模态框标题图标。 */
  icon?: Component
  /** 模态框标题文本。 */
  title?: string
  /** 代表这是一个功能弹窗，并且可以关联到 `功能设置` 中的选项卡。 */
  showSetting?: boolean
  /** 控制模态框标题的 `padding` 属性。 */
  headerPadding?: string
  /** 控制模态框内容的 `padding` 属性。 */
  contentPadding?: string
  /** 控制模态框容器的最大宽度。默认为 `600px`。 */
  maxWidth?: string
  /** 控制模态框容器的高度。默认为 `auto`。 */
  height?: string
  /** 控制模态框容器的额外样式。 */
  extraStyle?: string
  /** 控制内容样式。 */
  contentExtraStyle?: string
  /** 控制 `extra-header` 区域的按钮。 */
  extraHeaderButtons?: {
    text: string
    icon: Component
    onClick: (...args: any[]) => void
  }[]
}
const props = defineProps<MyModalProps>()
const emit = defineEmits([
  'onLoad',
  'onSettingButtonClicked'
])

onMounted(() => {
  if (showModal.value) {
    emit('onLoad')
  }
})

watch(showModal, async (newVal, oldVal) => {
  if (newVal && !oldVal) {
    emit('onLoad')
  }
})

const containerStyle = computed(() => {
  const styles = isMobile.value
    ? [
        'width: calc(100vw - 16px)',
        'max-width: ' + (props.maxWidth ?? '600px'),
        'height: auto',
        'max-height: calc(100dvh - 24px - var(--safe-top) - var(--safe-bottom))',
      ]
    : [
        'width: 98%',
        'max-width: ' + (props.maxWidth ?? '600px'),
        'height: ' + (props.height ?? 'auto'),
      ]
  if (props.extraStyle) {
    styles.push(props.extraStyle)
  }
  return styles.join('; ')
})
const headerStyle = computed(() => {
  if (isMobile.value) return ''
  return [
    props.headerPadding ? `padding: ${props.headerPadding}` : ''
  ].join('; ')
})
const contentStyle = computed(() => {
  const styles: string[] = []
  if (!isMobile.value && props.contentPadding) {
    styles.push(`padding: ${props.contentPadding}`)
  }
  if (props.contentExtraStyle) {
    styles.push(props.contentExtraStyle)
  }
  return styles.join('; ')
})

const handleShowFuncPreference = () => {
  emit('onSettingButtonClicked')
}
</script>

<template>
  <n-modal
    v-model:show="showModal"
    :draggable="!isMobile"
    preset="card"
    class="app-responsive-modal"
    :style="containerStyle"
    :header-style="headerStyle"
    :content-style="contentStyle"
  >
    <template #header>
      <slot name="header">
        <div class="card-title select-none">
          <n-icon v-if="!!icon" :component="icon" />
          <span class="title">{{ title }}</span>
        </div>
      </slot>
    </template>

    <template #header-extra>
      <div class="app-extra-header">
        <n-button
          v-for="(btn, btnIndex) in extraHeaderButtons"
          :key="btnIndex"
          quaternary size="small"
          class="square-action"
          @click="btn.onClick"
        >
          <n-icon :component="btn.icon" />
          <div class="unshow-text">{{ btn.text }}</div>
        </n-button>
        <n-button v-if="showSetting" quaternary size="small" class="square-action" @click="handleShowFuncPreference">
          <n-icon><SettingsSharp /></n-icon>
          <div class="unshow-text">{{ t('common.setting') }}</div>
        </n-button>
      </div>
    </template>

    <slot />

    <template #action>
      <slot name="action">
      </slot>
    </template>
  </n-modal>
</template>

<style scoped>
</style>