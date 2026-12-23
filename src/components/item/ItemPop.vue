<script lang="ts">
import {
  Comment,
  Fragment,
  cloneVNode,
  defineComponent,
  h,
  inject,
  shallowRef,
  type PropType,
  type VNode,
} from 'vue'
import { NButton, NDrawer, NDrawerContent, NIcon, NPopover } from 'naive-ui'
import { MoreHorizOutlined } from '@vicons/material'
import ItemPopContent from './ItemPopContent.vue'
import { useLocale } from '@/composables/useLocale'
import { useResponsive } from '@/composables/useResponsive'
import {
  openGlobalItemContextMenu,
  shouldSuppressItemClick,
} from '@/composables/useGlobalItemContextMenu'
import {
  addToCurrentWorkflowKey,
  reverseRecipeLookupKey,
  focusRecipeKey,
} from '@/constants/vue-injects'
import type { ItemInfo } from '@/types/item'

/**
 * 极轻量物品悬浮窗壳组件：
 * - 首次悬浮或点击前不挂载 n-popover / n-drawer 与内容组件，避免长列表同时创建数百个重型浮层实例；
 * - 桌面端使用 NPopover，移动端切换为底部抽屉（Item Bottom Sheet），自带关闭与快捷操作菜单入口。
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
    popTrigger: String as PropType<"hover" | "click" | "manual">,
    disablePop: Boolean,
    containerId: String,
  },
  setup(props, { slots }) {
    const { t } = useLocale()
    const { isMobile } = useResponsive()
    const addToCurrentWorkflow = inject(addToCurrentWorkflowKey, undefined)
    const reverseRecipeLookup = inject(reverseRecipeLookupKey, undefined)
    const focusRecipe = inject(focusRecipeKey, undefined)

    const activated = shallowRef(false)
    const showMobileSheet = shallowRef(false)

    const getEffectiveTrigger = () => props.popTrigger || (isMobile.value ? 'click' : 'hover')

    const handleActivateOnHover = () => {
      if (!isMobile.value && getEffectiveTrigger() === 'hover') {
        activated.value = true
      }
    }

    const handleActivateOnClick = () => {
      if (shouldSuppressItemClick()) return
      if (getEffectiveTrigger() === 'click') {
        activated.value = true
        if (isMobile.value) {
          showMobileSheet.value = true
        }
      }
    }

    const openMoreActions = () => {
      showMobileSheet.value = false
      openGlobalItemContextMenu(0, 0, props.itemInfo, {
        containerId: props.containerId,
        addToCurrentWorkflow,
        reverseRecipeLookup,
        focusRecipe,
      })
    }

    const attachTriggerHandlers = (vnodes: VNode[], clickOnly = false): VNode[] => {
      let attached = false
      return vnodes.map(vnode => {
        if (!attached && vnode.type !== Comment) {
          attached = true
          return cloneVNode(vnode, clickOnly
            ? { onClick: handleActivateOnClick }
            : {
                onMouseenter: handleActivateOnHover,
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
        return attachTriggerHandlers(triggerVNodes)
      }

      // 移动端底部详情抽屉模式
      if (isMobile.value) {
        return h(Fragment, [
          ...attachTriggerHandlers(triggerVNodes, true),
          h(
            NDrawer,
            {
              show: showMobileSheet.value,
              'onUpdate:show': (val: boolean) => { showMobileSheet.value = val },
              placement: 'bottom',
              height: '74dvh',
              autoFocus: false,
              displayDirective: 'if',
            },
            {
              default: () => h(
                NDrawerContent,
                {
                  closable: true,
                  bodyContentStyle: { padding: '10px 14px calc(18px + var(--safe-bottom))' },
                },
                {
                  header: () => h(
                    'div',
                    { class: 'flex items-center justify-between w-full pr-2 gap-2' },
                    [
                      h('span', { class: 'font-bold text-app-base truncate' }, t('mobile.item_detail')),
                      h(
                        NButton,
                        {
                          secondary: true,
                          size: 'small',
                          onClick: openMoreActions,
                        },
                        {
                          icon: () => h(NIcon, { size: 16 }, { default: () => h(MoreHorizOutlined) }),
                          default: () => t('mobile.more_actions'),
                        },
                      ),
                    ],
                  ),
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
              ),
            },
          ),
        ])
      }

      const effectiveTrigger = getEffectiveTrigger()
      return h(
        NPopover,
        {
          defaultShow: true,
          displayDirective: 'if',
          trigger: effectiveTrigger,
          placement: 'right-start',
          width: props.popUseCustomWidth ? props.popCustomWidth : undefined,
          style: {
            maxWidth: props.popMaxWidth ?? '290px',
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
