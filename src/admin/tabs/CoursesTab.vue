<script setup lang="ts">
// 课程原价：按年级看课；统一价格表；改节数/价格/开关；新建、删除课程
import { computed, reactive, ref, watch } from 'vue'
import { showToast, showSuccessToast, showConfirmDialog } from 'vant'
import type { ClassCourse, Term } from '../../engine/types'
import { TERMS, termName } from '../../engine/terms'
import { useAdmin, useDraft } from '../state'
import GradeChips from './GradeChips.vue'

const { courseGrade, gradeName } = useAdmin()
const d = useDraft()
const gradeCourses = computed(() => d.value.courses.filter(c => c.grade === courseGrade.value))
/** 其他年级对本年级开放的课（合班课），只展示，去它自己的年级里改 */
const openedHere = computed(() => d.value.courses.filter(c => c.grade !== courseGrade.value && c.alsoFor?.includes(courseGrade.value)))
const otherGrades = computed(() => d.value.grades.filter(g => g.id !== courseGrade.value))
function toggleAlso(c: { alsoFor?: string[] }, g: string) {
  const xs = c.alsoFor ?? []
  const next = xs.includes(g) ? xs.filter(x => x !== g) : [...xs, g]
  if (next.length) c.alsoFor = next; else delete c.alsoFor
}
const termsOfGrade = computed(() => TERMS.filter(t => gradeCourses.value.some(c => c.term === t.id)))
const promoTerms = computed(() => termsOfGrade.value.filter(t => gradeCourses.value.some(c => c.term === t.id && c.promo)))
const openCourse = ref<string | null>(null)

/** 出现最多的值 */
const mode = <T,>(xs: T[], dflt: T): T => {
  const m = new Map<T, number>(); xs.forEach(x => m.set(x, (m.get(x) ?? 0) + 1))
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? dflt
}

// ---------- 统一价格表：本年级某学期参加优惠的课里最常见的每节原价 ----------
const unified = reactive<Record<string, number>>({})
watch([courseGrade, () => d.value.courses.length], () => {
  for (const t of TERMS) unified[t.id] = mode(gradeCourses.value.filter(c => c.term === t.id && c.promo).map(c => c.unitPrice), 100)
}, { immediate: true })
async function applyUnified(term: Term) {
  const list = gradeCourses.value.filter(c => c.term === term && c.promo)
  const p = Number(unified[term])
  if (!(p > 0)) return showToast('请填写每节价格')
  await showConfirmDialog({ title: `统一${gradeName(courseGrade.value)}${termName(term)}价格`, message: `把 ${list.length} 门参加优惠的课每节原价都改成 ${p} 元？（校长班等不参加优惠的课不动）` })
  list.forEach(c => { c.unitPrice = p })
  showSuccessToast('已统一')
}

// ---------- 新建课程 ----------
const subjectsOfGrade = computed(() => [...new Set(gradeCourses.value.map(c => c.subject).filter(Boolean))])
const nc = reactive({ alsoFor: [] as string[], show: false, term: 'winter' as Term, subject: '', name: '', nameTouched: false, lessons: 15, unitPrice: 100, promo: true, countsForMulti: true })
const autoName = () => `${gradeName(courseGrade.value)}${termName(nc.term)}${nc.subject}`
function openNew() {
  Object.assign(nc, { alsoFor: [], show: true, term: termsOfGrade.value[0]?.id ?? 'winter', subject: '', name: '', nameTouched: false, promo: true, countsForMulti: true })
  fillDefaults()
}
function fillDefaults() {
  const same = gradeCourses.value.filter(c => c.term === nc.term)
  nc.lessons = mode(same.map(c => c.lessons), 15)
  nc.unitPrice = unified[nc.term] ?? mode(same.map(c => c.unitPrice), 100)
  if (!nc.nameTouched) nc.name = autoName()
}
watch(() => [nc.term, nc.subject], fillDefaults)
function createCourse() {
  if (!nc.subject.trim()) return showToast('请填写科目')
  if (!(nc.lessons > 0)) return showToast('请填写节数')
  const c: ClassCourse = {
    id: `${courseGrade.value}-${nc.term}-${Date.now().toString(36)}`, grade: courseGrade.value, term: nc.term,
    subject: nc.subject.trim(), name: nc.name.trim() || autoName(), lessons: Number(nc.lessons), unitPrice: Number(nc.unitPrice),
    promo: nc.promo, countsForMulti: nc.countsForMulti,
    ...(nc.alsoFor.length ? { alsoFor: [...nc.alsoFor] } : {}),
  }
  d.value.courses.push(c)
  nc.show = false; openCourse.value = c.id
  showSuccessToast('已新增，老师端选课里会出现这门课')
}

// ---------- 删除课程（连带删掉用到它的特价/打包） ----------
async function removeCourse(c: ClassCourse) {
  const used = d.value.rules.filter(r => (r.type === 'coursePrice' && r.courseId === c.id) || (r.type === 'bundle' && r.courseIds.includes(c.id)))
  await showConfirmDialog({ title: `删除「${c.name}」？`, message: used.length ? `有 ${used.length} 条特价/打包规则用到它，也会一起删除。` : '' })
  d.value.courses = d.value.courses.filter(x => x !== c)
  d.value.rules = d.value.rules.filter(r => !used.includes(r))
}
</script>

<template>
  <GradeChips />
  <div class="card">
    <div class="sec">统一价格表：本年级参加优惠的课按这个每节原价</div>
    <van-field v-for="t in promoTerms" :key="t.id" v-model.number="unified[t.id]" type="number" :label="`${t.name}每节`">
      <template #extra><span class="muted">元&nbsp;</span><van-button size="mini" plain type="primary" @click="applyUnified(t.id)">应用到全部</van-button></template>
    </van-field>
  </div>

  <div v-for="t in termsOfGrade" :key="t.id">
    <div class="sec">{{ t.name }} · 点课程名展开修改</div>
    <div class="card">
      <div v-for="c in gradeCourses.filter(c => c.term === t.id)" :key="c.id" class="crow-wrap">
        <div class="crow">
          <div class="cname" @click="openCourse = openCourse === c.id ? null : c.id">
            {{ c.name }}<span v-if="!c.promo" class="tag-np">不参加优惠</span><span v-if="c.alsoFor?.length" class="tag-mix">也对{{ c.alsoFor.map(gradeName).join('、') }}开放</span>
            <div class="muted">{{ c.subject }} · 每节 {{ c.unitPrice }} 元 · 共 {{ c.lessons * c.unitPrice }} 元</div>
          </div>
          <van-stepper v-model="c.lessons" integer min="1" max="200" input-width="40px" button-size="26px" />
          <span class="muted">节</span>
        </div>
        <div v-if="openCourse === c.id" class="cedit">
          <van-field v-model="c.name" label="名称" />
          <van-field v-model="c.subject" label="科目" placeholder="同科连报靠它配对" />
          <van-field label="学期"><template #input><div>
            <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: c.term === x.id }" @click="c.term = x.id">{{ x.name }}</span>
          </div></template></van-field>
          <van-field v-model.number="c.unitPrice" type="number" label="每节原价"><template #extra>元</template></van-field>
          <van-field label="也对这些年级开放"><template #input><div>
            <span v-for="g in otherGrades" :key="g.id" class="chip sm" :class="{ on: c.alsoFor?.includes(g.id) }" @click="toggleAlso(c, g.id)">{{ g.name }}</span>
            <div class="muted">合班课用，如初一初二合班化学：挂在初一，这里勾初二。初二学生报它时算初二的一科，按初二的优惠算</div>
          </div></template></van-field>
          <van-cell title="参加优惠活动"><template #right-icon><van-switch v-model="c.promo" size="20" /></template></van-cell>
          <van-cell title="计入多科科数"><template #right-icon><van-switch v-model="c.countsForMulti" size="20" /></template></van-cell>
          <van-cell title="老生沿用入班年级价格" label="如校长班：初一入班 160，到初三仍按 160。各年级同科目的课都要打开">
            <template #right-icon><van-switch :model-value="!!c.priceLock" size="20" @update:model-value="(v: boolean) => (c.priceLock = v)" /></template>
          </van-cell>
          <van-field v-model="c.note" label="备注" placeholder="如：校长班，不参加任何优惠" />
          <div class="right"><van-button size="mini" type="danger" plain @click="removeCourse(c)">删除这门课</van-button></div>
        </div>
      </div>
    </div>
  </div>
  <template v-if="openedHere.length">
    <div class="sec">其他年级对{{ gradeName(courseGrade) }}开放的合班课 · 去它所在的年级修改</div>
    <div class="card">
      <div v-for="c in openedHere" :key="c.id" class="crow"><div class="cname" @click="courseGrade = c.grade; openCourse = c.id">
        {{ c.name }}<span class="tag-mix">{{ gradeName(c.grade) }}的课</span>
        <div class="muted">{{ termName(c.term) }} · {{ c.subject }} · {{ c.lessons }} 节 × {{ c.unitPrice }} 元</div>
      </div></div>
    </div>
  </template>
  <div class="pad"><van-button block type="primary" plain icon="plus" @click="openNew">给{{ gradeName(courseGrade) }}新建课程</van-button></div>

  <van-popup v-model:show="nc.show" position="bottom" round closeable teleport="body">
    <div class="adm"><div class="pad">
      <h3>新建{{ gradeName(courseGrade) }}课程</h3>
      <van-field label="学期"><template #input><div>
        <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: nc.term === x.id }" @click="nc.term = x.id">{{ x.name }}</span>
      </div></template></van-field>
      <van-field v-model="nc.subject" label="科目" placeholder="如：物理" />
      <div class="chips"><span v-for="sj in subjectsOfGrade" :key="sj" class="chip sm" :class="{ on: nc.subject === sj }" @click="nc.subject = sj">{{ sj }}</span></div>
      <van-field v-model="nc.name" label="名称" @update:model-value="nc.nameTouched = true" />
      <van-field label="节数"><template #input><van-stepper v-model="nc.lessons" integer min="1" max="200" /></template></van-field>
      <van-field v-model.number="nc.unitPrice" type="number" label="每节原价"><template #extra>元</template></van-field>
      <van-field label="也对这些年级开放"><template #input><div>
            <span v-for="g in otherGrades" :key="g.id" class="chip sm" :class="{ on: nc.alsoFor?.includes(g.id) }" @click="toggleAlso(nc, g.id)">{{ g.name }}</span>
            <div class="muted">合班课用，如初一初二合班化学：挂在初一，这里勾初二。初二学生报它时算初二的一科，按初二的优惠算</div>
          </div></template></van-field>
      <van-cell title="参加优惠活动"><template #right-icon><van-switch v-model="nc.promo" size="20" /></template></van-cell>
      <van-cell title="计入多科科数"><template #right-icon><van-switch v-model="nc.countsForMulti" size="20" /></template></van-cell>
      <div class="muted pad-s">节数和价格默认取本年级同学期最常见的值；多科价、早报等活动会自动套用到新课程。</div>
      <van-button block type="primary" class="mt" @click="createCourse">新建</van-button>
    </div></div>
  </van-popup>
</template>
