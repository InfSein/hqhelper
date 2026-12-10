<script setup lang="ts">
import { 
  FestivalOutlined
} from '@vicons/material'

const t = inject<(message: string, args?: any) => string>('t')!
const isMobile = inject<Ref<boolean>>('isMobile') ?? ref(false)

const showModal = defineModel<boolean>('show', { required: true })
interface ModalFestivalEggProps {
}
defineProps<ModalFestivalEggProps>()

const imageSrc = 'https://static.hqhelper.com/image/hqhelper/Starlight2026.png'
const content = computed(() => {
  return [
    t('festival_egg.chirstmas.text.text_2'),
    t('festival_egg.chirstmas.text.text_3'),
    t('festival_egg.chirstmas.text.text_4')
  ]
})
</script>

<template>
  <MyModal
    v-model:show="showModal"
    :icon="FestivalOutlined"
    :title="t('festival_egg.chirstmas.text.text_1')"
    max-width="800px"
  >
    <div class="wrapper">
      <img alt="Festival Image" :src="imageSrc" :width="isMobile ? '100%' : '750px'" height="auto" />
      <div class="comment font-small">
        Photographed by 小王, 2026.
      </div>
    </div>
    <template #action>
      <div class="content-container">
        <p v-for="(line, lineIndex) in content" :key="`content-${lineIndex}`">
          {{ line }}
        </p>
      </div>
    </template>
  </MyModal>
</template>

<style scoped>
.comment {
  user-select: text;
  text-align: right;
}
.content-container {
  user-select: text;
}
</style>