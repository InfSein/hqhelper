import { ref, watch, type Ref } from 'vue'

/**
 * 首次显示前延迟挂载组件，避免未打开的异步弹窗在首屏提前拉取 chunk 与创建实例；
 * 首次打开后保持挂载以完整保留关闭过渡动画与二次打开体验。
 */
export function useLazyMount(visible: Ref<boolean>): Ref<boolean> {
  const mounted = ref(visible.value)
  if (!mounted.value) {
    const stop = watch(visible, (val) => {
      if (val) {
        mounted.value = true
        stop()
      }
    })
  }
  return mounted
}
