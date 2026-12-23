<script setup lang="ts">
// import {
//   InfoOutlined,
// } from '@vicons/material'
import HelpButton from '@/components/ui/HelpButton.vue'
import FoldableCard from '@/components/templates/FoldableCard.vue'
import { useStore } from '@/store'
import { useLocale } from '@/composables/useLocale'
import { useDialog } from '@/composables/useDialog'
import { useResponsive } from '@/composables/useResponsive'
import { XivPatches, type XivPatch, type XivPatchVer } from "@/assets/data"
import { isGearEmpty } from '@/tools/game/gear'
import { fixGearSelections, type GearSelections } from '@/types/game/gear'

const store = useStore()
const { t } = useLocale()
const { confirm } = useDialog()
const { isMobile } = useResponsive()

const patchSelected = defineModel<XivPatchVer | undefined>('patchSelected', { required: true })
const gearsSelected = defineModel<GearSelections>('gearsSelected', { required: true })

const cardDescription = computed(() => {
  if (!patchSelected.value) return t('main.shared.desc.not_selected')
  else return t('main.select_patch.desc.selected', patchSelected.value)
})

const containerCard = ref<InstanceType<typeof FoldableCard>>()

const handlePatchSelect = async (patch: XivPatch) => {
  if (
    patchSelected.value && patch.v !== patchSelected.value
    && !isGearEmpty(gearsSelected.value)
  ) {
    if (await confirm(
      t('main.message.switch_patch_will_clean_gears')
      + '\r\n' + t('common.message.ask_continue')
    )) {
      gearsSelected.value = fixGearSelections()
    } else {
      return
    }
  }
  patchSelected.value = patch.v
  const autoFold = !(store.userConfig?.disable_patchcard_autofold ?? false)
  if (isMobile.value && autoFold) {
    containerCard.value?.handleFoldOrExpand()
  }
}

const getPatchName = (patch: XivPatch) => {
  const uiLanguage = store.userConfig?.language_ui ?? 'zh'

  let patchName = patch.name_zh
  if (uiLanguage === 'en') {
    patchName = patch.name_en
  } else if (uiLanguage === 'ja') {
    patchName = patch.name_ja
  }

  return t('main.select_patch.patch_button.text', { v: patch.v, name: patchName })
}

const patchPatterns = computed(() => {
  const patterns: string[] = []
  if (XivPatches[0]) {
    if (XivPatches[0].life_hq_il) {
      patterns.push(t('main.select_patch.info.info_2', {
        patch: XivPatches[0].v, ilv: XivPatches[0].life_hq_il,
      }))
    }
    if (XivPatches[0].v_sub && XivPatches[0].combat_hq_il) {
      patterns.push(t('main.select_patch.info.info_3', {
        patch: XivPatches[0].v_sub, ilv: XivPatches[0].combat_hq_il,
      }))
    }
  }
  if (XivPatches[1]?.life_hq_il) {
    patterns.push(t('main.select_patch.info.info_4', {
      patch: XivPatches[1].v, ilv: XivPatches[1].life_hq_il,
    }))
  }
  if (XivPatches[2]?.combat_hq_il) {
    patterns.push(t('main.select_patch.info.info_3', {
      patch: XivPatches[2].v, ilv: XivPatches[2].combat_hq_il,
    }))
  }
  if (XivPatches[3]?.life_hq_il) {
    patterns.push(t('main.select_patch.info.info_5', {
      patch: XivPatches[3].v, ilv: XivPatches[3].life_hq_il,
    }))
  }
  if (XivPatches[4]?.combat_hq_il) {
    patterns.push(t('main.select_patch.info.info_3', {
      patch: XivPatches[4].v, ilv: XivPatches[4].combat_hq_il,
    }))
  }
  const majorVer = XivPatches[0]?.v?.split('.')[0]
  if (majorVer) {
    patterns.push(t('main.select_patch.info.info_6', {
      patch: `${majorVer}.5`,
    }))
  }
  return patterns
})
const router = useRouter()

const showContextMenu = ref(false)
const contextMenuX = ref(0)
const contextMenuY = ref(0)
const contextMenuPatch = ref<XivPatch>()

const contextMenuOptions = computed(() => [
  {
    label: t('main.select_patch.context_menu.patch_guide'),
    key: 'patch-guide',
  },
])

const handlePatchContextMenu = (e: MouseEvent, patch: XivPatch) => {
  if (isMobile.value || !patch.updated) return
  showContextMenu.value = false
  nextTick(() => {
    contextMenuPatch.value = patch
    contextMenuX.value = e.clientX
    contextMenuY.value = e.clientY
    showContextMenu.value = true
  })
}

const handleContextMenuSelect = (key: string) => {
  showContextMenu.value = false
  if (key === 'patch-guide' && contextMenuPatch.value) {
    router.push(`/patch/${contextMenuPatch.value.v}`)
  }
}

const handleContextMenuClickOutside = () => {
  showContextMenu.value = false
}
</script>

<template>
  <FoldableCard card-key="game-patches" ref="containerCard" class="game-patches-panel">
    <template #header>
      <div class="card-title">
        <i class="xiv square-1"></i>
        <span class="card-title__text">{{ t('main.select_patch.title') }}</span>
        <div style="margin-left: 1px;">
          <HelpButton
            icon="info"
            :size="22"
            :placement="isMobile ? 'bottom' : 'right-start'"
            pop-type="popover"
            :pop-style="isMobile ? 'max-width: 300px' : ''"
            style="margin-left: 0.5em;"
          >
            <div class="pop-wrapper">
              <div>{{ t('main.select_patch.info.info_1') }}</div>
              <n-divider style="margin: 1px 5px 3px" />
              <ul>
                <li v-for="(pattern, patternIndex) in patchPatterns" :key="patternIndex">{{ pattern }}</li>
              </ul>
            </div>
          </HelpButton>
        </div>
        <span class="card-title__extra">{{ cardDescription }}</span>
      </div>
    </template>
    <div v-if="isMobile" class="mobile-scroll-x gap-2 pb-1 snap-x snap-mandatory">
      <n-button
        v-for="(patch, index) in XivPatches"
        :key="'m-patch-' + index"
        class="patch-button patch-button--mobile snap-start shrink-0"
        :class="patch.v === patchSelected ? 'selected no-border' : ''"
        :disabled="!patch.updated"
        @click="handlePatchSelect(patch)"
      >
        <div
          class="patch-button-background"
          :style="`background-image: url(${patch.background});`"
        />
        <div
          class="patch-button-content"
          :style="`background-image: url(${patch.logo});`"
        >
          <div class="patch-button-text">
            {{ getPatchName(patch) }}
          </div>
        </div>
      </n-button>
    </div>
    <n-flex v-else justify="center">
      <n-popover
        v-for="(patch, index) in XivPatches"
        :key="index"
        placement="bottom"
        trigger="hover"
      >
        <template #trigger>
          <n-button
            class="patch-button"
            :class="patch.v === patchSelected ? 'selected no-border' : ''"
            :disabled="!patch.updated"
            @click="handlePatchSelect(patch)"
            @contextmenu.prevent="handlePatchContextMenu($event, patch)"
          >
            <div
              class="patch-button-background"
              :style="`background-image: url(${patch.background});`"
            />
            <div
              class="patch-button-content"
              :style="`background-image: url(${patch.logo});`"
            >
              <div class="patch-button-text">
                {{ getPatchName(patch) }}
              </div>
            </div>
          </n-button>
        </template>
        <div class="popover-container">
          <p>{{ t('main.select_patch.patch_button.tooltip.tooltip_1') }}</p>
          <p class="sub" v-if="patch.life_hq_il">{{ t('main.select_patch.patch_button.tooltip.tooltip_2', patch.life_hq_il) }}</p>
          <p class="sub" v-if="patch.combat_hq_il">{{ t('main.select_patch.patch_button.tooltip.tooltip_3', patch.combat_hq_il) }}</p>
        </div>
      </n-popover>
    </n-flex>

    <n-dropdown
      placement="bottom-start"
      trigger="manual"
      :x="contextMenuX"
      :y="contextMenuY"
      :options="contextMenuOptions"
      :show="showContextMenu"
      :on-clickoutside="handleContextMenuClickOutside"
      @select="handleContextMenuSelect"
    />
  </FoldableCard>
</template>

<style scoped>
:deep(.n-button__content) {
  width: 100%;
  height: 100%;
}
.pop-wrapper {
  padding: 0.5em;
  max-width: 520px;

  ul {
    padding-left: 1.5em;
  }
}
.game-patches-panel {
  width: 100%;

  .patch-button {
    padding: 5px 10px;
    width: 19%;
    height: 120px;

    .patch-button-content {
      display: flex;
      justify-content: center;
      align-items: end;
      width: 100%;
      height: 100%;
      z-index: 1;
      background-position-x: center;
      background-position-y: center;
      background-repeat: no-repeat;
      background-size: auto 100%;
    }
  }
  .patch-button.selected {
    border: var(--n-border-pressed);
    color: var(--n-text-color-hover);
    .patch-button-text {
      color: white;
      text-shadow: 2px 2px 4px #000000;
    }
  }
  .patch-button-background {
    content: '';
    position: absolute;
    inset: 0;
    background-position-x: center;
    background-position-y: center;
    background-repeat: no-repeat;
    background-size: auto 100%;
    opacity: 0;
    transform: scale(1.02);
    transition:
      opacity 0.3s ease,
      transform 0.3s ease;
    z-index: 0;
  }
  .patch-button.selected .patch-button-background {
    opacity: 1;
    transform: scale(1);
  }
  .patch-button.patch-button--mobile {
    width: 196px;
    height: 90px;
    padding: 4px 8px;
  }
}
.popover-container .sub {
  margin-left: 1em;
}

/* Mobile */
@media (max-width: 768px) {
  .game-patches-panel {
    .patch-button:not(.patch-button--mobile) {
      width: 100%;
    }
  }
}
</style>