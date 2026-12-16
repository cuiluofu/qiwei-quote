<script setup lang="ts">
// 大纲预览（后台编辑、老师端查看共用）：模板大纲按屏幕宽度缩小显示，原图大纲直接显示图片
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import type { Syllabus } from '../engine/types'
import SyllabusCard from './SyllabusCard.vue'
import { useImageUrls } from '../lib/images'

const props = defineProps<{ s: Syllabus; school: string }>()
const box = ref<HTMLElement>()
const width = ref(340)
const inner = ref<HTMLElement>()
const height = ref(0)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => { width.value = box.value?.clientWidth ?? 340; height.value = inner.value?.offsetHeight ?? 0 })
  if (box.value) ro.observe(box.value)
  if (inner.value) ro.observe(inner.value)
})
onBeforeUnmount(() => ro?.disconnect())
const k = computed(() => width.value / 750)
const urls = useImageUrls(() => props.s.kind === 'image' ? props.s.images ?? [] : [])
</script>

<template>
  <div ref="box" class="syl-prev">
    <template v-if="s.kind === 'template'">
      <div :style="{ height: height * k + 'px', overflow: 'hidden' }">
        <div ref="inner" :style="{ width: '750px', transform: `scale(${k})`, transformOrigin: '0 0' }"><SyllabusCard :s="s" :school="school" /></div>
      </div>
    </template>
    <template v-else>
      <img v-for="(u, i) in urls" :key="i" :src="u" class="syl-img" />
      <div v-if="!s.images?.length" class="syl-empty">还没有图片</div>
    </template>
  </div>
</template>

<style scoped>
.syl-prev { width: 100%; }
.syl-img { width: 100%; display: block; margin-bottom: 8px; border-radius: 6px; }
.syl-empty { padding: 40px 0; text-align: center; color: #999; }
</style>
