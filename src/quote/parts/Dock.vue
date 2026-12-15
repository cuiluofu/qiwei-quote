<script setup lang="ts">
// 底部操作条：总价、加入对比、发给家长；有对比方案时上方多一条“查看对比”
import { useQuote } from '../state'
import { yuan } from '../../lib/present'
const { q, empty, plans, addPlan } = useQuote()
const emit = defineEmits<{ plans: []; send: [] }>()
</script>

<template>
  <div v-if="plans.length" class="cmp-bar" @click="emit('plans')">
    <span>对比中：{{ plans.map(p => p.name).join('、') }}</span><b>查看对比 ›</b>
  </div>
  <div class="dock">
    <div class="dock-sum">
      <template v-if="!empty"><b>¥{{ yuan(q.total) }}</b><span v-if="q.savings > 0">省 ¥{{ yuan(q.savings) }}</span></template>
      <span v-else class="muted">先选课程</span>
    </div>
    <button class="dock-btn" :disabled="empty" @click="addPlan()">＋ 加入对比</button>
    <button class="btn-primary" :disabled="empty && !plans.length" @click="emit('send')">发给家长</button>
  </div>
</template>
