<script lang="ts" setup>
import {
  OpenInNewFilled,
  RefreshOutlined,
  TableViewFilled,
} from '@vicons/material'
import ItemSpan from './ItemSpan.vue'
import ItemRemark from './ItemRemark.vue'
import ItemInfoHeader from './ItemInfoHeader.vue'
import ItemSubmissionReward from './ItemSubmissionReward.vue'
import TradeNpcButton from './TradeNpcButton.vue'
import HelpButton from '@/components/ui/HelpButton.vue'
import XivFARImage from '@/components/ui/XivFARImage.vue'
import LocationSpan from '@/components/map/LocationSpan.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import useConfig from '@/composables/useConfig'
import { useAppModals } from '@/composables/useAppModals'
import { useEorzeaTime } from '@/composables/useEorzeaTime'
import { useResponsive } from '@/composables/useResponsive'
import { useItemLocale } from '@/composables/useItemLocale'
import { XivItemRemarks, XivJobs, XivUnpackedNpcs } from '@/assets/data'
import { ensureItemDescLoaded, getItemDesc } from '@/assets/data/loader'
import { getItemInfo } from '@/tools/item'
import { calculateGatherThresholds } from '@/tools/item/gather'
import type { ItemInfo } from '@/types/item'
import { handleGetPriceError } from '@/tools/error'
import { getItemPriceInfo } from '@/tools/item/price'

const store = useStore()
const { t } = useLocale()
const NAIVE_UI_MESSAGE = useMessage()
const { isMobile } = useResponsive()
const { currentET } = useEorzeaTime()
const { showItemPriceDetail, displayMatchedMacrosModal } = useAppModals()
const {
  uiLanguage, itemLanguage,
} = useConfig()
const {
  getItemTypeName,
  getJobName,
  getAttrName,
  getPlaceName,
  getPlaceNameById,
  getNpcName,
  getPriceTypeName,
} = useItemLocale()

interface ItemPopProps {
  /** 道具信息 */
  itemInfo: ItemInfo

  /** 悬浮窗使用自定义宽度 */
  popUseCustomWidth?: boolean;
  /** 悬浮窗的自定义宽度，必须同时设置`popUseCustomWidth`才能生效 */
  popCustomWidth?: number;
  /** 悬浮窗的最大宽度 */
  popMaxWidth?: string;
  /** 手动指定悬浮窗的触发方式 */
  popTrigger?: 'hover' | 'click' | 'manual'

  /** 是否禁用物品信息提示框(可选,默认false) */
  disablePop?: boolean;

  /** 物品按钮所处容器的ID，在模态框等场景时必须传递，否则无法正常复制物品名 */
  containerId?: string
}
const props = defineProps<ItemPopProps>()

const showItemHqAttr = ref(true)
const popScrolling = ref(false)

onMounted(() => {
  if (!itemHasHQ.value) {
    showItemHqAttr.value = false
  }
})

const handlePopShow = (show: boolean) => {
  if (show) {
    ensureItemDescLoaded(itemLanguage.value).catch(err => {
      console.warn('[ItemPop] 按需加载物品描述失败:', err)
    })
  }
}

const getItemDescriptions = () => {
  let description = ''
  switch (itemLanguage.value) {
    case 'ja':
      description = props.itemInfo.descJA || getItemDesc(props.itemInfo.id, 'ja'); break
    case 'en':
      description = props.itemInfo.descEN || getItemDesc(props.itemInfo.id, 'en'); break
    case 'zh':
    default:
      description = props.itemInfo.descZH || getItemDesc(props.itemInfo.id, 'zh')
  }

  // * 处理特殊字符(好像只有E端有)
  // 处理颜色字符
  description = description.replace(/\{\{color\|id=(\d+)\|([^}]+)\}\}/g, (match, id, text) => {
    let color = ''
    if (id == 504) color = 'var(--app-color-warning)'

    if (color) {
      return `<span style="color: ${color}">${text}</span>`
    } else {
      return text
    }
  })
  // 处理斜体
  description = description.replace(/\{\{Italic\|([^}]*)\}\}/g, '<span class="italic">$1</span>')

  const descs = description.split('<br>')
  return `<p>${descs.join('</p><p>')}</p>`
}
const itemHasHQ = computed(() => {
  if (props.itemInfo.tempAttrsProvided?.length) {
    return props.itemInfo.tempAttrsProvided.every(subArr => subArr[1])
  }
  if (props.itemInfo.attrsProvided?.length) {
    return props.itemInfo.attrsProvided.every(subArr => subArr[2] > 0)
  }
  if (props.itemInfo.autoAttack?.length) {
    return props.itemInfo.autoAttack[1] > 0
  }
  return false
})
const showHqSwitcherInHeader = computed(() => {
  return Boolean(
    props.itemInfo.attrsProvided?.length
    || props.itemInfo.autoAttack?.length
    || itemTempAttrTexts.value.length
  )
})
/** 需在装备属性模块右上角单独显示的特殊词条ID：物理/魔法基本性能(12/13)、攻击间隔(14)、格挡发动力/性能(17/18)、物理/魔法防御力(21/24) */
const SPECIAL_ARMOR_ATTR_IDS = new Set([12, 13, 14, 17, 18, 21, 24])
const specialArmorAttrs = computed(() => {
  const attrs: { key: string; name: string; value: string }[] = []
  if (props.itemInfo.attrsProvided?.length) {
    props.itemInfo.attrsProvided
      .filter(attr => SPECIAL_ARMOR_ATTR_IDS.has(attr[0]))
      .forEach(attr => {
        const attrId = attr[0]
        const rawVal = showItemHqAttr.value ? (attr[2] || attr[1]) : attr[1]
        const value = attrId === 14 ? Number(rawVal).toFixed(2) : String(rawVal)
        // 在基本性能(12/13)之后、攻击间隔(14)之前插入物理自动攻击
        if (attrId === 14 && props.itemInfo.autoAttack?.length) {
          const [aaNq, aaHq] = props.itemInfo.autoAttack
          const aaVal = showItemHqAttr.value ? (aaHq || aaNq) : aaNq
          attrs.push({
            key: 'attr-special-aa',
            name: t('item.text.physical_auto_attack'),
            value: Number(aaVal).toFixed(2),
          })
        }
        attrs.push({
          key: `attr-special-${attrId}`,
          name: getAttrName(attrId),
          value,
        })
      })
  }
  // 兜底：若存在物理自动攻击但不存在攻击间隔(14)，仍补充展示
  if (
    props.itemInfo.autoAttack?.length
    && !attrs.some(a => a.key === 'attr-special-aa')
  ) {
    const [aaNq, aaHq] = props.itemInfo.autoAttack
    const aaVal = showItemHqAttr.value ? (aaHq || aaNq) : aaNq
    attrs.push({
      key: 'attr-special-aa',
      name: t('item.text.physical_auto_attack'),
      value: Number(aaVal).toFixed(2),
    })
  }
  return attrs
})
const normalArmorAttrs = computed(() => {
  if (!props.itemInfo.attrsProvided?.length) return []
  return props.itemInfo.attrsProvided
    .filter(attr => !SPECIAL_ARMOR_ATTR_IDS.has(attr[0]))
    .map(attr => {
      const attrId = attr[0]
      const rawVal = showItemHqAttr.value ? (attr[2] || attr[1]) : attr[1]
      return {
        id: attrId,
        text: `${getAttrName(attrId)} +${rawVal}`,
      }
    })
})
const itemTempAttrTexts = computed(() : string[] => {
  if (!props.itemInfo.tempAttrsProvided?.length) {
    return []
  }
  return props.itemInfo.tempAttrsProvided
    .map(attr => buildAttrText(attr, showItemHqAttr.value))
    .filter(x => !!x)

  function buildAttrText(attr: number[], hq: boolean) {
    const attrId = attr[0]
    const attrPercent = hq ? attr[4] : attr[2]
    const attrMax = hq ? attr[5] : attr[3]
    if (!attrMax) return ''
    switch (attrId) {
      case 7: // 体力
      case 8: // 魔力
        return t('item.text.medicine_recovery_info', [getAttrName(attrId), attrPercent, attrMax])
      default:
        return `${getAttrName(attrId)} +${attrPercent}% ${t('common.quoted_maximum', attrMax)}`
    }
  }
})
const itemGatherDifficulty = computed(() => {
  if (!props.itemInfo.gatherInfo?.difficulty) return undefined
  return calculateGatherThresholds(
    props.itemInfo.gatherInfo.difficulty,
    props.itemInfo.collectable,
    t,
  )
})
const itemCraftRequires = computed(() => {
  const requires : {
    id: number
    count: number
  }[] = []
  if (store.userConfig.item_pop_craft_show_crystals) {
    requires.push(...props.itemInfo.craftRequireCrystals)
  }
  requires.push(...props.itemInfo.craftRequires)
  return requires
})
interface RenderedTradeCost {
  costId: number
  costCount: number
  receiveCount: number
  receive2Id?: number
  receive2Count?: number
  cost2Id?: number
  cost2Count?: number
  cost3Id?: number
  cost3Count?: number
  npc?: number
  level: number // 嵌套层级，方便渲染缩进或分隔
}
const tradeCostList = computed(() => {
  const result: RenderedTradeCost[] = []
  let current = props.itemInfo.tradeInfo
  let level = 0

  while (current) {
    result.push({
      costId: current.costId,
      costCount: current.costCount,
      receiveCount: current.receiveCount,
      receive2Id: current.receive2Id,
      receive2Count: current.receive2Count,
      cost2Id: current.cost2Id,
      cost2Count: current.cost2Count,
      cost3Id: current.cost3Id,
      cost3Count: current.cost3Count,
      npc: current.npc && XivUnpackedNpcs[current.npc] ? current.npc : undefined,
      level,
    })
    current = current.tradeAlter
    level++
  }

  return result
})
const getTradeItemMaxWidth = (index: number, hasNpcButton: boolean) => {
  if (hasNpcButton) {
    if (index > 0) {
      return uiLanguage.value === 'ja' ? '168px' : '192px'
    }
    return '210px'
  }
  if (index > 0) {
    return uiLanguage.value === 'ja' ? '185px' : '210px'
  }
  return '230px'
}
const shopInfo = computed(() => {
  return props.itemInfo.gilShopInfo
})
const shopNpc = computed(() => {
  if (!shopInfo.value?.npc) return undefined
  return XivUnpackedNpcs[shopInfo.value.npc]
})
const shopNpcName = computed(() => {
  if (!shopNpc.value) return undefined
  return getNpcName(shopNpc.value)
})
const shopNpcLocation = computed(() => {
  if (!shopNpc.value?.coords || !shopNpc.value?.place) return undefined
  return {
    placeId: shopNpc.value.place,
    placeName: getPlaceNameById(shopNpc.value.place),
    coordinateX: shopNpc.value.coords.x,
    coordinateY: shopNpc.value.coords.y,
  }
})
const timeCanGather = (timeLimit: {start: string, end: string}) => {
  try {
    const parseTime = (time: string) => time.split(':').reduce((acc, val, idx) => acc + parseInt(val) * [60, 1][idx], 0)
    const s = parseTime(timeLimit.start)
    const e = parseTime(timeLimit.end)
    const c = currentET.value.hour * 60 + currentET.value.minute
    if (c >= s && c <= e) {
      return t('item.text.timelimited_gatherable')
    }
  } catch (err) {
    console.error(err)
  }
  return ''
}

const openInBestCraft = () => {
  window.open(`https://tnze.yyyy.games/#/recipe?recipeId=${props.itemInfo?.craftInfo?.recipeId}`)
}

const matchedMacros = computed(() => {
  const craftInfo = props.itemInfo?.craftInfo
  if (!craftInfo || !props.itemInfo?.craftRequires?.length) return []
  const { durability, progress, quality } = craftInfo
  if (!durability || !progress || !quality) return []

  const recordedMacros = store.userConfig.macromanage_cache_work_state?.recordedCraftMacros ?? []
  return recordedMacros.filter(macro => {
    return macro.recipeDifficulties?.some(d =>
      d.durability === durability && d.progress === progress && d.quality === quality
    )
  })
})

const openMatchedMacrosModal = () => {
  const craftInfo = props.itemInfo?.craftInfo
  if (!craftInfo) return
  displayMatchedMacrosModal({
    itemInfo: props.itemInfo,
    targetDifficulty: {
      durability: craftInfo.durability,
      progress: craftInfo.progress,
      quality: craftInfo.quality,
    },
    matchedMacros: matchedMacros.value,
  })
}

const itemPriceInfo = computed(() => {
  const priceInfo = store.funcConfig.cache_item_prices[props.itemInfo.id]
  const havePrice = !!priceInfo

  // 计算上次更新时间
  let lastUpdate = t('common.never'); let priceExpired = false
  if (priceInfo) {
    const lastUpdateTS = priceInfo.updateTime
    const diff = Math.floor((Date.now() - lastUpdateTS) / 1000)
    if (diff < 60) {
      lastUpdate = t('common.just_now')
    } else if (diff < 3600) {
      lastUpdate = t('common.val_minutes_ago', Math.floor(diff / 60))
    } else if (diff < 86400) {
      lastUpdate = t('common.val_hours_ago', Math.floor(diff / 3600))
    } else {
      lastUpdate = t('common.val_days_ago', Math.floor(diff / 86400))
    }
    priceExpired = (Date.now() - lastUpdateTS) > store.funcConfig.universalis_expireTime
  }

  // 组装各个类型的价格
  const prices = store.funcConfig.universalis_poppricetypes.map(priceType => {
    const priceNq = Math.floor(priceInfo?.[`${priceType}NQ`] ?? 0)
    const priceHq = Math.floor(priceInfo?.[`${priceType}HQ`] ?? 0)
    const tooltipForNoPrice = t('item.price.no_price') + '\n' + t('item.price.no_price_reason')
    const styleForNoPrice = 'cursor: help; text-decoration: underline dashed gray;'
    let priceStrNq = priceNq.toLocaleString(), priceStrHq = priceHq.toLocaleString()
    let tipNq = '', tipHq = '', styleNq = '', styleHq = ''
    if (!priceNq) {
      priceStrNq = '???'
      tipNq = tooltipForNoPrice; styleNq = styleForNoPrice
    }
    if (!priceHq) {
      priceStrHq = '???'
      tipHq = tooltipForNoPrice; styleHq = styleForNoPrice
    }
    return {
      name: getPriceTypeName(priceType),
      priceStrNq, priceStrHq,
      priceNq, tipNq, styleNq,
      priceHq, tipHq, styleHq
    }
  })

  return {
    havePrice, lastUpdate, priceExpired, prices
  }
})
const refreshingItemPrice = ref(false)
const refreshItemPrice = async () => {
  if (refreshingItemPrice.value) {
    NAIVE_UI_MESSAGE.info(t('item.price.refreshing'))
    return
  }
  refreshingItemPrice.value = true
  try {
    const itemPrices = await getItemPriceInfo(props.itemInfo.id, store.funcConfig.universalis_server)
    Object.keys(itemPrices).forEach(id => {
      const itemID = Number(id)
      store.funcConfig.cache_item_prices[itemID] = itemPrices[itemID]
    })
    store.updateFuncConfig()
    NAIVE_UI_MESSAGE.success(t('item.price.update_succeed'))
  } catch (error: any) {
    const errMsg = handleGetPriceError(error, t)
    NAIVE_UI_MESSAGE.error(t('common.message.get_price_failed') + '\n' + errMsg)
  }
  refreshingItemPrice.value = false
}
const showPriceDetailModal = () => {
  showItemPriceDetail([props.itemInfo])
}

const innerPopTrigger = computed(() => {
  if (!isMobile.value && store.userConfig.click_to_show_pop_in_span) {
    return 'click'
  } else {
    return undefined
  }
})
const handleOnScroll = (e: Event) => {
  const target = e.target as HTMLElement
  popScrolling.value = target.scrollTop > 0
}
</script>

<template>
  <n-popover
    v-if="itemInfo.id && !disablePop"
    :trigger="popTrigger || (isMobile ? 'click' : 'hover')"
    :placement="isMobile ? 'bottom' : 'right-start'"
    :width="popUseCustomWidth ? popCustomWidth : (isMobile ? 'trigger' : undefined)"
    :style="{
      maxWidth: popMaxWidth ?? (isMobile ? 'unset' : '290px'),
    }"
    @update:show="handlePopShow"
  >
    <template #trigger>
      <slot />
    </template>
    <div class="select-text mb-2" @mousedown.stop>
      <ItemInfoHeader
        :item-info="itemInfo"
        :show-hq-switcher="showHqSwitcherInHeader"
        v-model:hq="showItemHqAttr"
        :hq-readonly="!itemHasHQ"
      />
      <div
        v-if="specialArmorAttrs.length"
        class="flex flex-wrap justify-end gap-x-2.5 gap-y-1 mt-2 leading-tight"
      >
        <div
          v-for="attr in specialArmorAttrs"
          :key="attr.key"
          class="relative flex flex-col items-end text-right"
        >
          <div class="text-app-xs">{{ attr.name }}</div>
          <div class="text-app-lg z-1">{{ attr.value }}</div>
          <div class="absolute bottom-px w-full h-1 bg-bg-hover rounded-xs z-0" />
        </div>
      </div>
      <div class="item-level">{{ t('item.text.item_level_with_val', itemInfo.itemLevel) }}</div>
      <n-divider class="item-divider" />
      <!-- 版本/ID等 -->
      <div class="item-attributes" :class="{ scrolling: popScrolling }">
        <div class="item-attribute">
          <XivFARImage
            class="item-icon"
            :src="itemInfo.uiTypeIconUrl"
            :size="14"
          />
          <p>{{ getItemTypeName(itemInfo) }}</p>
        </div>
        <div class="item-attribute">
          Patch {{ itemInfo.patch }}
        </div>
        <div class="item-attribute">
          {{ itemInfo.id }}
        </div>
      </div>
      <n-scrollbar class="max-h-110" @scroll="handleOnScroll">
        <!-- 抬头 -->
        <div class="item-descriptions">
          <!-- 游戏内物品描述 -->
          <div class="main-descriptions" v-html="getItemDescriptions()"></div>
          <!-- 装备属性 -->
          <div class="description-block" v-if="normalArmorAttrs.length">
            <div class="title">
              {{ t('common.armor_attr') }}
            </div>
            <n-divider class="item-divider" />
            <div class="content armor">
              <div
                class="item"
                v-for="attr in normalArmorAttrs"
                :key="'attr-normal-' + attr.id"
              >
                <div>{{ attr.text }}</div>
              </div>
            </div>
            <div v-if="isMobile" class="content extra">
              ※ {{ t('item.text.curr_show_hqornq', [(showItemHqAttr ? 'HQ' : 'NQ')]) }}
            </div>
          </div>
          <!-- 使用效果(食物/爆发药) -->
          <div class="description-block" v-if="itemTempAttrTexts.length">
            <div class="title">
              {{ t('common.effect') }}
            </div>
            <n-divider class="item-divider" />
            <div class="content">
              <div class="item" v-for="(attrText, atIndex) in itemTempAttrTexts" :key="'temp-attr-' + atIndex">
                <div>{{ attrText }}</div>
              </div>
            </div>
            <div v-if="isMobile" class="content extra">
              ※ {{ t('item.text.curr_show_hqornq', [(showItemHqAttr ? 'HQ' : 'NQ')]) }}
            </div>
          </div>
          <!-- 精选信息 -->
          <div class="description-block" v-if="itemInfo.canReduceFrom?.length || itemInfo.canReduceTo">
            <div class="title">{{ t('common.reduce') }}</div>
            <n-divider class="item-divider" />
            <div class="content" v-if="itemInfo.canReduceFrom?.length">
              <div>{{ t('item.text.reduce_info') }}</div>
              <div class="item" v-for="(reduce, reduceIndex) in itemInfo.canReduceFrom" :key="'reduce-' + reduceIndex">
                <ItemSpan :item-info="getItemInfo(reduce)" :container-id="containerId" />
              </div>
            </div>
            <div class="content" v-else-if="itemInfo.canReduceTo">
              <div>{{ t('item.text.reduce_can_get') }}</div>
              <div class="item">
                <ItemSpan :item-info="getItemInfo(itemInfo.canReduceTo)" :container-id="containerId" hide-pop-icon />
              </div>
            </div>
          </div>
          <!-- 笔记 -->
          <div class="description-block" v-if="uiLanguage === 'zh' && XivItemRemarks[itemInfo.id]?.length">
            <div class="title">笔记</div>
            <n-divider class="item-divider" />
            <div class="content">
              <ItemRemark
                :remarks="XivItemRemarks[itemInfo.id]"
                style="line-height: 1.2;"
                :pop-trigger="innerPopTrigger"
              />
            </div>
          </div>
          <!-- 采集 -->
          <div class="description-block" v-if="itemInfo.gatherInfo || itemInfo.isFishingItem">
            <div class="title">
              {{ t('common.gather') }}
              <div v-if="itemInfo.gatherInfo" class="extra">
                <XivFARImage
                  class="icon"
                  :src="XivJobs[itemInfo.gatherInfo.jobId].job_icon_url"
                  :size="12"
                />
                <p v-if="itemInfo.gatherInfo.level !== itemInfo.gatherInfo.nodelevel">
                  {{ t('item.text.gather_level_info', {
                    lv: itemInfo.gatherInfo.level,
                    job: getJobName(XivJobs[itemInfo.gatherInfo.jobId])
                  }) }}
                </p>
                <p v-else>{{ getJobName(XivJobs[itemInfo.gatherInfo.jobId]) }}</p>
              </div>
              <div v-if="itemInfo.gatherInfo?.[`gntype_${uiLanguage}`]" class="extra">
                {{ ' - ' }}
                {{ itemInfo.gatherInfo[`gntype_${uiLanguage}`] }}
              </div>
            </div>
            <n-divider class="item-divider" />
            <div class="content" v-if="itemInfo.gatherInfo">
              <div class="other-attrs" v-if="!itemInfo.isFishingItem && itemGatherDifficulty" style="gap: 2px;">
                {{ itemGatherDifficulty.diffText }}
                <HelpButton
                  :size="12"
                  icon="question"
                  color="var(--color-info)"
                  pop-type="popover"
                  :placement="isMobile ? 'bottom' : 'right-start'"
                >
                  <div>
                    <div class="font-bold">{{ t('item.gather_threshold.title.gather_threshold') }}</div>
                    <n-table size="small" class="content-table tiny-table w-full">
                      <thead>
                        <tr>
                          <th>{{ t('item.gather_threshold.title.field') }}</th>
                          <th>{{ t('item.gather_threshold.title.threshold') }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="(threshold, index) in itemGatherDifficulty.gatherThresholds"
                          :key="'gatherThresholds-' + index"
                        >
                          <td>{{ threshold.field }}</td>
                          <td>{{ threshold.value }}</td>
                        </tr>
                      </tbody>
                    </n-table>
                    <div style="height: 4px;" />
                    <div class="font-bold">{{ t('item.gather_threshold.title.perception_threshold') }}</div>
                    <n-table size="small" class="content-table tiny-table w-full">
                      <thead>
                        <tr>
                          <th>{{ t('item.gather_threshold.title.field') }}</th>
                          <th>{{ t('item.gather_threshold.title.threshold') }}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="(threshold, index) in itemGatherDifficulty.perceptionThresholds"
                          :key="'perceptionThresholds-' + index"
                        >
                          <td>{{ threshold.field }}</td>
                          <td>{{ threshold.value }}</td>
                        </tr>
                      </tbody>
                    </n-table>
                  </div>
                </HelpButton>
              </div>
              <div>{{ t('item.text.gather_pos_info') }}</div>
              <div class="item">
                <LocationSpan
                  :place-id="itemInfo.gatherInfo.placeID"
                  :place-name="getPlaceName(itemInfo)"
                  :coordinate-x="itemInfo.gatherInfo.posX"
                  :coordinate-y="itemInfo.gatherInfo.posY"
                  :pop-trigger="innerPopTrigger"
                />
              </div>
              <div class="other-attrs" v-if="itemInfo.gatherInfo.recommAetheryte" style="margin-left: 1em;">
                ※ 
                {{ t('map.text.recomm_aetheryte') + ' - ' }}
                {{ itemInfo.gatherInfo.recommAetheryte?.[`name_${itemLanguage}`] }}
              </div>
            </div>
            <div class="content" v-if="itemInfo.gatherInfo?.timeLimitInfo?.length">
              <div>{{ t('item.text.gather_time_info') }}</div>
              <div
                class="item"
                v-for="(timeLimit, timeLimitIndex) in itemInfo.gatherInfo?.timeLimitInfo"
                :key="'time-limit-' + timeLimitIndex"
              >
                <div>{{ timeLimit.start }} ~ {{ timeLimit.end }}</div>
                <div class="text-primary">{{ timeCanGather(timeLimit) }}</div>
              </div>
            </div>
            <div class="content" v-if="itemInfo.gatherInfo?.folkloreId || itemInfo?.gatherInfo?.requirement">
              <div>{{ t('item.text.gather_condi') }}</div>
              <div class="item small-font" v-if="itemInfo?.gatherInfo?.requirement">
                <div>
                  {{ t('item.text.perception_with_val', itemInfo.gatherInfo?.requirement) }}
                </div>
              </div>
              <div class="item small-font" v-if="itemInfo.gatherInfo?.folkloreId">
                {{ t('item.text.need_learn') }}
                <ItemSpan span-max-width="180px" :img-size="12" :item-info="getItemInfo(itemInfo.gatherInfo.folkloreId)" :container-id="containerId" />
              </div>
            </div>
            <div class="content" v-if="itemInfo.gatherInfo?.bonuses?.length">
              <div>{{ t('item.text.gather_bonus') }}</div>
              <ul class="list small-font">
                <li
                  v-for="(bonus, bonusIndex) in itemInfo.gatherInfo.bonuses"
                  :key="'bonus-' + bonusIndex"
                >
                  {{
                    t('item.text.gather_bonus_description', [
                      getAttrName(bonus.condition.attribute),
                      bonus.condition.value,
                    ])
                  }}{{ bonus.bonus[`text_${uiLanguage}`] }}
                </li>
              </ul>
            </div>
            <div v-show="false" class="content extra" v-if="itemInfo.isFishingItem">
              {{ t('item.text.gather_website.note') }}
            </div>
          </div>
          <!-- 收藏品交易 -->
          <div class="description-block" v-if="itemInfo.collectInfo">
            <div class="title">
              {{ t('common.submission') }}
              <div class="extra">
                <i class="xiv collectables"></i>{{ t('common.collectable_submission') }}
              </div>
            </div>
            <n-divider class="item-divider" />
            <div class="content">
              <ItemSubmissionReward :item-info="itemInfo" />
            </div>
          </div>
          <!-- 购买 -->
          <div class="description-block" v-if="shopInfo">
            <div class="title">{{ t('common.buy') }}</div>
            <n-divider class="item-divider" />
            <div class="content">
              <div>{{ t('item.text.can_buy_from_shop') }}</div>
              <div class="item gap-0">
                <span>
                  {{ t('item.text.shop_price', { price: shopInfo?.costCount ?? '???' }) }}<i class="xiv gil"></i>
                </span>
                <template v-if="shopNpcName">
                  ,
                  {{ t('item.text.shop_npc', { npc: shopNpcName }) }}
                </template>
              </div>
              <div v-if="shopNpcLocation" class="item text-app-sm">
                <LocationSpan
                  :place-id="shopNpcLocation.placeId"
                  :place-name="shopNpcLocation.placeName"
                  :coordinate-x="shopNpcLocation.coordinateX"
                  :coordinate-y="shopNpcLocation.coordinateY"
                  :pop-trigger="innerPopTrigger"
                />
              </div>
            </div>
          </div>
          <!-- 兑换 -->
          <div class="description-block" v-if="tradeCostList.length">
            <div class="title">{{ t('common.trade') }}</div>
            <n-divider class="item-divider" />
            <div class="content">
              <div>{{ t('item.text.is_tradable') }}</div>
              <template v-for="(cost, index) in tradeCostList" :key="index">
                <div class="item trade-item">
                  {{ index > 0 ? t('common.or') : '' }}
                  <ItemSpan
                    :span-max-width="getTradeItemMaxWidth(index, !!cost.npc)"
                    :item-info="getItemInfo(cost.costId)"
                    :amount="cost.costCount"
                    show-amount
                    :container-id="containerId"
                  />
                  <TradeNpcButton
                    v-if="cost.npc"
                    :npc-id="cost.npc"
                    :pop-trigger="innerPopTrigger"
                  />
                </div>
                <div class="item trade-item trade-item-l2" v-if="cost.cost2Id && cost.cost2Count">
                  {{ t('common.and') }}
                  <ItemSpan
                    span-max-width="210px"
                    :item-info="getItemInfo(cost.cost2Id)"
                    :amount="cost.cost2Count"
                    show-amount
                    :container-id="containerId"
                  />
                </div>
                <div class="item trade-item trade-item-l2" v-if="cost.cost3Id && cost.cost3Count">
                  {{ t('common.and') }}
                  <ItemSpan
                    span-max-width="210px"
                    :item-info="getItemInfo(cost.cost3Id)"
                    :amount="cost.cost3Count"
                    show-amount
                    :container-id="containerId"
                  />
                </div>
                <div class="item other-attrs" v-if="cost.receiveCount > 1">
                  {{ t('item.text.multi_get_each_trade', cost.receiveCount) }}
                </div>
                <div class="item other-attrs trade-item" v-if="cost.receive2Id && cost.receive2Count">
                  {{ t('item.text.trade_also_receive') }}
                  <ItemSpan
                    span-max-width="80px"
                    :item-info="getItemInfo(cost.receive2Id)"
                    :img-size="12"
                    :amount="cost.receive2Count"
                    :show-amount="cost.receive2Count > 1"
                    :container-id="containerId"
                    style="width: fit-content;"
                  />
                </div>
              </template>
            </div>
          </div>
          <!-- 制作 -->
          <div class="description-block" v-if="itemInfo.craftRequires.length">
            <div class="title">
              {{ t('common.craft.title') }}
              <div class="extra">
                <XivFARImage
                  class="icon"
                  :src="XivJobs[itemInfo.craftInfo?.jobId].job_icon_url"
                  :size="12"
                  :lazy="false"
                />
                <p>
                  {{ t('item.text.recipe_level_info', {
                    lv: itemInfo.craftInfo?.craftLevel,
                    star: '★'.repeat(itemInfo.craftInfo?.starCount || 0),
                    job: getJobName(XivJobs[itemInfo.craftInfo?.jobId])
                  }) }}
                </p>
              </div>
            </div>
            <n-divider class="item-divider" />
            <div class="content">
              <div class="other-attrs">
                {{ t('item.text.recipe_detail', {
                  dur: itemInfo.craftInfo?.durability,
                  pro: itemInfo.craftInfo?.progress,
                  qua: itemInfo.craftInfo?.quality
                }) }}
                <a
                  v-if="itemInfo?.craftInfo?.recipeId"
                  style="padding: 0; display: flex; align-items: center; line-height: 1.2; cursor: pointer;"
                  :title="t('item.text.simulate_craft_bestcraft')"
                  @click="openInBestCraft"
                >
                  <n-icon :size="12"><OpenInNewFilled /></n-icon>
                  {{ t('common.simulate_craft') }}
                </a>
              </div>
              <div
                class="item"
                v-for="(item, index) in itemCraftRequires"
                :key="'recipe-' + index"
              >
                <ItemSpan :item-info="getItemInfo(item.id)" :amount="item.count" show-amount span-max-width="210px" :container-id="containerId" />
              </div>
              <div class="other-attrs" v-if="(itemInfo.craftInfo?.yields || 1) > 1">
                {{ t('item.text.yields_info', itemInfo.craftInfo?.yields) }}
              </div>
              <div v-if="itemInfo.craftInfo?.thresholds?.craftsmanship || itemInfo.craftInfo?.thresholds?.control || itemInfo.craftInfo?.masterRecipeId">
                <div>{{ t('item.text.craft_condi') }}</div>
                <div class="item small-font">
                  <div v-if="itemInfo.craftInfo?.thresholds?.craftsmanship">
                    {{ t('item.text.craftsmanship_with_val', itemInfo.craftInfo?.thresholds?.craftsmanship) }}
                  </div>
                  <div v-if="itemInfo.craftInfo?.thresholds?.control">
                    {{ t('item.text.control_with_val', itemInfo.craftInfo?.thresholds?.control) }}
                  </div>
                </div>
                <div class="item small-font" v-if="itemInfo.craftInfo?.masterRecipeId">
                  {{ t('item.text.need_learn') }}
                  <ItemSpan span-max-width="180px" :img-size="12" :item-info="getItemInfo(itemInfo.craftInfo.masterRecipeId)" :container-id="containerId" />
                </div>
              </div>
              <div class="other-attrs">
                <div v-if="!itemInfo.craftInfo?.qsable" class="text-error">{{ t('item.text.cannot_quick_synthesis') }}</div>
                <div v-if="!itemInfo.craftInfo?.hqable" class="text-error">{{ t('item.text.cannot_hq') }}</div>
              </div>
              <div class="other-attrs" v-if="matchedMacros.length">
                <div>{{ t('item.text.matched_craft_macros', { count: matchedMacros.length }) }}</div>
                <a class="p-0 inline-flex items-center" @click="openMatchedMacrosModal">
                  {{ t('item.text.matched_craft_macros_view') }}
                </a>
              </div>
            </div>
          </div>
          <!-- 价格 -->
          <div class="description-block" v-if="store.funcConfig.universalis_showpriceinpop && itemInfo.tradable">
            <div class="title">
              {{ t('common.price') }}
              <div class="extra flex">
                <div>
                  <span>{{ t('common.last_update_with_val', '') }}</span>
                  <span :style="{ color: itemPriceInfo.priceExpired ? 'var(--color-error)' : undefined }">
                    {{ itemPriceInfo.lastUpdate }}
                  </span>
                </div>
                <a
                  :disabled="refreshingItemPrice"
                  style="padding: 0; margin-left: 3px; display: flex; line-height: 1;"
                  :style="refreshingItemPrice ? 'cursor: not-allowed; color: var(--app-color-text-sub);' : 'cursor: pointer;'"
                  @click="refreshItemPrice"
                >
                  <n-icon :size="12"><RefreshOutlined /></n-icon>
                  {{ refreshingItemPrice ? t('common.refreshing') : t('common.refresh') }}
                </a>
                <a
                  style="padding: 0; margin-left: 3px; display: flex; line-height: 1;"
                  @click="showPriceDetailModal"
                >
                  <n-icon :size="12"><TableViewFilled /></n-icon>
                  {{ t('item.price.detail_table.intro_short') }}
                </a>
              </div>
            </div>
            <n-divider class="item-divider" />
            <div class="content">
              <div v-if="itemPriceInfo.prices.length" class="content-table">
                <n-table size="small" class="tiny-table w-full">
                  <thead>
                    <tr>
                      <th></th>
                      <th>NQ</th>
                      <th v-if="itemInfo.hqable">HQ</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(price, index) in itemPriceInfo.prices"
                      :key="'price-' + index"
                    >
                      <td>{{ price.name }}</td>
                      <td>
                        <div :style="price.styleNq" :title="price.tipNq">{{ price.priceStrNq }}</div>
                      </td>
                      <td v-if="itemInfo.hqable">
                        <div :style="price.styleHq" :title="price.tipHq">{{ price.priceStrHq }}</div>
                      </td>
                    </tr>
                  </tbody>
                </n-table>
              </div>
              <div v-else style="text-indent: 1em;">
                {{ t('item.price.no_show_price_type_setted', t('preference.universalis_poppricetypes.title')) }}
              </div>
            </div>
          </div>
          <!-- 插槽，目前好像没用到 -->
          <slot name="extra-descriptions" />
        </div>
      </n-scrollbar>
    </div>
  </n-popover>
  <slot v-else />
</template>

<style scoped>
.small-font {
  font-size: var(--app-font-size-xs);
}
.content-table {
  td {
    min-width: 50px;
  }
  tr>th:not(:first-child),
  tr>td:not(:first-child) {
    text-align: right;
  }
}

.item-level {
  line-height: 1.2;
  margin-top: 3px;
}
.item-divider {
  margin: 0 2px;
}
.item-attributes {
  display: flex;
  align-items: center;
  gap: 3px;
  line-height: 1.2;
  flex-wrap: wrap;
  position: relative;

  &::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: -4px;
    height: 4px;

    opacity: 0;
    transition: opacity .2s;

    background: var(--color-background-popover);
    border-top: 1px solid var(--color-border);
  }
  &.scrolling::after {
    opacity: 1;
    z-index: 1;
  }

  .item-attribute {
    display: flex;
    align-items: center;
    gap: 1px;
  }
  .item-attribute::before { content: "["; }
  .item-attribute::after { content: "]"; }
}
.item-descriptions {
  display: flex;
  flex-direction: column;
  gap: 3px;

  .main-descriptions {
    text-indent: 1em;
    line-height: 1.2;
  }
  .temp-attr-descriptions {
    line-height: 1.2;

    .title {
      margin-top: 2px;
    }
    .content {
      margin-left: 1em;
    }
    .content .block p::before {
      content: "· ";
    }
    .extra {
      font-size: var(--app-font-size-xs);
      margin: 2px 0 5px;
    }
  }
  .description-block {
    line-height: 1.2;

    .title {
      font-weight: bold;
      display: flex;
      align-items: baseline;
      --size-small: var(--app-font-size-xs);
      --textgap-left: var(--app-font-size-sm);

      .extra {
        margin-left: 3px;
        font-weight: normal;
        font-size: var(--size-small);
        line-height: 1;

        .icon, img {
          float: left;
          height: var(--size-small);
          display: block;
        }
        p {
          font-size: var(--size-small);
          padding-left: var(--textgap-left);
        }
      }
      .extra::after {
        content: '';
        clear: both;
        display: block;
      }
    }
    .content .item {
      margin-left: 1em;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 3px;
    }
    .content .item.trade-item {
      flex-wrap: nowrap;
    }
    .content .item.trade-item-l2 {
      margin-left: 1.5em;
    }
    .content .item.actions {
      margin: 3px 1em;
      flex-direction: column;

      button {
        width: 100%;
      }
    }
    .content.armor {
      width: fit-content;
      display: grid;
      grid-template-columns: repeat(2, minmax(0,1fr));
      column-gap: 5px;
    }
    .content .list {
      margin-left: 1em;
      padding-left: 1em;
      li::marker {
        content: ' > ';
      }
    }
    .content .content-table {
      width: fit-content;
      margin-top: 2px;
      margin-left: 1em;
    }
    .content .other-attrs,
    .content.extra {
      display: flex;
      align-items: center;
      gap: 0 5px;
      flex-wrap: wrap;
      font-size: var(--app-font-size-xs);
    }
  }
}
</style>