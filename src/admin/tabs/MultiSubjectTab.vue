<script setup lang="ts">
// 多科价：同年级同学期，按报的科目数每节减多少
import type { MultiSubjectRule } from '../../engine/types'
import { TERMS, termName } from '../../engine/terms'
import { useAdmin, useDraft } from '../state'
import RuleCard from './RuleCard.vue'
const { rulesOf, addRule, gradeName } = useAdmin()
const d = useDraft()
function tierExample(r: MultiSubjectRule, off: number) {
  const c = d.value.courses.find(c => c.grade === r.grade && c.term === r.term && c.promo && c.countsForMulti)
  return c ? `原价 ${c.unitPrice} 元的课 → ${c.unitPrice - (Number(off) || 0)} 元/节` : '这个年级学期还没有课'
}
function addTier(r: MultiSubjectRule) {
  const last = r.tiers.at(-1)
  r.tiers.push({ minSubjects: (last?.minSubjects ?? 0) + 1, off: (last?.off ?? 0) + 4 })
}
</script>

<template>
  <p class="muted pad">同一年级、同一学期，按报的科目数决定每节单价。</p>
  <RuleCard v-for="r in rulesOf('multiSubject')" :key="r.id" :rule="r" :title="`${gradeName(r.grade)} · ${termName(r.term)}`">
    <van-field label="年级"><template #input>
      <select v-model="r.grade" class="sel"><option v-for="g in d.grades" :key="g.id" :value="g.id">{{ g.name }}</option></select>
    </template></van-field>
    <van-field label="学期"><template #input><div>
      <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: r.term === x.id }" @click="r.term = x.id">{{ x.name }}</span>
    </div></template></van-field>
    <div class="muted pad-s">在每门课的「每节原价」基础上减。改了课程原价，多科价会跟着变。</div>
    <div v-for="(t, i) in r.tiers" :key="i" class="tier">
      报 <input v-model.number="t.minSubjects" type="number" class="num" /> 科及以上，每节减
      <input v-model.number="t.off" type="number" class="num" /> 元
      <span class="muted">（{{ tierExample(r, t.off) }}）</span>
      <van-icon name="cross" @click="r.tiers.splice(i, 1)" />
    </div>
    <div class="pad-s"><van-button size="mini" plain icon="plus" @click="addTier(r)">加一档</van-button></div>
  </RuleCard>
  <div class="pad"><van-button block plain icon="plus" @click="addRule('multiSubject')">新增多科价</van-button></div>
</template>
