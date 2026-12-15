<script setup lang="ts">
// 多选年级（早报、同科连报用）
import { useDraft, toggleIn } from '../state'
defineProps<{ grades: string[] }>()
const d = useDraft()
</script>

<template>
  <van-field label="适用年级"><template #input><div>
    <span v-for="g in d.grades" :key="g.id" class="chip sm" :class="{ on: grades.includes(g.id) }" @click="toggleIn(grades, g.id)">{{ g.name }}</span>
  </div></template></van-field>
</template>
