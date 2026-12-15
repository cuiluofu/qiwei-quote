<script setup lang="ts">
// 选年级（按学段分组）和预计缴费日；有早报时显示倒计时
import { computed } from 'vue'
import { useQuote } from '../state'
import { md } from '../../lib/present'
import type { GradeDef } from '../../engine/types'
const { cfg, grade, payDate, ebDeadline, ebLeft } = useQuote()
const STAGE: Record<string, string> = { primary: '小学', junior: '初中', senior: '高中' }
const groups = computed(() => {
  const m = new Map<string, GradeDef[]>()
  for (const g of cfg.value.grades) { const k = STAGE[g.stage] ?? '其他'; m.set(k, [...(m.get(k) ?? []), g]) }
  return [...m]
})
</script>

<template>
  <section class="panel">
    <div class="panel-h"><span class="step">2</span>年级与缴费日</div>
    <div v-for="[k, gs] in groups" :key="k" class="grade-row">
      <span class="grade-k">{{ k }}</span>
      <div class="seg">
        <button v-for="g in gs" :key="g.id" class="seg-i" :class="{ on: g.id === grade }" @click="grade = g.id">{{ g.name }}</button>
      </div>
    </div>
    <div class="date-row">
      <span>预计缴费</span>
      <input v-model="payDate" type="date" class="inp date" />
      <span v-if="ebDeadline && ebLeft >= 0" class="eb-pill">早报截止 {{ md(ebDeadline) }} · {{ ebLeft ? `剩 ${ebLeft} 天` : '今天截止' }}</span>
    </div>
  </section>
</template>
