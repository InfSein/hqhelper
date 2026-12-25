<script lang="ts">
import {
  Comment,
  cloneVNode,
  defineComponent,
  h,
  onBeforeUnmount,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from 'vue'
import { NPopover } from 'naive-ui'
import ItemPopContent from './ItemPopContent.vue'
import { useResponsive } from '@/composables/useResponsive'
import type { ItemInfo } from '@/types/item'

const HOVER_ACTIVATE_DELAY_MS = 100

/**
 * 极轻量物品悬浮窗壳组件：
 * - 首次悬浮（保持 100ms 防抖）或点击前不挂载 n-popover 与内容组件，避免长列表同时创建数百个重型浮层实例；
 * - 禁用悬浮窗或物品 ID 失效时重置激活态，防止恢复时因 defaultShow 凭空批量弹出；
 * - 激活后交由 Naive UI NPopover 默认的 displayDirective="if" 管理内容生命周期，
 *   确保关闭过渡动画期间内容保持完整不塌缩，并在动画彻底结束后自动卸载内容释放订阅。
 */
export default defineComponent({
  name: 'ItemPop',
  props: {
    itemInfo: {
      type: Object as PropType<ItemInfo>,
      required: true,
    },
    popUseCustomWidth: Boolean,
    popCustomWidth: Number,
    popMaxWidth: String,
    popTrigger: String as PropType<'hover' | 'click' | 'manual'>,
    disablePop: Boolean,
    containerId: String,
  },
  setup(props, { slots }) {
    const { isMobile } = useResponsive()
    const activated = shallowRef(false)

    let hoverTimer: ReturnType<typeof setTimeout> | null = null
    let hoveredTarget: Element | null = null

    const clearHoverTimer = () => {
      if (hoverTimer !== null) {
        clearTimeout(hoverTimer)
        hoverTimer = null
      }
      hoveredTarget = null
    }

    // 禁用悬浮窗或物品 ID 归零时重置激活态，避免后续重新启用时凭空触发 defaultShow 弹出
    watch(
      () => [props.disablePop, props.itemInfo?.id] as const,
      ([disabled, itemId]) => {
        if (disabled || !itemId) {
          clearHoverTimer()
          activated.value = false
        }
      },
    )

    onBeforeUnmount(() => {
      clearHoverTimer()
    })

    const getEffectiveTrigger = () => props.popTrigger || (isMobile.value ? 'click' : 'hover')

    const handleActivateOnHover = (e: MouseEvent) => {
      if (getEffectiveTrigger() !== 'hover' || activated.value) return
      clearHoverTimer()
      hoveredTarget = e.currentTarget instanceof Element ? e.currentTarget : null
      hoverTimer = setTimeout(() => {
        const target = hoveredTarget
        hoverTimer = null
        hoveredTarget = null
        // 确认指针仍停留在触发元素上，避免快速划过或移出窗口后残留未关闭的悬浮窗
        if (target && (!target.isConnected || !target.matches(':hover'))) {
          return
        }
        activated.value = true
      }, HOVER_ACTIVATE_DELAY_MS)
    }

    const handleCancelPendingHover = () => {
      // 鼠标移出或按下点击时取消待激活定时器，防止快速点击在按钮重建瞬间丢失 click 事件
      clearHoverTimer()
    }

    const handleActivateOnClick = () => {
      if (getEffectiveTrigger() === 'click') {
        clearHoverTimer()
        activated.value = true
      }
    }

    const attachLazyHandlers = (vnodes: VNode[]): VNode[] => {
      let attached = false
      return vnodes.map(vnode => {
        if (!attached && vnode.type !== Comment) {
          attached = true
          return cloneVNode(vnode, {
            onMouseenter: handleActivateOnHover,
            onMouseleave: handleCancelPendingHover,
            onMousedown: handleCancelPendingHover,
            onClick: handleActivateOnClick,
          })
        }
        return vnode
      })
    }

    return () => {
      const triggerVNodes = slots.default?.() ?? []
      if (!props.itemInfo?.id || props.disablePop) {
        return triggerVNodes
      }

      if (!activated.value) {
        return attachLazyHandlers(triggerVNodes)
      }

      const effectiveTrigger = getEffectiveTrigger()
      return h(
        NPopover,
        {
          defaultShow: true,
          displayDirective: 'if',
          trigger: effectiveTrigger,
          placement: isMobile.value ? 'bottom' : 'right-start',
          width: props.popUseCustomWidth ? props.popCustomWidth : (isMobile.value ? 'trigger' : undefined),
          style: {
            maxWidth: props.popMaxWidth ?? (isMobile.value ? 'unset' : '290px'),
          },
        },
        {
          trigger: () => triggerVNodes,
          default: () => h(
            ItemPopContent,
            {
              itemInfo: props.itemInfo,
              containerId: props.containerId,
            },
            slots['extra-descriptions']
              ? { 'extra-descriptions': slots['extra-descriptions'] }
              : undefined,
          ),
        },
      )
    }
  },
})
</script>
