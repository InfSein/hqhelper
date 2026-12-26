<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue'
import { useLoadingBar } from 'naive-ui'
import { registerLoadingBar } from '@/composables/useRouteLoading'

const loadingBar = useLoadingBar()

onMounted(() => {
  registerLoadingBar(loadingBar)
})
onBeforeUnmount(() => {
  registerLoadingBar(null)
})
</script>

<template>
  <span class="hidden" aria-hidden="true" />
</template>
