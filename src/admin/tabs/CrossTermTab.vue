<script setup lang="ts">
// 同科连报：同一科前后两期都报，两期都打折或每科立减
import type { CrossTermRule, Term } from '../../engine/types'
import { TERM_PAIRS, pairName, pairShort } from '../../engine/terms'
import { useAdmin, pct } from '../state'
import RuleCard from './RuleCard.vue'
import GradePicker from './GradePicker.vue'
const { rulesOf, addRule, gradeName } = useAdmin()

const isPair = (r: CrossTermRule, p: readonly Term[]) => r.terms[0] === p[0] && r.terms[1] === p[1]
function setPair(r: CrossTermRule, p: readonly [Term, Term]) {
  const autoNamed = /^同科.*连报$/.test(r.name)
  r.terms = [p[0], p[1]]
  if (autoNamed) r.name = `同科${pairShort(p)}连报`
}
const modeOf = (r: CrossTermRule) => r.amountOff !== undefined ? 'off' : 'rate'
function setMode(r: CrossTermRule, m: 'rate' | 'off') {
  if (m === 'off') { delete r.rate; r.amountOff = r.amountOff ?? 100 } else { delete r.amountOff; r.rate = r.rate ?? 0.95 }
}
const subjectsText = (r: CrossTermRule) => (r.subjects ?? []).join('、')
function setSubjects(r: CrossTermRule, v: string) {
  const s = v.split(/[,，、\s]+/).filter(Boolean)
  if (s.length) r.subjects = s; else delete r.subjects
}
</script>

<template>
  <p class="muted pad">同一科目前后两期都报（如寒假+春季、暑假+秋季），这一科两期都打折，或者每科立减一笔。</p>
  <RuleCard v-for="r in rulesOf('crossTerm')" :key="r.id" :rule="r"
    :title="`${pairName(r.terms)} · ${r.grades.map(gradeName).join('、')} · ${r.rate ? pct(r.rate) : `立减 ${r.amountOff} 元`}`">
    <van-field label="哪两期"><template #input><div>
      <span v-for="p in TERM_PAIRS" :key="p.join()" class="chip sm" :class="{ on: isPair(r, p) }" @click="setPair(r, p)">{{ pairName(p) }}</span>
    </div></template></van-field>
    <GradePicker :grades="r.grades" />
    <van-field label="优惠方式"><template #input>
      <span class="chip sm" :class="{ on: modeOf(r) === 'rate' }" @click="setMode(r, 'rate')">打折</span>
      <span class="chip sm" :class="{ on: modeOf(r) === 'off' }" @click="setMode(r, 'off')">立减</span>
    </template></van-field>
    <van-field v-if="modeOf(r) === 'rate'" v-model.number="r.rate" type="number" label="折扣" placeholder="95 折填 0.95" />
    <van-field v-else v-model.number="r.amountOff" type="number" label="每科立减"><template #extra>元</template></van-field>
    <van-field :model-value="subjectsText(r)" label="限定科目" placeholder="不填 = 所有科目；如：数学" @update:model-value="(v: string) => setSubjects(r, v)" />
  </RuleCard>
  <div class="pad"><van-button block plain icon="plus" @click="addRule('crossTerm')">新增同科连报</van-button></div>
</template>
