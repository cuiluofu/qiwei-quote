<script setup lang="ts">
// 课程大纲：列表、上传 PDF/图片新建、打开编辑
import { computed, ref } from 'vue'
import { showToast, showLoadingToast, closeToast } from 'vant'
import type { Syllabus } from '../../engine/types'
import { useAdmin, useDraft, errMsg } from '../state'
import { blankTemplate, blankImage } from '../../syllabus/blank'
import { parseSyllabusText } from '../../syllabus/parse'
import { store, bundledConfig } from '../../lib/store'
import SyllabusEditor from './SyllabusEditor.vue'

const { courseGrade, gradeName } = useAdmin()
const d = useDraft()
const list = computed(() => d.value.syllabi ?? [])
const usedBy = (s: Syllabus) => d.value.courses.filter(c => c.syllabusId === s.id).map(c => c.name)
const editing = ref<Syllabus | null>(null)
const subjects = computed(() => [...new Set(d.value.courses.map(c => c.subject))])
const subject = ref('数学')

function add(s: Syllabus) {
  d.value.syllabi = [...(d.value.syllabi ?? []), s]
  editing.value = d.value.syllabi.at(-1)!
}
function newBlank() { add(blankTemplate(subject.value, courseGrade.value, gradeName(courseGrade.value))) }

// ---------- 上传 ----------
const fileEl = ref<HTMLInputElement>()
async function onFiles(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  if (!files.length) return
  const g = courseGrade.value, gn = gradeName(g)
  try {
    const pdf = files.find(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))
    if (pdf) {
      showLoadingToast({ message: '正在读取 PDF…', forbidClick: true, duration: 0 })
      const { readPdf } = await import('../../syllabus/pdf')
      const r = await readPdf(pdf)
      closeToast()
      const parsed = parseSyllabusText(r.text)
      const choice = await pick(parsed.units.length)
      if (choice === 'image') {
        showLoadingToast({ message: '正在上传…', forbidClick: true, duration: 0 })
        const refs = await Promise.all(r.pages.map((b, i) => store.uploadImage(b, `p${i + 1}.jpg`)))
        closeToast()
        add(blankImage(subject.value, g, gn, refs))
      } else if (choice === 'template') {
        const s = blankTemplate(subject.value, g, gn)
        s.units = parsed.units
        s.stats = [{ value: String(parsed.units.length), label: '个单元' }]
        s.unconfirmed = true
        add(s)
        showToast(parsed.units.length ? `自动拆出 ${parsed.units.length} 行课程安排，请逐行核对` : '没认出课次，请手动填写课程安排')
      }
    } else {
      showLoadingToast({ message: '正在上传…', forbidClick: true, duration: 0 })
      const { compressImage } = await import('../../syllabus/pdf')
      const refs = await Promise.all(files.map(async (f, i) => store.uploadImage(await compressImage(f), `img${i + 1}.jpg`)))
      closeToast()
      add(blankImage(subject.value, g, gn, refs))
    }
  } catch (err) { closeToast(); showToast('读取失败：' + errMsg(err)) }
}
// 选择“原样发 / 套模板”的底部菜单
const sheet = ref<{ show: boolean; n: number; done?: (v: 'image' | 'template' | null) => void }>({ show: false, n: 0 })
function pick(n: number): Promise<'image' | 'template' | null> {
  return new Promise(ok => { sheet.value = { show: true, n, done: ok } })
}
const sheetActions = computed(() => [
  { name: '原样发', subname: 'PDF 每页转成图片，原样发送，不用整理', value: 'image' as const },
  { name: '套用统一模板', subname: sheet.value.n ? `自动拆出 ${sheet.value.n} 行课程安排，再补充文案` : '没认出课次，需要手动填写', value: 'template' as const },
])
function sheetDone(v: 'image' | 'template' | null) { sheet.value.show = false; sheet.value.done?.(v); sheet.value.done = undefined }

// 线上旧版本里还没有大纲：一键导入整理好的内置大纲
const bundled = bundledConfig()
function importBundled() {
  const have = new Set(list.value.map(s => s.id))
  const add = (bundled.syllabi ?? []).filter(s => !have.has(s.id))
  d.value.syllabi = [...list.value, ...add]
  for (const c of d.value.courses) {
    const b = bundled.courses.find(x => x.id === c.id)
    if (b?.syllabusId && !c.syllabusId && add.some(s => s.id === b.syllabusId)) c.syllabusId = b.syllabusId
  }
  showToast(`已导入 ${add.length} 份大纲`)
}
const canImport = computed(() => (bundled.syllabi ?? []).some(s => !list.value.some(x => x.id === s.id)))
</script>

<template>
  <div class="card pad-s">
    <p class="muted">大纲会在老师“发给家长”时附在报价后面。两种做法：<b>原样发</b>（上传学校做好的图或 PDF）、<b>套模板</b>（填内容，自动生成统一风格的图）。</p>
  </div>
  <div class="card">
    <van-field label="学科"><template #input><div>
      <span v-for="sj in subjects" :key="sj" class="chip sm" :class="{ on: subject === sj }" @click="subject = sj">{{ sj }}</span>
    </div></template></van-field>
    <div class="pad-s muted">新建的大纲默认是{{ gradeName(courseGrade) }}（在“课程原价”里切年级），打开后都能改。</div>
    <div class="syl-btns">
      <van-button size="small" type="primary" icon="photo-o" @click="fileEl?.click()">上传 PDF 或图片</van-button>
      <van-button size="small" plain icon="plus" @click="newBlank">空白新建（套模板）</van-button>
    </div>
    <input ref="fileEl" type="file" accept="application/pdf,.pdf,image/*" multiple hidden @change="onFiles" />
  </div>
  <div v-if="canImport" class="pad"><van-button block plain type="primary" @click="importBundled">导入已整理好的 {{ bundled.syllabi?.length }} 份大纲</van-button></div>

  <div class="sec">全部大纲 · 点开修改、预览、选择用于哪些课程</div>
  <div class="card">
    <div v-for="s in list" :key="s.id" class="crow" @click="editing = s">
      <div class="cname">
        {{ s.name }}<span class="tag-mix">{{ s.kind === 'image' ? '原图' : '模板' }}</span><span v-if="s.unconfirmed" class="tag-np">文案待确认</span>
        <div class="muted">{{ usedBy(s).length ? '用于：' + usedBy(s).join('、') : '还没有课程用它' }}</div>
      </div>
      <van-icon name="arrow" color="#bbb" />
    </div>
    <div v-if="!list.length" class="pad muted">还没有大纲</div>
  </div>

  <van-action-sheet :show="sheet.show" title="这份 PDF 怎么发给家长？" :actions="sheetActions" cancel-text="取消" teleport="body"
    @select="(a: { value: 'image' | 'template' }) => sheetDone(a.value)" @cancel="sheetDone(null)" @click-overlay="sheetDone(null)" />
  <SyllabusEditor v-if="editing" :s="editing" @close="editing = null" />
</template>
