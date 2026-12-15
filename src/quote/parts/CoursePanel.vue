<script setup lang="ts">
// 选课：按学期分组的课程块、一对一/小组课、校长班老生的入班年级
import { useQuote } from '../state'
import { TERMS } from '../../engine/terms'
import type { Term } from '../../engine/types'
const { cfg, grade, personal, lockEntry, lockOpts, shortName, isSelected, toggle } = useQuote()
const coursesOf = (t: Term) => cfg.value.courses.filter(c => c.grade === grade.value && c.term === t)
const addPersonal = () => personal.value.push({ mode: cfg.value.personalModes[0]?.id ?? '1v1', hours: 20 })
</script>

<template>
  <section class="panel">
    <div class="panel-h"><span class="step">3</span>选课程<span class="hint">点选，可多选</span></div>
    <template v-for="t in TERMS" :key="t.id">
      <div v-if="coursesOf(t.id).length" class="term">
        <div class="term-name">{{ t.name }}</div>
        <div class="tiles">
          <button v-for="c in coursesOf(t.id)" :key="c.id" class="tile" :class="{ on: isSelected(c.id) }" @click="toggle(c.id)">
            <span class="tick">✓</span>
            <span class="tile-name">{{ shortName(c.name) }}</span>
            <span class="tile-sub">{{ c.lessons }} 节 · ¥{{ c.unitPrice }}/节</span>
            <span v-if="!c.promo" class="tile-flag">不参加优惠</span>
          </button>
        </div>
      </div>
    </template>

    <div class="term">
      <div class="term-name">一对一 / 一对多 / 小组课</div>
      <div v-for="(p, i) in personal" :key="i" class="personal">
        <select v-model="p.mode" class="inp sel"><option v-for="m in cfg.personalModes" :key="m.id" :value="m.id">{{ m.name }}</option></select>
        <van-stepper v-model="p.hours" min="1" max="200" integer />
        <span class="muted">小时</span>
        <van-icon name="cross" class="x" @click="personal.splice(i, 1)" />
      </div>
      <button class="btn-ghost sm" @click="addPersonal">＋ 添加个性化课程</button>
    </div>

    <div v-for="o in lockOpts" :key="o.subject" class="lock">
      <div class="lock-q">{{ o.label }}：孩子从哪个年级开始上的？<small>老生一直按入班那年的价格</small></div>
      <div class="lock-opts">
        <button class="lock-o" :class="{ on: !lockEntry[o.subject] }" @click="delete lockEntry[o.subject]">今年新入班<b>¥{{ o.price }}/节</b></button>
        <button v-for="x in o.options" :key="x.id" class="lock-o" :class="{ on: lockEntry[o.subject] === x.id }" @click="lockEntry[o.subject] = x.id">{{ x.name }}就开始上<b>¥{{ x.price }}/节</b></button>
      </div>
    </div>
  </section>
</template>
