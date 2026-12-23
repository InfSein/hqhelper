<script setup lang="ts">
import { useStore } from '@/store'
import useConfig from '@/composables/useConfig'

const store = useStore()
const { theme } = useConfig()

onMounted(() => {
  const params = [
    `lang=${store.userConfig.language_ui}`,
    `theme=${theme.value}`,
  ].join('&')
  window.location.replace(`https://download.hqhelper.com?${params}`)
})
</script>

<template>
  <div id="main-container" />
</template>
