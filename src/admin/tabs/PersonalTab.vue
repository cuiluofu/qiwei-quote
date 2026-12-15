<script setup lang="ts">
// 一对一 / 一对多：各年级每小时价格；满多少小时打几折
import { useAdmin, useDraft } from '../state'
import GradeChips from './GradeChips.vue'
const { courseGrade, rulesOf } = useAdmin()
const d = useDraft()
const priceOf = (mode: string) => d.value.personalPrices.find(p => p.grade === courseGrade.value && p.mode === mode)
</script>

<template>
  <GradeChips />
  <div class="card">
    <template v-for="m in d.personalModes" :key="m.id">
      <van-field v-if="priceOf(m.id)" v-model.number="priceOf(m.id)!.hourly" type="number" :label="m.name"><template #extra>元/小时</template></van-field>
    </template>
  </div>
  <div v-for="r in rulesOf('volume')" :key="r.id" class="card">
    <div class="title">一次缴费满额折扣</div>
    <div v-for="(t, i) in r.tiers" :key="i" class="tier">
      满 <input v-model.number="t.minHours" type="number" class="num" /> 小时，打
      <input v-model.number="t.rate" type="number" class="num" step="0.01" /> 折
      <van-icon name="cross" @click="r.tiers.splice(i, 1)" />
    </div>
    <div class="pad-s"><van-button size="mini" plain icon="plus" @click="r.tiers.push({ minHours: 60, rate: 0.92 })">加一档</van-button></div>
    <van-cell title="一对一和一对多的小时数合并计算" label="关闭 = 各算各的"><template #right-icon><van-switch v-model="r.poolWithinStage" size="20" /></template></van-cell>
  </div>
</template>
