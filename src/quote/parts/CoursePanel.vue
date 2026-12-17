<script setup lang="ts">
// 选课：按学期分组的课程块、一对一/小组课、校长班老生的入班年级
import { useQuote } from '../state'
import { TERMS } from '../../engine/terms'
import { ref } from 'vue'
import type { ClassCourse, Syllabus, Term } from '../../engine/types'
import SyllabusPreview from '../../components/SyllabusPreview.vue'
import { SCHOOL } from '../state'
import { openTo, gradesOf } from '../../engine/courses'
const { cfg, grade, personal, lockEntry, lockOpts, shortName, isSelected, toggle, syllabiOf } = useQuote()
const preview = ref<Syllabus[]>([])
// 本年级的课在前，对本年级开放的其他年级课程（合班课）在后
const coursesOf = (t: Term) => {
  const list = cfg.value.courses.filter(c => c.term === t && openTo(c, grade.value))
  return [...list.filter(c => c.grade === grade.value), ...list.filter(c => c.grade !== grade.value)]
}
const gname = (id: string) => cfg.value.grades.find(g => g.id === id)?.name ?? id
/** 合班标记：本年级的课写“初一初二合班”；其他年级开放过来的写“初一的课·合班” */
const mixed = (c: ClassCourse) => !c.alsoFor?.length ? '' : c.grade === grade.value ? `${gradesOf(c).map(gname).join('')}合班` : `${gname(c.grade)}的课 · 合班`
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
            <span v-if="syllabiOf(c.id).length" class="tile-syl" @click.stop="preview = syllabiOf(c.id)">大纲</span>
            <span v-if="mixed(c)" class="tile-flag mix">{{ mixed(c) }}</span>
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

  <van-popup :show="!!preview.length" position="bottom" round closeable teleport="body" :style="{ height: '90%' }" @update:show="v => { if (!v) preview = [] }">
    <div style="padding: 44px 12px 20px"><SyllabusPreview v-for="x in preview" :key="x.id" :s="x" :school="SCHOOL" style="margin-bottom: 16px" /></div>
  </van-popup>
</template>
