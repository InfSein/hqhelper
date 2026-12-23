<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import {
  FileCopyOutlined,
  OpenInNewFilled,
  JoinLeftOutlined,
  PlaylistAddOutlined,
  SearchRound,
  StarRound,
  StarBorderRound,
  AccessAlarmsOutlined,
  NotificationsRound,
  NotificationsNoneRound,
  MenuBookOutlined,
} from '@vicons/material'
import { getItemBaseInfo } from '@/tools/item'
import type { ItemInfo } from '@/types/item'
import {
  _VAR_GATHERCLOCK_MAX_STARRED,
  _VAR_GATHERCLOCK_MAX_SUBSCRIBED,
  fixWorkState as fixGatherClockWorkState,
} from '@/types/workstate/gatherclock'
import useConfig from '@/composables/useConfig'
import useUiTools from '@/composables/useUiTools'
import { useLocale } from '@/composables/useLocale'
import { useAppModals } from '@/composables/useAppModals'
import { useStore } from '@/store'
import { useResponsive } from '@/composables/useResponsive'
import XivFARImage from '@/components/ui/XivFARImage.vue'
import {
  copyItemContent,
  registerItemCopyNotifier,
  useGlobalItemContextMenuState,
} from '@/composables/useGlobalItemContextMenu'

const { t } = useLocale()
const { isMobile } = useResponsive()
const { joinItemsToWorkflow } = useAppModals()
const NAIVE_UI_MESSAGE = useMessage()
const { itemLanguage } = useConfig()
const { renderIcon } = useUiTools()
const store = useStore()
const route = useRoute()
const router = useRouter()

const {
  showDropdown,
  hasOpenedDropdown,
  dropdownX,
  dropdownY,
  activeItem,
  activeContext,
  closeGlobalItemContextMenu,
} = useGlobalItemContextMenuState()

onMounted(() => {
  registerItemCopyNotifier((ok, successMessage) => {
    if (!ok) {
      NAIVE_UI_MESSAGE.error(t('common.message.copy_failed_unexpected_error'))
    } else {
      NAIVE_UI_MESSAGE.success(successMessage ?? t('common.message.copy_succeed'))
    }
  })
})

const getItemDisplayName = (item: ItemInfo) => {
  return item[`name_${itemLanguage.value}`] || item.name_zh || item.name_ja || item.name_en || ''
}

const toggleGatherClockStar = (itemInfo: ItemInfo) => {
  const itemId = itemInfo.id
  if (!store.userConfig.gatherclock_cache_work_state) {
    store.userConfig.gatherclock_cache_work_state = fixGatherClockWorkState()
  }
  const gcState = store.userConfig.gatherclock_cache_work_state
  if (!gcState.starItems) gcState.starItems = []
  const idx = gcState.starItems.indexOf(itemId)
  if (idx >= 0) {
    gcState.starItems.splice(idx, 1)
    NAIVE_UI_MESSAGE.success(t('gather_clock.message.unstarred', { name: getItemDisplayName(itemInfo) }))
  } else {
    if (gcState.starItems.length >= _VAR_GATHERCLOCK_MAX_STARRED) {
      NAIVE_UI_MESSAGE.warning(t('gather_clock.message.star_limit_reached', { max: _VAR_GATHERCLOCK_MAX_STARRED }))
      return
    }
    gcState.starItems.push(itemId)
    NAIVE_UI_MESSAGE.success(t('gather_clock.message.starred', { name: getItemDisplayName(itemInfo) }))
  }
  store.updateUserConfig()
}

const toggleGatherClockSubscribe = (itemInfo: ItemInfo) => {
  const itemId = itemInfo.id
  if (!store.userConfig.gatherclock_cache_work_state) {
    store.userConfig.gatherclock_cache_work_state = fixGatherClockWorkState()
  }
  const gcState = store.userConfig.gatherclock_cache_work_state
  if (!gcState.subscribedItems) gcState.subscribedItems = []
  const idx = gcState.subscribedItems.indexOf(itemId)
  if (idx >= 0) {
    gcState.subscribedItems.splice(idx, 1)
    NAIVE_UI_MESSAGE.success(t('gather_clock.message.unsubscribed', { name: getItemDisplayName(itemInfo) }))
  } else {
    if (gcState.subscribedItems.length >= _VAR_GATHERCLOCK_MAX_SUBSCRIBED) {
      NAIVE_UI_MESSAGE.warning(t('gather_clock.message.subscribe_limit_reached', { max: _VAR_GATHERCLOCK_MAX_SUBSCRIBED }))
      return
    }
    gcState.subscribedItems.push(itemId)
    NAIVE_UI_MESSAGE.success(t('gather_clock.message.subscribed', { name: getItemDisplayName(itemInfo) }))
  }
  store.updateUserConfig()
}

const dropdownOptions = computed(() => {
  if (!hasOpenedDropdown.value) return []
  const itemInfo = activeItem.value
  if (!itemInfo?.id) return []
  const ctx = activeContext.value
  const itemCraftInfo = itemInfo.craftInfo || getItemBaseInfo(itemInfo.id)?.craftInfo
  const hasRecipe = !!itemCraftInfo?.recipeId
  const isGatherClockItem = !!(itemInfo.id && itemInfo.gatherInfo?.timeLimitInfo?.length)

  const handleCopy = (content: string, successMessage?: string) => {
    void copyItemContent(content, successMessage, ctx.containerId)
  }

  return [
    {
      label: t('common.copy_item_name'),
      key: 'copy-item-name',
      icon: renderIcon(FileCopyOutlined),
      click: () => {
        const copyContent = itemInfo[`name_${itemLanguage.value}`]
        handleCopy(copyContent, t('common.message.copied_with_content', copyContent))
      },
    },
    {
      label: t('item.text.context_title.copy'),
      key: 'copy-other-names',
      children: [
        {
          label: t('common.copy_item_zh_name'),
          key: 'copy-zh',
          show: itemLanguage.value !== 'zh',
          click: () => handleCopy(itemInfo.name_zh),
        },
        {
          label: t('common.copy_item_ja_name'),
          key: 'copy-ja',
          show: itemLanguage.value !== 'ja',
          click: () => handleCopy(itemInfo.name_ja),
        },
        {
          label: t('common.copy_item_en_name'),
          key: 'copy-en',
          show: itemLanguage.value !== 'en',
          click: () => handleCopy(itemInfo.name_en),
        },
        {
          label: t('preference.shared.option.copy_isearch_macro'),
          key: 'copy-isearch-macro',
          click: () => {
            const name = itemInfo[`name_${itemLanguage.value}`]
            const copyContent = `/isearch "${name}"`
            handleCopy(copyContent, t('common.message.copied_with_content', copyContent))
          },
        },
      ],
    },
    {
      type: 'divider',
      key: 'd-star',
      show: hasRecipe || (!!ctx.reverseRecipeLookup && itemInfo.id >= 100),
    },
    {
      label: t('item.text.view_recipe'),
      key: 'view-recipe',
      show: !!ctx.focusRecipe && hasRecipe,
      icon: renderIcon(MenuBookOutlined),
      click: () => {
        ctx.focusRecipe?.(itemInfo.craftInfo ? itemInfo : (getItemBaseInfo(itemInfo.id) || itemInfo))
      },
    },
    {
      label: store.userConfig.notebook_starred_recipes.includes(itemInfo.id)
        ? t('workflow.notebook_starred.unstar_recipe')
        : t('workflow.notebook_starred.star_recipe'),
      key: 'toggle-star-recipe',
      show: hasRecipe,
      icon: renderIcon(
        store.userConfig.notebook_starred_recipes.includes(itemInfo.id)
          ? StarRound
          : StarBorderRound
      ),
      click: () => {
        const starredList = store.userConfig.notebook_starred_recipes
        const idx = starredList.indexOf(itemInfo.id)
        if (idx >= 0) {
          starredList.splice(idx, 1)
        } else {
          if (starredList.length >= 100) {
            NAIVE_UI_MESSAGE.warning(t('workflow.notebook_starred.max_reached', { max: 100 }))
            return
          }
          starredList.push(itemInfo.id)
        }
        store.updateUserConfig()
      },
    },
    {
      label: t('item.text.reverse_recipe_lookup'),
      key: 'reverse-recipe-lookup',
      show: !!ctx.reverseRecipeLookup && itemInfo.id >= 100,
      icon: renderIcon(SearchRound),
      click: () => {
        ctx.reverseRecipeLookup?.(itemInfo)
      },
    },
    {
      type: 'divider',
      key: 'd-gatherclock',
      show: isGatherClockItem,
    },
    {
      label: t('common.appfunc.gather_clock'),
      key: 'gather-clock-group',
      show: isGatherClockItem,
      icon: renderIcon(AccessAlarmsOutlined),
      children: [
        {
          label: store.userConfig.gatherclock_cache_work_state?.starItems?.includes(itemInfo.id)
            ? t('gather_clock.text.un_star')
            : t('gather_clock.text.star'),
          key: 'toggle-gatherclock-star',
          icon: renderIcon(
            store.userConfig.gatherclock_cache_work_state?.starItems?.includes(itemInfo.id)
              ? StarRound
              : StarBorderRound
          ),
          click: () => toggleGatherClockStar(itemInfo),
        },
        {
          label: store.userConfig.gatherclock_cache_work_state?.subscribedItems?.includes(itemInfo.id)
            ? t('gather_clock.text.unsubscribe')
            : t('gather_clock.text.subscribe'),
          key: 'toggle-gatherclock-subscribe',
          icon: renderIcon(
            store.userConfig.gatherclock_cache_work_state?.subscribedItems?.includes(itemInfo.id)
              ? NotificationsRound
              : NotificationsNoneRound
          ),
          click: () => toggleGatherClockSubscribe(itemInfo),
        },
        {
          label: t('gather_clock.text.view_in_gather_clock'),
          key: 'view-in-gatherclock',
          show: route?.path !== '/gatherclock',
          icon: renderIcon(OpenInNewFilled),
          click: () => {
            router.push({
              path: '/gatherclock',
              query: { item: String(itemInfo.id) },
            })
          },
        },
      ],
    },
    {
      type: 'divider',
      key: 'd1',
      show: !!itemInfo?.craftInfo?.recipeId,
    },
    {
      label: t('workflow.text.join_in_workflow'),
      key: 'join-to-workflow',
      show: !!itemInfo?.craftInfo?.recipeId,
      icon: renderIcon(JoinLeftOutlined),
      click: () => {
        joinItemsToWorkflow({
          [itemInfo.id]: 1,
        })
      },
    },
    {
      label: t('workflow.text.join_in_curr_workflow'),
      key: 'join-to-curr-workflow',
      show: !!ctx.addToCurrentWorkflow && !!itemInfo?.craftInfo?.recipeId,
      icon: renderIcon(PlaylistAddOutlined),
      click: () => {
        ctx.addToCurrentWorkflow?.(itemInfo.id)
      },
    },
    {
      type: 'divider',
      key: 'd3',
    },
    {
      label: t('common.open_in.huijiwiki2'),
      key: 'open-in-hjwiki',
      icon: renderIcon(OpenInNewFilled),
      click: () => {
        window.open(`https://ff14.huijiwiki.com/wiki/物品:${itemInfo.name_zh}`)
      },
    },
    {
      label: t('item.text.context_title.openin'),
      key: 'openin-group',
      children: [
        {
          label: t('common.open_in.garland2'),
          key: 'open-in-garland',
          click: () => {
            const domain = itemLanguage.value === 'zh' ? 'garlandtools.cn' : 'www.garlandtools.org'
            window.open(`https://${domain}/db/#item/${itemInfo.id}`)
          },
        },
        {
          label: t('common.open_in.gamer_escape'),
          key: 'open-in-gamerescape',
          click: () => {
            window.open(`https://ffxiv.gamerescape.com/wiki/${itemInfo.name_en.replace(' ', '_')}`)
          },
        },
        {
          label: t('common.open_in.universalis'),
          key: 'open-in-universalis',
          click: () => {
            window.open(`https://universalis.app/market/${itemInfo.id}`)
          },
        },
        {
          type: 'divider',
          key: 'openin-group__d1',
          show: !!itemInfo?.craftInfo?.recipeId,
        },
        {
          label: t('item.text.simulate_craft_bestcraft'),
          key: 'open-in-bestcraft',
          show: !!itemInfo?.craftInfo?.recipeId,
          click: () => {
            window.open(`https://tnze.yyyy.games/#/recipe?recipeId=${itemInfo?.craftInfo?.recipeId}`)
          },
        },
        {
          label: t('item.text.simulate_craft_teamcraft'),
          key: 'open-in-teamcraft',
          show: !!itemInfo?.craftInfo?.recipeId,
          click: () => {
            window.open(`https://ffxivteamcraft.com/simulator/${itemInfo.id}/${itemInfo?.craftInfo?.recipeId}`)
          },
        },
        {
          type: 'divider',
          key: 'openin-group__d2',
          show: !!itemInfo.isFishingItem,
        },
        {
          label: t('common.open_in.angler_search'),
          key: 'open-in-angler',
          show: !!itemInfo.isFishingItem,
          click: () => {
            const langMap: Record<string, string> = { zh: 'cn', ja: 'jp', en: 'en' }
            const lang = langMap[itemLanguage.value] ?? itemLanguage.value
            const name = getItemDisplayName(itemInfo)
            window.open(`https://${lang}.ff14angler.com/?search=${name}`)
          },
        },
        {
          label: t('common.open_in.ffmomola'),
          key: 'open-in-momola',
          show: !!itemInfo.isFishingItem,
          click: () => {
            window.open(`https://fish.ffmomola.com/ng/#/wiki/fish/${itemInfo.id}`)
          },
        },
      ],
    },
  ]
})

interface MobileActionGroup {
  title?: string
  items: { key: string; label: string; icon?: () => any; click?: () => void }[]
}

/** 移动端拍平嵌套子菜单为分组列表，消除触屏级联菜单溢出屏幕的问题 */
const mobileActionGroups = computed<MobileActionGroup[]>(() => {
  if (!isMobile.value || !hasOpenedDropdown.value) return []
  const groups: MobileActionGroup[] = []
  let currentGroup: MobileActionGroup = { items: [] }

  const flushCurrent = () => {
    if (currentGroup.items.length) {
      groups.push(currentGroup)
      currentGroup = { items: [] }
    }
  }

  for (const opt of dropdownOptions.value as any[]) {
    if (opt.show === false) continue
    if (opt.type === 'divider') {
      flushCurrent()
      continue
    }
    if (Array.isArray(opt.children)) {
      const visibleChildren = opt.children.filter((c: any) => c.show !== false && c.type !== 'divider')
      if (visibleChildren.length) {
        flushCurrent()
        groups.push({
          title: opt.label,
          items: visibleChildren.map((c: any) => ({
            key: c.key,
            label: c.label,
            icon: c.icon,
            click: c.click,
          })),
        })
      }
    } else {
      currentGroup.items.push({
        key: opt.key,
        label: opt.label,
        icon: opt.icon,
        click: opt.click,
      })
    }
  }
  flushCurrent()
  return groups
})

const handleSelect = (_key: string | number, option: any) => {
  closeGlobalItemContextMenu()
  option?.click?.()
}

const handleMobileActionClick = (item: { click?: () => void }) => {
  closeGlobalItemContextMenu()
  item.click?.()
}
</script>

<template>
  <template v-if="hasOpenedDropdown">
    <n-drawer
      v-if="isMobile"
      :show="showDropdown"
      placement="bottom"
      height="auto"
      :style="{ maxHeight: '78dvh' }"
      :auto-focus="false"
      @update:show="(val: boolean) => { if (!val) closeGlobalItemContextMenu() }"
    >
      <n-drawer-content
        closable
        :body-content-style="{ padding: '8px 14px calc(16px + var(--safe-bottom))' }"
      >
        <template #header>
          <div v-if="activeItem" class="flex items-center gap-2 min-w-0 pr-2">
            <XivFARImage :size="22" :src="activeItem" class="shrink-0" />
            <span class="font-bold text-app-base truncate">{{ getItemDisplayName(activeItem) }}</span>
          </div>
        </template>
        <div class="flex flex-col gap-3">
          <div v-for="(group, gIdx) in mobileActionGroups" :key="gIdx" class="flex flex-col gap-1">
            <div v-if="group.title" class="text-app-xs font-semibold text-sub px-2 pt-1 select-none">
              {{ group.title }}
            </div>
            <n-button
              v-for="act in group.items"
              :key="act.key"
              quaternary
              class="mobile-sheet-action-btn"
              @click="handleMobileActionClick(act)"
            >
              <template v-if="act.icon" #icon>
                <component :is="act.icon" />
              </template>
              <span class="truncate">{{ act.label }}</span>
            </n-button>
          </div>
        </div>
      </n-drawer-content>
    </n-drawer>
    <n-dropdown
      v-else
      size="small"
      placement="bottom-start"
      trigger="manual"
      :x="dropdownX"
      :y="dropdownY"
      :options="dropdownOptions"
      :show="showDropdown"
      :on-clickoutside="closeGlobalItemContextMenu"
      @select="handleSelect"
    />
  </template>
</template>

<style scoped>
.mobile-sheet-action-btn {
  justify-content: flex-start;
  min-height: 44px;
  padding: 0 12px;
  width: 100%;
}
</style>
