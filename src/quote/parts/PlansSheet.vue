<script setup lang="ts">
// 方案对比：改名、设为推荐、查看、删除，生成对比海报
import { useQuote } from '../state'
import { yuan } from '../../lib/present'
const show = defineModel<boolean>('show', { required: true })
const emit = defineEmits<{ send: [] }>()
const { plans, adopt, setRecommended, removePlan } = useQuote()
</script>

<template>
  <van-popup v-model:show="show" position="bottom" round closeable style="max-height: 82%">
    <div class="sheet">
      <h3>方案对比 <small>最多 3 个，海报会并排展示</small></h3>
      <div v-if="!plans.length" class="muted">还没有方案。选好课后点底部「＋ 加入对比」，或在推荐里点「加入对比」。</div>
      <div v-for="p in plans" :key="p.id" class="plan" :class="{ rec: p.recommended }">
        <div class="plan-top">
          <input v-model="p.name" class="inp plan-name" />
          <b>¥{{ yuan(p.quote.total) }}</b>
        </div>
        <div class="muted">省 ¥{{ yuan(p.quote.savings) }}<template v-if="p.quote.perLesson"> · 每节 ¥{{ yuan(p.quote.perLesson) }}</template></div>
        <div class="plan-btns">
          <button class="btn-ghost sm" :class="{ accent: p.recommended }" @click="setRecommended(p)">{{ p.recommended ? '★ 已推荐' : '设为推荐' }}</button>
          <button class="btn-ghost sm" @click="adopt(p.input); show = false">查看</button>
          <button class="btn-ghost sm" @click="removePlan(p)">删除</button>
        </div>
      </div>
      <button v-if="plans.length" class="btn-primary block" @click="emit('send')">用这些方案生成对比海报</button>
    </div>
  </van-popup>
</template>
