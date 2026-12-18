<!-- 
  FAR: Fixed Aspect Ratio
-->

<script lang="ts">
import type { ItemInfo } from '@/types/item'

export interface XivFARImageProps {
  src: string | ItemInfo
  alt?: string
  size?: number
  lazy?: boolean
}

// 所有懒加载图标共享同一个 IntersectionObserver，避免列表切换时批量创建与销毁上百个观察器实例
const observerCallbacks = new WeakMap<Element, () => void>()
let sharedObserver: IntersectionObserver | null = null

const getSharedObserver = (): IntersectionObserver | null => {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return null
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cb = observerCallbacks.get(entry.target)
            if (cb) {
              observerCallbacks.delete(entry.target)
              sharedObserver?.unobserve(entry.target)
              cb()
            }
          }
        }
      },
      { rootMargin: '200px' }
    )
  }
  return sharedObserver
}
</script>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import useConfig from '@/composables/useConfig'

const { itemLanguage } = useConfig()

const props = withDefaults(defineProps<XivFARImageProps>(), {
  lazy: true,
})

const containerRef = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)
const isLoaded = ref(false)
const loadFailed = ref(false)
const isIntersected = ref(!props.lazy)

let observedEl: HTMLElement | null = null

const checkImgComplete = () => {
  if (imgRef.value?.complete && imgRef.value.naturalWidth > 0) {
    isLoaded.value = true
  }
}

onMounted(() => {
  if (props.lazy && containerRef.value) {
    const observer = getSharedObserver()
    if (observer) {
      observedEl = containerRef.value
      observerCallbacks.set(observedEl, () => {
        observedEl = null
        isIntersected.value = true
        nextTick(checkImgComplete)
      })
      observer.observe(observedEl)
    } else {
      isIntersected.value = true
      nextTick(checkImgComplete)
    }
  } else {
    nextTick(checkImgComplete)
  }
})

onUnmounted(() => {
  if (observedEl) {
    observerCallbacks.delete(observedEl)
    sharedObserver?.unobserve(observedEl)
    observedEl = null
  }
})

const imgData = computed(() => {
  if (typeof props.src === 'string') {
    return {
      src: props.src,
      alt: props.alt || '-',
    }
  } else {
    return {
      src: props.src?.iconUrl || '',
      alt: props.alt || (props.src?.[`name_${itemLanguage.value}`] || '-')[0],
    }
  }
})

watch(
  () => imgData.value.src,
  (newSrc, oldSrc) => {
    if (newSrc !== oldSrc) {
      isLoaded.value = false
      loadFailed.value = false
      nextTick(checkImgComplete)
    }
  }
)

const onImageLoad = () => {
  isLoaded.value = true
}

const onImageLoadError = () => {
  loadFailed.value = true
}
</script>

<template>
  <div
    ref="containerRef"
    class="inline-flex shrink-0 items-center justify-center relative select-none overflow-hidden"
    :style="size ? `width: ${size}px; height: ${size}px;` : undefined"
  >
    <n-skeleton
      v-if="!loadFailed && !isLoaded"
      :width="size"
      :height="size"
      class="w-full h-full rounded shrink-0 absolute inset-0"
    />
    <img
      v-if="isIntersected && !loadFailed"
      ref="imgRef"
      alt="never"
      :draggable="false"
      :src="imgData.src"
      :width="size"
      :height="size"
      class="select-none w-full h-full object-contain"
      :class="{ 'opacity-0': !isLoaded }"
      @load="onImageLoad"
      @error="onImageLoadError"
    />
    <div
      v-if="loadFailed"
      class="inline-flex shrink-0 items-center justify-center select-none overflow-hidden text-base bg-sub rounded w-full h-full"
      :style="`font-size: ${(size ?? 14) / 2 + 1}px`"
    >
      {{ imgData.alt }}
    </div>
  </div>
</template>

<style scoped>
</style>