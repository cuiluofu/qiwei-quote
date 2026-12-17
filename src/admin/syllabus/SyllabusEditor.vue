<script setup lang="ts">
// 编辑一份大纲：在副本上改，点“保存”才写入；可以上线 / 下线 / 删除。和价格草稿无关。
import { computed, ref } from 'vue'
import { showToast, showConfirmDialog, showLoadingToast, closeToast, showSuccessToast, showDialog } from 'vant'
import type { Syllabus, SyllabusUnit } from '../../engine/types'
import { errMsg } from '../state'
import { parseSyllabusText } from '../../syllabus/parse'
import { checkSyllabus } from '../../syllabus/check'
import { store } from '../../lib/store'
import { useImageUrls } from '../../lib/images'
import SyllabusPreview from '../../components/SyllabusPreview.vue'
import type { SyllabusState } from './state'
import { buildAiMessages, parseAiDraft } from '../../syllabus/ai'

const props = defineProps<{ st: SyllabusState; original: Syllabus; source?: string }>()
const emit = defineEmits<{ close: [] }>()
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const s = ref<Syllabus>(clone(props.original))
if (s.value.kind === 'template') { const x = s.value; x.stats ??= []; x.pains ??= []; x.gains ??= []; x.units ??= [] }
const saved = ref(JSON.stringify(s.value))
const isNew = computed(() => !props.st.list.value.some(x => x.id === s.value.id))
const dirty = computed(() => isNew.value || JSON.stringify(s.value) !== saved.value)
const show = ref(true)
async function close() {
  if (dirty.value) await showConfirmDialog({ title: '还没保存，确定离开？', message: '这次的修改会丢掉。', confirmButtonText: '不保存，离开' })
  show.value = false; emit('close')
}
const showPrev = ref(false)
/** 存的是 UTC 时间，显示成本机时间 */
const localTime = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}` }
const LEVELS = [{ v: undefined, n: '不标' }, { v: 1, n: '基础' }, { v: 2, n: '提高' }, { v: 3, n: '拔高' }] as const

// ---------- 保存 / 上线 ----------
const issues = computed(() => checkSyllabus(s.value))
const errors = computed(() => issues.value.filter(i => i.level === 'error'))
const saving = ref(false)
async function save(status?: Syllabus['status']) {
  const next = { ...s.value, status: status ?? s.value.status }
  if (next.status === 'live' && errors.value.length) return showToast('还有红色问题，不能上线：' + errors.value[0].msg)
  saving.value = true
  try {
    await props.st.save(next)
    s.value = clone(next); saved.value = JSON.stringify(s.value)
    showSuccessToast(next.status === 'live' ? '已上线，老师端马上能发' : '已保存为草稿')
    show.value = false; emit('close')   // 保存完回到大纲列表
  } catch (e) { showToast('保存失败：' + errMsg(e)) } finally { saving.value = false }
}

// ---------- 用于哪些课程（同学科的课，本年级在前） ----------
// 默认只列本年级（含对本年级开放的合班课）和已选的；点“显示其他年级”再列同学科其他年级
const showAllGrades = ref(false)
const sameGrade = (c: { grade: string; alsoFor?: string[] }) => !s.value.grade || c.grade === s.value.grade || !!c.alsoFor?.includes(s.value.grade)
const sameSubject = computed(() => props.st.courses()
  .filter(c => c.subject === s.value.subject || s.value.courseIds.includes(c.id))
  .sort((a, b) => Number(sameGrade(b)) - Number(sameGrade(a))))
const candidates = computed(() => showAllGrades.value ? sameSubject.value : sameSubject.value.filter(c => sameGrade(c) || s.value.courseIds.includes(c.id)))
const hiddenCount = computed(() => sameSubject.value.length - candidates.value.length)
function toggleCourse(id: string) {
  const xs = s.value.courseIds
  s.value.courseIds = xs.includes(id) ? xs.filter(x => x !== id) : [...xs, id]
}
/** 这门课还挂着哪些别的上线大纲（一门课可以有多份，老师发送时可以挑） */
const others = (id: string) => props.st.list.value.filter(x => x.id !== s.value.id && x.status === 'live' && x.courseIds.includes(id)).map(x => x.name).join('、')
const subjects = computed(() => [...new Set(props.st.courses().map(c => c.subject))])

// ---------- 模板内容的列表编辑 ----------
const move = <T,>(arr: T[], i: number, k: number) => { const j = i + k; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]] }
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

// ---------- AI 起草 ----------
const aiBusy = ref(false)
const aiChars = ref(0)
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error('AI 三分钟没写完，请稍后再试')), ms))])
async function aiWrite() {
  const x = s.value
  if (!x.units?.length && !props.source && !pasteText.value.trim()) return showToast('先填课程安排，或在下面“粘贴拆分”里粘贴大纲原文，AI 才知道写什么')
  if (x.pains?.length || x.gains?.length || x.headline) await showConfirmDialog({ title: '用 AI 重写？', message: '会替换现在的“这期学什么、数字亮点、痛点、学完能做到”。课程安排不动。' })
  aiBusy.value = true; aiChars.value = 0
  try {
    const d = parseAiDraft(await withTimeout(store.aiText(buildAiMessages(x, props.st.gradeName(x.grade), props.source || pasteText.value), n => { aiChars.value = n }), 180_000))
    Object.assign(x, { headline: d.headline, stats: d.stats, whyTitle: d.whyTitle || x.whyTitle, pains: d.pains, gains: d.gains, unconfirmed: true })
    if (!x.units?.length && d.units) x.units = d.units
    showToast('AI 已起草，请逐条核对后再上线')
  } catch (e) { console.error('AI 调用出错', e); showDialog({ title: 'AI 没写成', message: errMsg(e) }) } finally { aiBusy.value = false }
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
  await showConfirmDialog({ title: `删除「${s.value.name}」？`, message: s.value.status === 'live' ? '它已经上线，删除后老师端就不再发它。' : '' })
  if (!isNew.value) await props.st.remove(s.value.id)
  show.value = false; emit('close')
}
</script>

<template>
  <van-popup :show="show" position="right" :style="{ width: '100%', height: '100%' }" teleport="body" @update:show="v => { if (!v) close() }" :close-on-popstate="false">
    <div class="adm syl-ed">
      <van-nav-bar :title="s.name" left-text="返回" left-arrow right-text="预览" @click-left="close" @click-right="showPrev = true" />
      <div class="syl-status">
        <span :class="['syl-st', s.status]">{{ s.status === 'live' ? '已上线' : '草稿' }}</span>
        <span class="muted">{{ s.status === 'live' ? '老师端能看到、能发' : '只有教务能看到' }}</span>
        <span v-if="dirty" class="syl-dirty">有修改未保存</span>
        <span v-else-if="s.updatedAt" class="muted">{{ localTime(s.updatedAt) }} 保存</span>
      </div>
      <div v-if="issues.length" class="syl-issues">
        <div v-for="(i, k) in issues" :key="k" :class="i.level === 'error' ? 'iss-err' : 'iss-warn'">
          <van-icon :name="i.level === 'error' ? 'close' : 'warning-o'" /> <span>{{ i.msg }}<template v-if="i.level === 'error'">（改好才能上线）</template></span>
        </div>
      </div>

      <div class="sec">基本信息</div>
      <div class="card">
        <van-field v-model="s.name" label="名称" placeholder="后台里看的，如“初三数学寒假”" />
        <van-field label="学科"><template #input><div>
          <span v-for="sj in subjects" :key="sj" class="chip sm" :class="{ on: s.subject === sj }" @click="s.subject = sj">{{ sj }}</span>
        </div></template></van-field>
        <van-field label="年级"><template #input><div>
          <span v-for="g in st.grades()" :key="g.id" class="chip sm" :class="{ on: s.grade === g.id }" @click="s.grade = g.id">{{ g.name }}</span>
        </div></template></van-field>
        <div class="pad-s muted">学科决定配色和图形，年级决定强调色。</div>
      </div>

      <div class="sec">用于哪些课程 · 点选</div>
      <div class="card chips">
        <span v-for="c in candidates" :key="c.id" class="chip sm" :class="{ on: s.courseIds.includes(c.id) }" @click="toggleCourse(c.id)">
          {{ c.name }}<template v-if="others(c.id)">（另有：{{ others(c.id) }}）</template>
        </span>
        <span v-if="hiddenCount" class="chip sm" @click="showAllGrades = true">显示其他年级（{{ hiddenCount }}）</span>
        <div v-if="!sameSubject.length" class="muted">价格里还没有“{{ s.subject }}”的课程。新开的班先在“修改价格或活动”里加课并发布，这里就会出现。</div>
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
        <div class="card pad-s ai-box">
          <van-button block type="primary" icon="bulb-o" :loading="aiBusy" :loading-text="aiChars ? `AI 正在写…已写 ${aiChars} 字` : 'AI 正在思考…'" @click="aiWrite">AI 帮我写（这期学什么、痛点、学完能做到）</van-button>
          <div class="muted">按课程安排和大纲原文起草，不编造分数和数字。写完会标“文案待确认”，一定要让任课老师核对。</div>
        </div>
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
        <van-button block plain @click="showPrev = true">预览</van-button>
        <van-button block plain type="danger" class="mt" @click="remove">删除这份大纲</van-button>
      </div>
      <div class="syl-bar">
        <template v-if="s.status === 'live'">
          <van-button plain :loading="saving" @click="save('draft')">下线</van-button>
          <van-button type="primary" :loading="saving" :disabled="!dirty" @click="save('live')">保存（立即生效）</van-button>
        </template>
        <template v-else>
          <van-button plain :loading="saving" :disabled="!dirty" @click="save('draft')">存草稿</van-button>
          <van-button type="primary" :loading="saving" @click="save('live')">保存并上线</van-button>
        </template>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="showPrev" position="bottom" round closeable teleport="body" :style="{ height: '92%' }">
    <div style="padding: 44px 12px 20px"><SyllabusPreview :s="s" school="青岛启维文化培训学校" /></div>
  </van-popup>
</template>
