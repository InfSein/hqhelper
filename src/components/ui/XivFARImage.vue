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
// 记录本次会话已加载完成的图标地址，组件重建时直接渲染避免闪现占位块
const loadedImageUrls = new Set<string>()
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

const imgSrc = computed(() => {
  return typeof props.src === 'string' ? props.src : (props.src?.iconUrl || '')
})

const containerRef = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)
const initialLoaded = !!imgSrc.value && loadedImageUrls.has(imgSrc.value)
const isLoaded = ref(initialLoaded)
const loadFailed = ref(false)
const isIntersected = ref(!props.lazy || initialLoaded)

let observedEl: HTMLElement | null = null

const checkImgComplete = () => {
  if (imgRef.value?.complete && imgRef.value.naturalWidth > 0) {
    if (imgSrc.value) {
      loadedImageUrls.add(imgSrc.value)
    }
    isLoaded.value = true
  }
}

onMounted(() => {
  if (!isIntersected.value && props.lazy && containerRef.value) {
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

const clearObserver = () => {
  if (observedEl) {
    observerCallbacks.delete(observedEl)
    sharedObserver?.unobserve(observedEl)
    observedEl = null
  }
}

onUnmounted(() => {
  clearObserver()
})

const fallbackAlt = computed(() => {
  if (props.alt) return props.alt
  if (typeof props.src === 'string') return '-'
  return (props.src?.[`name_${itemLanguage.value}`] || '-')[0]
})

watch(
  imgSrc,
  (newSrc, oldSrc) => {
    if (newSrc !== oldSrc) {
      const cached = !!newSrc && loadedImageUrls.has(newSrc)
      isLoaded.value = cached
      loadFailed.value = false
      if (cached) {
        clearObserver()
        isIntersected.value = true
      }
      nextTick(checkImgComplete)
    }
  }
)

const onImageLoad = () => {
  if (imgSrc.value) {
    loadedImageUrls.add(imgSrc.value)
  }
  isLoaded.value = true
}

const onImageLoadError = () => {
  if (imgSrc.value) {
    loadedImageUrls.delete(imgSrc.value)
  }
  loadFailed.value = true
}
</script>

<template>
  <div
    ref="containerRef"
    class="inline-flex shrink-0 items-center justify-center relative select-none overflow-hidden"
    :style="size ? `width: ${size}px; height: ${size}px;` : undefined"
  >
    <span
      v-if="!loadFailed && !isLoaded"
      class="icon-placeholder w-full h-full rounded shrink-0 absolute inset-0 bg-bg-hover"
      aria-hidden="true"
    />
    <img
      v-if="isIntersected && !loadFailed"
      ref="imgRef"
      alt=""
      decoding="async"
      :draggable="false"
      :src="imgSrc"
      :width="size"
      :height="size"
      class="select-none w-full h-full object-contain"
      :class="{ 'opacity-0': !isLoaded }"
      @load="onImageLoad"
      @error="onImageLoadError"
    />
    <div
      v-if="loadFailed"
      class="inline-flex shrink-0 items-center justify-center select-none overflow-hidden bg-bg-hover text-sub rounded w-full h-full"
      :style="`font-size: ${(size ?? 14) / 2 + 1}px`"
    >
      {{ fallbackAlt }}
    </div>
  </div>
</template>

<style scoped>
.icon-placeholder {
  opacity: 0.7;
}
</style>
