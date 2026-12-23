<script setup lang="ts">
import {
  AddSharp,
  MinusSharp,
} from '@vicons/material'
import { useResponsive } from '@/composables/useResponsive'

const { isMobile } = useResponsive()

const modelValue = defineModel<number>('value', { required: true })
const props = defineProps({
  min: { type: Number, default: 0 },
  max: { type: Number, default: 99999 },
  containerStyle: { type: String, default: '' },
  inputStyle: { type: String, default: '' },
  disabled: { type: Boolean, default: false }
})

const container = ref<HTMLElement>()
const showButtons = computed(() => {
  if (container.value?.offsetWidth) {
    return container.value.offsetWidth >= (isMobile.value ? 84 : 100)
  } else {
    return true
  }
})
const controlSize = computed(() => (isMobile.value ? 'medium' : 'small'))

const handleMinusClick = () => {
  if (modelValue!.value! > props.min) {
    modelValue!.value! -= 1
  }
}
const handlePlusClick = () => {
  if (modelValue!.value! < props.max) {
    modelValue!.value! += 1
  }
}
</script>

<template>
  <div class="stepper flex items-center justify-center text-3.75 w-full" ref="container" :style="containerStyle">
    <n-button
      v-if="showButtons"
      :size="controlSize"
      class="stepper-button shrink-0"
      :disabled="disabled || modelValue === min"
      @click="handleMinusClick"
    >
      <template #icon>
        <n-icon><minus-sharp /></n-icon>
      </template>
    </n-button>
    <div class="mx-0.5 max-w-26.25" :style="inputStyle">
      <n-input-number
        v-model:value="modelValue"
        :size="controlSize"
        :input-props="{ type: 'number', inputmode: 'numeric' }"
        :min="min"
        :max="max"
        :precision="0"
        :show-button="false"
        :disabled="disabled"
      />
    </div>
    <n-button
      v-if="showButtons"
      :size="controlSize"
      class="stepper-button shrink-0"
      :disabled="disabled || modelValue === max"
      @click="handlePlusClick"
    >
      <template #icon>
        <n-icon><add-sharp /></n-icon>
      </template>
    </n-button>
  </div>
</template>

<style scoped>
.stepper :deep(input.n-input__input-el) {
  text-align: center;
}
.stepper-button {
  width: var(--n-height);
  padding: 0;
}
.app-mobile .stepper-button {
  min-width: 36px;
  min-height: 36px;
}
</style>