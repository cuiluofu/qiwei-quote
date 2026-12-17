<script setup lang="ts">
// 课程大纲管理（全屏页）：列表、上传 PDF/图片新建、导入整理好的大纲、打开编辑。
// 和价格草稿无关：每份大纲在编辑页里单独保存、上线。
import { computed, onMounted, ref } from 'vue'
import { showToast, showLoadingToast, closeToast, showConfirmDialog } from 'vant'
import type { Syllabus } from '../../engine/types'
import { errMsg } from '../state'
import { blankTemplate, blankImage } from '../../syllabus/blank'
import { parseSyllabusText } from '../../syllabus/parse'
import { store } from '../../lib/store'
import type { SyllabusState } from './state'
import SyllabusEditor from './SyllabusEditor.vue'

const props = defineProps<{ st: SyllabusState }>()
const show = defineModel<boolean>('show', { required: true })
const st = props.st
onMounted(() => st.load().catch(e => showToast('读取大纲失败：' + errMsg(e))))

const editing = ref<Syllabus | null>(null)
const source = ref('') // 从 PDF 抽出的原文，给 AI 起草用（不保存）
const subjects = computed(() => [...new Set(st.courses().map(c => c.subject))])
const subject = ref('数学')
const grade = ref('g8')
const sorted = computed(() => [...st.list.value].sort((a, b) => (a.status === b.status ? 0 : a.status === 'draft' ? -1 : 1) || a.name.localeCompare(b.name, 'zh')))

function open(s: Syllabus, text = '') { editing.value = s; source.value = text }
const gname = () => st.gradeName(grade.value)
function newBlank() { open(blankTemplate(subject.value, grade.value, gname())) }

// ---------- 上传 ----------
const fileEl = ref<HTMLInputElement>()
async function onFiles(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  if (!files.length) return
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
        open(blankImage(subject.value, grade.value, gname(), refs))
      } else if (choice === 'template') {
        const s = blankTemplate(subject.value, grade.value, gname())
        s.units = parsed.units
        s.stats = [{ value: String(parsed.units.length), label: '个单元' }]
        s.unconfirmed = true
        open(s, r.text)
        showToast(parsed.units.length ? `自动拆出 ${parsed.units.length} 行课程安排，请逐行核对` : '没认出课次，请手动填写课程安排')
      }
    } else {
      showLoadingToast({ message: '正在上传…', forbidClick: true, duration: 0 })
      const { compressImage } = await import('../../syllabus/pdf')
      const refs = await Promise.all(files.map(async (f, i) => store.uploadImage(await compressImage(f), `img${i + 1}.jpg`)))
      closeToast()
      open(blankImage(subject.value, grade.value, gname(), refs))
    }
  } catch (err) { closeToast(); showToast('读取失败：' + errMsg(err)) }
}
// 选择“原样发 / 套模板”的底部菜单
const sheet = ref<{ show: boolean; n: number; done?: (v: 'image' | 'template' | null) => void }>({ show: false, n: 0 })
const pick = (n: number) => new Promise<'image' | 'template' | null>(ok => { sheet.value = { show: true, n, done: ok } })
const sheetActions = computed(() => [
  { name: '原样发', subname: 'PDF 每页转成图片，原样发送，不用整理', value: 'image' as const },
  { name: '套用统一模板', subname: sheet.value.n ? `自动拆出 ${sheet.value.n} 行课程安排，再补充文案` : '没认出课次，需要手动填写', value: 'template' as const },
])
function sheetDone(v: 'image' | 'template' | null) { sheet.value.show = false; sheet.value.done?.(v); sheet.value.done = undefined }

async function importBundled() {
  await showConfirmDialog({ title: `导入 ${st.notImported.value.length} 份整理好的大纲？`, message: '导入后直接上线，老师端马上能发。文案标着“待确认”，请任课老师看过后在大纲里确认。' })
  showLoadingToast({ message: '正在导入…', forbidClick: true, duration: 0 })
  try { await st.importBundled(); closeToast(); showToast('已导入') } catch (e) { closeToast(); showToast('导入失败：' + errMsg(e)) }
}
</script>

<template>
  <van-popup v-model:show="show" position="right" :style="{ width: '100%', height: '100%' }" teleport="body">
    <div class="adm syl-ed">
      <van-nav-bar title="课程大纲" left-text="返回" left-arrow @click-left="show = false" />
      <div class="card pad-s">
        <p class="muted">老师“发给家长”时，大纲附在报价后面。每份大纲单独保存、单独上线，<b>和价格版本无关</b>，随时可以加。</p>
      </div>
      <div v-if="st.notImported.value.length" class="pad"><van-button block plain type="primary" @click="importBundled">导入整理好的 {{ st.notImported.value.length }} 份大纲</van-button></div>

      <div class="sec">新建</div>
      <div class="card">
        <van-field label="学科"><template #input><div>
          <span v-for="sj in subjects" :key="sj" class="chip sm" :class="{ on: subject === sj }" @click="subject = sj">{{ sj }}</span>
        </div></template></van-field>
        <van-field label="年级"><template #input><div>
          <span v-for="g in st.grades()" :key="g.id" class="chip sm" :class="{ on: grade === g.id }" @click="grade = g.id">{{ g.name }}</span>
        </div></template></van-field>
        <div class="syl-btns">
          <van-button size="small" type="primary" icon="photo-o" @click="fileEl?.click()">上传 PDF 或图片</van-button>
          <van-button size="small" plain icon="plus" @click="newBlank">空白新建（套模板）</van-button>
        </div>
        <input ref="fileEl" type="file" accept="application/pdf,.pdf,image/*" multiple hidden @change="onFiles" />
      </div>

      <div class="sec">全部大纲 · 点开修改、预览、上线</div>
      <div class="card">
        <div v-for="s in sorted" :key="s.id" class="crow" @click="open(s)">
          <div class="cname">
            {{ s.name }}<span class="tag-mix">{{ s.kind === 'image' ? '原图' : '模板' }}</span>
            <span v-if="s.status === 'draft'" class="tag-draft">草稿</span><span v-if="s.unconfirmed" class="tag-np">文案待确认</span>
            <div class="muted">{{ s.courseIds.length ? '用于：' + s.courseIds.map(st.courseName).join('、') : '还没选课程' }}</div>
          </div>
          <van-icon name="arrow" color="#bbb" />
        </div>
        <div v-if="st.loading.value" class="pad muted">加载中…</div>
        <div v-else-if="!st.list.value.length" class="pad muted">还没有大纲</div>
      </div>
    </div>
  </van-popup>

  <van-action-sheet :show="sheet.show" title="这份 PDF 怎么发给家长？" :actions="sheetActions" cancel-text="取消" teleport="body"
    @select="(a: { value: 'image' | 'template' }) => sheetDone(a.value)" @cancel="sheetDone(null)" @click-overlay="sheetDone(null)" />
  <SyllabusEditor v-if="editing" :st="st" :original="editing" :source="source" @close="editing = null" />
</template>
