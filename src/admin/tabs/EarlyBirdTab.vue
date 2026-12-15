<script setup lang="ts">
// 早报：截止日当天及之前缴费，班课再打折
import { useAdmin, pct, toggleIn } from '../state'
import { CLASS_TERMS } from '../rules'
import RuleCard from './RuleCard.vue'
import GradePicker from './GradePicker.vue'
const { rulesOf, addRule, gradeName } = useAdmin()
</script>

<template>
  <p class="muted pad">在截止日期当天及之前缴费，班课再打折。</p>
  <RuleCard v-for="r in rulesOf('earlyBird')" :key="r.id" :rule="r" :title="`${r.grades.map(gradeName).join('、')} · ${pct(r.rate)} · 截止 ${r.until}`">
    <GradePicker :grades="r.grades" />
    <van-field label="适用学期"><template #input><div>
      <span v-for="x in CLASS_TERMS" :key="x.id" class="chip sm" :class="{ on: r.terms.includes(x.id) }" @click="toggleIn(r.terms, x.id)">{{ x.name }}</span>
    </div></template></van-field>
    <van-field v-model.number="r.rate" type="number" label="折扣" placeholder="92 折填 0.92" />
  </RuleCard>
  <div class="pad"><van-button block plain icon="plus" @click="addRule('earlyBird')">新增早报</van-button></div>
</template>
