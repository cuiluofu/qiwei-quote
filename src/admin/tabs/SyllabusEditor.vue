<script setup lang="ts">
// 编辑一份大纲：基本信息、用于哪些课程、内容（模板/原图）、预览、删除
import { computed, ref } from 'vue'
import { showToast, showConfirmDialog, showLoadingToast, closeToast } from 'vant'
import type { Syllabus, SyllabusUnit } from '../../engine/types'
import { useDraft, errMsg } from '../state'
import { parseSyllabusText } from '../../syllabus/parse'
import { store } from '../../lib/store'
import { useImageUrls } from '../../lib/images'
import SyllabusPreview from '../../components/SyllabusPreview.vue'

const props = defineProps<{ s: Syllabus }>()
const emit = defineEmits<{ close: [] }>()
const d = useDraft()
const s = computed(() => props.s)
const show = ref(true)
const close = () => { show.value = false; emit('close') }
const showPrev = ref(false)
const LEVELS = [{ v: undefined, n: '不标' }, { v: 1, n: '基础' }, { v: 2, n: '提高' }, { v: 3, n: '拔高' }] as const

// ---------- 用于哪些课程（同学科的课） ----------
const candidates = computed(() => d.value.courses.filter(c => c.subject === s.value.subject || c.syllabusId === s.value.id)
  .sort((a, b) => Number(b.grade === s.value.grade) - Number(a.grade === s.value.grade)))
function toggleCourse(id: string) {
  const c = d.value.courses.find(x => x.id === id)!
  if (c.syllabusId === s.value.id) delete c.syllabusId
  else c.syllabusId = s.value.id
}
const otherName = (id?: string) => id && id !== s.value.id ? (d.value.syllabi ?? []).find(x => x.id === id)?.name : ''
const subjects = computed(() => [...new Set(d.value.courses.map(c => c.subject))])

// ---------- 模板内容的列表编辑 ----------
const move = <T,>(arr: T[], i: number, k: number) => { const j = i + k; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]] }
const ensure = () => { const x = s.value; x.stats ??= []; x.pains ??= []; x.gains ??= []; x.units ??= [] }
ensure()
const pointsText = (u: SyllabusUnit) => u.points.join('\n')
const setPoints = (u: SyllabusUnit, v: string) => { u.points = v.split('\n').map(x => x.trim()).filter(Boolean) }
const pasteText = ref('')
async function splitPaste() {
  const r = parseSyllabusText(pasteText.value)
  if (!r.units.length) return showToast('没认出“第几节/第几讲”，请检查粘贴的文字')
  if (s.value.units?.length) await showConfirmDialog({ title: `用拆出的 ${r.units.length} 行替换现在的课程安排？` })
  s.value.units = r.units; pasteText.value = ''
  showToast(`已拆出 ${r.units.length} 行，请逐行核对`)
}

// ---------- 原图 ----------
const urls = useImageUrls(() => s.value.images ?? [])
const fileEl = ref<HTMLInputElement>()
async function addImages(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  if (!files.length) return
  showLoadingToast({ message: '正在上传…', forbidClick: true, duration: 0 })
  try {
    const { readPdf, compressImage } = await import('../../syllabus/pdf')
    const blobs: Blob[] = []
    for (const f of files) {
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) blobs.push(...(await readPdf(f)).pages)
      else blobs.push(await compressImage(f))
    }
    const refs = await Promise.all(blobs.map((b, i) => store.uploadImage(b, `img${i + 1}.jpg`)))
    s.value.images = [...(s.value.images ?? []), ...refs]
    closeToast()
  } catch (err) { closeToast(); showToast('上传失败：' + errMsg(err)) }
}

async function remove() {
  const used = d.value.courses.filter(c => c.syllabusId === s.value.id)
  await showConfirmDialog({ title: `删除「${s.value.name}」？`, message: used.length ? `${used.length} 门课正在用它，删除后这些课就没有大纲了。` : '' })
  used.forEach(c => delete c.syllabusId)
  d.value.syllabi = (d.value.syllabi ?? []).filter(x => x.id !== s.value.id)
  close()
}
</script>

<template>
  <van-popup :show="show" position="right" :style="{ width: '100%', height: '100%' }" teleport="body" @update:show="v => { if (!v) close() }">
    <div class="adm syl-ed">
      <van-nav-bar :title="s.name" left-text="返回" left-arrow right-text="预览" @click-left="close" @click-right="showPrev = true" />

      <div class="sec">基本信息</div>
      <div class="card">
        <van-field v-model="s.name" label="名称" placeholder="后台里看的，如“初三数学寒假”" />
        <van-field label="学科"><template #input><div>
          <span v-for="sj in subjects" :key="sj" class="chip sm" :class="{ on: s.subject === sj }" @click="s.subject = sj">{{ sj }}</span>
        </div></template></van-field>
        <van-field label="年级"><template #input><div>
          <span v-for="g in d.grades" :key="g.id" class="chip sm" :class="{ on: s.grade === g.id }" @click="s.grade = g.id">{{ g.name }}</span>
        </div></template></van-field>
        <div class="pad-s muted">学科决定配色和图形，年级决定强调色。</div>
      </div>

      <div class="sec">用于哪些课程 · 点选</div>
      <div class="card chips">
        <span v-for="c in candidates" :key="c.id" class="chip sm" :class="{ on: c.syllabusId === s.id }" @click="toggleCourse(c.id)">
          {{ c.name }}<template v-if="otherName(c.syllabusId)">（现用：{{ otherName(c.syllabusId) }}）</template>
        </span>
        <div v-if="!candidates.length" class="muted">没有“{{ s.subject }}”的课程</div>
      </div>

      <template v-if="s.kind === 'image'">
        <div class="sec">图片 · 按顺序发给家长</div>
        <div class="card">
          <div v-for="(u, i) in urls" :key="i" class="syl-imgrow">
            <img :src="u" />
            <div class="syl-ops">
              <van-icon name="arrow-up" @click="move(s.images!, i, -1)" /><van-icon name="arrow-down" @click="move(s.images!, i, 1)" />
              <van-icon name="delete-o" @click="s.images!.splice(i, 1)" />
            </div>
          </div>
          <div class="right"><van-button size="small" plain type="primary" icon="plus" @click="fileEl?.click()">添加图片或 PDF</van-button></div>
          <input ref="fileEl" type="file" accept="application/pdf,.pdf,image/*" multiple hidden @change="addImages" />
        </div>
      </template>

      <template v-else>
        <div class="sec">头部</div>
        <div class="card">
          <van-field v-model="s.title" label="大标题" placeholder="初三数学" />
          <van-field v-model="s.subtitle" label="副标题" placeholder="寒假班 · 2027" />
          <van-field v-model="s.headline" type="textarea" rows="2" autosize label="这期学什么" placeholder="一两句话，具体说学什么。换行会照样换行" />
          <div v-for="(x, i) in s.stats" :key="i" class="syl-line">
            <input v-model="x.value" class="num" placeholder="15" /><input v-model="x.label" class="inp-s" placeholder="节课" />
            <van-icon name="cross" @click="s.stats!.splice(i, 1)" />
          </div>
          <div class="right"><van-button v-if="(s.stats?.length ?? 0) < 3" size="mini" plain @click="s.stats!.push({ value: '', label: '' })">＋ 数字亮点（最多 3 个）</van-button></div>
        </div>

        <div class="sec">痛点：不学会怎样（红色区块，不填就不显示）</div>
        <div class="card">
          <van-field v-model="s.whyTitle" label="区块标题" placeholder="为什么是这个寒假" />
          <div v-for="(p, i) in s.pains" :key="i" class="syl-item">
            <div class="syl-item-h">第 {{ i + 1 }} 条 <span><van-icon name="arrow-up" @click="move(s.pains!, i, -1)" /><van-icon name="delete-o" @click="s.pains!.splice(i, 1)" /></span></div>
            <van-field v-model="p.title" label="一句话" placeholder="「圆」没学完，开学就要接着用" />
            <van-field v-model="p.text" type="textarea" autosize rows="1" label="说明" />
            <van-field v-model="p.stress" type="textarea" autosize rows="1" label="后果（红字）" placeholder="这几块拿不下，高分段就拉开了" />
          </div>
          <div class="right"><van-button size="mini" plain @click="s.pains!.push({ title: '', text: '', stress: '' })">＋ 加一条</van-button></div>
          <div class="pad-s muted">写真实的考点和后果，不夸大、不制造焦虑。</div>
        </div>

        <div class="sec">学完能做到（建议 4 条）</div>
        <div class="card">
          <div v-for="(g, i) in s.gains" :key="i" class="syl-line">
            <input v-model="g.title" class="inp-s short" placeholder="圆" /><input v-model="g.text" class="inp-s" placeholder="圆周角、垂径定理计算" />
            <van-icon name="cross" @click="s.gains!.splice(i, 1)" />
          </div>
          <div class="right"><van-button size="mini" plain @click="s.gains!.push({ title: '', text: '' })">＋ 加一条</van-button></div>
        </div>

        <div class="sec">课程安排</div>
        <div class="card">
          <div v-for="(u, i) in s.units" :key="i" class="syl-item">
            <div class="syl-item-h">第 {{ i + 1 }} 行 <span><van-icon name="arrow-up" @click="move(s.units!, i, -1)" /><van-icon name="arrow-down" @click="move(s.units!, i, 1)" /><van-icon name="delete-o" @click="s.units!.splice(i, 1)" /></span></div>
            <div class="syl-line"><input v-model="u.range" class="inp-s short" placeholder="第 1–3 节" /><input v-model="u.tag" class="inp-s short" placeholder="专题一（选填）" /></div>
            <van-field v-model="u.title" label="标题" />
            <van-field label="难度"><template #input><div>
              <span v-for="l in LEVELS" :key="l.n" class="chip sm" :class="{ on: u.level === l.v }" @click="u.level = l.v">{{ l.n }}</span>
            </div></template></van-field>
            <van-field :model-value="pointsText(u)" type="textarea" autosize rows="2" label="要点" placeholder="一行一个" @update:model-value="(v: string) => setPoints(u, v)" />
          </div>
          <div class="right"><van-button size="mini" plain @click="s.units!.push({ range: '', title: '', points: [] })">＋ 加一行</van-button></div>
          <van-field v-model="pasteText" type="textarea" rows="3" label="粘贴拆分" placeholder="把大纲文字整段粘贴进来，按“第几节/第几讲”自动拆成上面的课程安排" />
          <div class="right"><van-button size="mini" type="primary" plain @click="splitPaste">自动拆分</van-button></div>
        </div>

        <div class="card">
          <van-field v-model="s.footer" label="底部小字" placeholder="课程以实际授课为准" />
          <van-cell title="文案已请任课老师确认" label="没确认时，检查发布会提醒">
            <template #right-icon><van-switch :model-value="!s.unconfirmed" size="20" @update:model-value="(v: boolean) => { if (v) delete s.unconfirmed; else s.unconfirmed = true }" /></template>
          </van-cell>
        </div>
      </template>

      <div class="pad">
        <van-button block type="primary" @click="showPrev = true">预览</van-button>
        <van-button block plain type="danger" class="mt" @click="remove">删除这份大纲</van-button>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="showPrev" position="bottom" round closeable teleport="body" :style="{ height: '92%' }">
    <div style="padding: 44px 12px 20px"><SyllabusPreview :s="s" school="青岛启维文化培训学校" /></div>
  </van-popup>
</template>
