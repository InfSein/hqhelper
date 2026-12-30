<script setup lang="ts">
import { useLocale } from '@/composables/useLocale'

const { t } = useLocale()
</script>

<template>
  <div class="route-loading-view flex flex-col items-center justify-center gap-3 select-none">
    <n-spin size="medium" />
    <span class="text-app-sm text-sub">{{ t('common.loading') }}</span>
  </div>
</template>

<style scoped>
.route-loading-view {
  min-height: 240px;
  height: 100%;
  width: 100%;
}
</style>
