<script setup lang="ts">
import {
  KeyboardArrowRightOutlined,
} from '@vicons/material'
import HelpButton from './HelpButton.vue'
import ImageSelector from './ImageSelector.vue'
import { useLocale } from '@/composables/useLocale'
import useUiTools from '@/composables/useUiTools'
import { useResponsive } from '@/composables/useResponsive'
import type { AppTextUi, PreferenceItem } from '@/types/index'

const { t } = useLocale()
const { isMobile } = useResponsive()
const { optionsRenderer } = useUiTools()

const formData = defineModel<any>('formData', { required: true })
interface SettingItemProps {
  settingItem: PreferenceItem
}
const props = defineProps<SettingItemProps>()

const descriptions = computed(() : AppTextUi[] => {
  return (props.settingItem.descriptions ?? []).map(desc => {
    if (typeof desc === 'string') {
      return { value: desc }
    } else {
      return desc
    }
  })
})
const warnings = computed(() => {
  return (props.settingItem.warnings ?? []).map(warn => {
    if (typeof warn === 'string') {
      return { value: warn }
    } else {
      return warn
    }
  })
})
</script>

<template>
  <div class="setting-item" v-show="!settingItem.hide" :style="{}">
    <n-collapse arrow-placement="right">
      <n-collapse-item>
        <template #header>
          <div class="font-bold">{{ settingItem.label }}</div>
          <HelpButton
            v-if="settingItem.require_reload"
            icon="warning"
            color="#F0A020"
            :descriptions="[t('preference.shared.warn.need_refresh')]"
          />
        </template>
        <template #arrow>
          <n-icon v-if="descriptions.length" :title="t('preference.shared.tooltip.click_to_desc')"><KeyboardArrowRightOutlined /></n-icon>
          <n-icon v-else></n-icon>
        </template>

        <div class="select-text">
          <p
            v-for="(description, index) in descriptions"
            :key="settingItem.key + '-description-' + index"
            :class="description.class"
            :style="description.style"
          >
            {{ description.value }}
          </p>
        </div>
      </n-collapse-item>
    </n-collapse>
    <div class="select-text">
      <p
        v-for="(warning, index) in warnings"
        :key="settingItem.key + '-warning-' + index"
        :class="warning.class"
        :style="warning.style"
      >
        {{ warning.value }}
      </p>
    </div>
    <div class="mt-1.5">
      <n-switch
        v-if="settingItem.type ==='switch'"
        v-model:value="formData[settingItem.key]"
      />
      <n-radio-group
        v-if="settingItem.type === 'radio-group'"
        v-model:value="formData[settingItem.key]"
        :name="settingItem.key"
        :class="isMobile ? 'mobile-radio-wrap' : ''"
      >
        <n-radio-button
          v-for="(option, index) in settingItem.options"
          :key="settingItem.key + '-option-' + index"
          :value="option.value"
        >
          <span :style="option.style">{{ option.label }}</span>
        </n-radio-button>
      </n-radio-group>
      <n-select
        v-if="settingItem.type === 'select'"
        v-model:value="formData[settingItem.key]"
        :multiple="settingItem.multiple"
        :options="settingItem.options"
        :render-option="optionsRenderer"
        :style="{ width: isMobile ? '100%' : '60%' }"
        :placeholder="settingItem.placeholder"
      />
      <n-cascader
        v-if="settingItem.type === 'cascader'"
        v-model:value="formData[settingItem.key]"
        :expand-trigger="!isMobile ? 'hover' : 'click'"
        :options="settingItem.options"
        check-strategy="child"
        show-path
        filterable
        :style="{ width: isMobile ? '100%' : '70%' }"
        :placeholder="settingItem.placeholder"
      />
      <n-input
        v-if="settingItem.type === 'string'"
        v-model:value="formData[settingItem.key]"
        type="text"
        :style="{ width: isMobile ? '100%' : '70%' }"
        :placeholder="settingItem.placeholder"
      />
      <n-input
        v-if="settingItem.type === 'password'"
        v-model:value="formData[settingItem.key]"
        type="password"
        show-password-on="click"
        :style="{ width: isMobile ? '100%' : '70%' }"
        :placeholder="settingItem.placeholder"
      />
      <n-input-number
        v-if="settingItem.type === 'number'"
        v-model:value="formData[settingItem.key]"
        :min="settingItem.min"
        :max="settingItem.max"
        :style="{ width: isMobile ? '100%' : '70%' }"
        :placeholder="settingItem.placeholder"
      />
      <n-button
        v-if="settingItem.type === 'button'"
        :type="settingItem.buttonProps?.type ?? 'default'"
        :loading="settingItem.buttonProps?.loading"
        :disabled="settingItem.buttonProps?.disabled"
        @click="settingItem.buttonProps?.onClick"
      >
        <template #icon>
          <n-icon v-if="settingItem.buttonProps?.icon" :component="settingItem.buttonProps!.icon" />
        </template>
        {{ settingItem.buttonProps?.text }}
      </n-button>
      <ImageSelector
        v-if="settingItem.type === 'image-select'"
        v-model:selectedImage="formData[settingItem.key]"
        :images="settingItem.options"
        :customable="settingItem.custom"
        :style="{ maxWidth: isMobile ? '100%' : '90%' }"
      />
    </div>
  </div>
</template>

<style scoped>
:deep(.n-collapse-item__content-inner) {
  padding-top: 0 !important;
}
.mobile-radio-wrap {
  display: flex;
  flex-wrap: wrap;
  height: auto !important;
  gap: 6px 4px;
}
.mobile-radio-wrap :deep(.n-radio-group__splitor) {
  display: none;
}
.mobile-radio-wrap :deep(.n-radio-button) {
  border-radius: var(--n-button-border-radius) !important;
  border: 1px solid var(--n-button-border-color) !important;
}
</style>
