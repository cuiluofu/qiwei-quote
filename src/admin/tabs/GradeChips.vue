<script setup lang="ts">
// 年级切换条（课程原价、一对一两个标签页共用）
import { useAdmin, useDraft } from '../state'
const { courseGrade } = useAdmin()
const d = useDraft()
</script>

<template>
  <div class="chips">
    <span v-for="g in d.grades" :key="g.id" class="chip" :class="{ on: g.id === courseGrade }" @click="courseGrade = g.id">{{ g.name }}</span>
  </div>
</template>
