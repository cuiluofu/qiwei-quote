<script setup lang="ts">
// 通用和算例：海报标题、抹零方式；算例列表、导入老师反馈的算例
import { ref } from 'vue'
import { showToast, showConfirmDialog } from 'vant'
import { runCase } from '../../engine/validate'
import { parseCaseText } from '../../lib/caseCode'
import { useAdmin, useDraft } from '../state'
const { gradeName } = useAdmin()
const d = useDraft()

const ROUND_MODES = [{ id: 'floor', name: '去掉角分' }, { id: 'round', name: '四舍五入到元' }, { id: 'none', name: '保留角分' }] as const
const ROUND_AT = [{ id: 'end', name: '只在最后' }, { id: 'line', name: '每门课各自' }] as const

const showAll = ref(false)
async function removeCase(i: number) {
  const c = d.value.cases![i]
  await showConfirmDialog({ title: '删除这条算例？', message: c.desc })
  d.value.cases!.splice(i, 1)
}

const importText = ref('')
function importCase() {
  const r = parseCaseText(importText.value)
  if (!r) return showToast('没找到算例码，请把老师发来的整段文字粘贴进来')
  const cfg = d.value
  const names = [
    ...cfg.courses.filter(c => r.input.courseIds.includes(c.id)).map(c => c.name),
    ...(r.input.personal ?? []).map(p => `${gradeName(p.grade)}${cfg.personalModes.find(m => m.id === p.mode)?.name}${p.hours}小时`),
  ]
  const base = { payDate: r.input.payDate, courseIds: r.input.courseIds, personal: r.input.personal?.length ? r.input.personal : undefined, entryGrade: r.input.entryGrade, grade: r.input.grade }
  const got = runCase(cfg, { id: '', desc: '', expected: 0, ...base }).total
  cfg.cases = cfg.cases ?? []
  cfg.cases.push({ id: `c${Date.now().toString(36)}`, desc: `${names.join('+')}（${r.input.payDate} 缴费）`, ...base,
    expected: r.expected ?? got, source: `老师反馈 ${new Date().toLocaleDateString('zh-CN')}` })
  importText.value = ''
  showToast(r.expected !== undefined && r.expected !== got ? `已加入。按现在的规则算是 ${got} 元，老师说应是 ${r.expected} 元，检查时会提示` : '已加入')
}
</script>

<template>
  <div class="card">
    <van-field v-model="d.title" label="海报标题" />
    <van-field label="抹零"><template #input><div>
      <span v-for="m in ROUND_MODES" :key="m.id" class="chip sm" :class="{ on: d.rounding.mode === m.id }" @click="d.rounding.mode = m.id">{{ m.name }}</span>
    </div></template></van-field>
    <van-field label="在哪一步"><template #input><div>
      <span v-for="m in ROUND_AT" :key="m.id" class="chip sm" :class="{ on: d.rounding.at === m.id }" @click="d.rounding.at = m.id">{{ m.name }}</span>
    </div></template></van-field>
  </div>

  <div class="sec">算例（每次发布前都会自动核对）</div>
  <div v-if="d.cases?.length" class="card case-list">
    <div v-for="(c, i) in showAll ? d.cases : d.cases.slice(0, 3)" :key="c.id" class="case-row">
      <div class="case-main">
        <div class="case-desc">{{ c.desc }}</div>
        <div class="muted case-sub">应收 <b>{{ c.expected }}</b> 元<template v-if="c.source"> · {{ c.source }}</template></div>
      </div>
      <van-icon name="delete-o" class="case-del" @click="removeCase(i)" />
    </div>
    <div v-if="d.cases.length > 3" class="case-more" @click="showAll = !showAll">{{ showAll ? '收起' : `展开全部 ${d.cases.length} 条` }}</div>
  </div>
  <div class="card">
    <van-field v-model="importText" type="textarea" rows="3" label="导入算例" placeholder="把老师点“这个价格不对”后发来的整段文字粘贴到这里" />
    <div class="right"><van-button size="small" type="primary" plain @click="importCase">加入算例</van-button></div>
  </div>
</template>
