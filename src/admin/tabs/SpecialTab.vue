<script setup lang="ts">
// 特价打包：某门课整期固定价；几门课一起报合计固定价
import type { BundleRule } from '../../engine/types'
import { useAdmin, useDraft, toggleIn } from '../state'
import RuleCard from './RuleCard.vue'
const { rulesOf, addRule } = useAdmin()
const d = useDraft()
const courseName = (id: string) => d.value.courses.find(c => c.id === id)?.name ?? `（已删除的课程 ${id}）`
function addToBundle(r: BundleRule, e: Event) {
  const el = e.target as HTMLSelectElement
  if (el.value) toggleIn(r.courseIds, el.value)
  el.value = ''
}
</script>

<template>
  <div class="sec">整期特价（某门课整期按固定金额收）</div>
  <RuleCard v-for="r in rulesOf('coursePrice')" :key="r.id" :rule="r">
    <van-field v-model="r.name" label="名称" />
    <van-field label="课程"><template #input>
      <select v-model="r.courseId" class="sel wide"><option v-for="c in d.courses" :key="c.id" :value="c.id">{{ c.name }}</option></select>
    </template></van-field>
    <van-field v-model.number="r.total" type="number" label="整期金额"><template #extra>元</template></van-field>
  </RuleCard>
  <div class="pad"><van-button block plain icon="plus" @click="addRule('coursePrice')">新增整期特价</van-button></div>

  <div class="sec">打包价（几门课一起报，合计固定金额）</div>
  <RuleCard v-for="r in rulesOf('bundle')" :key="r.id" :rule="r">
    <van-field v-model="r.name" label="名称" />
    <div class="pad-s">
      <div v-for="id in r.courseIds" :key="id" class="muted">· {{ courseName(id) }} <van-icon name="cross" @click="toggleIn(r.courseIds, id)" /></div>
      <select class="sel wide" @change="e => addToBundle(r, e)">
        <option value="">+ 添加课程</option>
        <option v-for="c in d.courses.filter(c => !r.courseIds.includes(c.id))" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </div>
    <van-field v-model.number="r.total" type="number" label="合计金额"><template #extra>元</template></van-field>
  </RuleCard>
  <div class="pad"><van-button block plain icon="plus" @click="addRule('bundle')">新增打包价</van-button></div>
</template>
