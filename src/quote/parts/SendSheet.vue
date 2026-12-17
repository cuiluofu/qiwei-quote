<script setup lang="ts">
// 发给家长：学员称呼、寄语（可选）、计算明细（可选）、课程大纲（可选）→ 生成海报图片（+ 大纲图），或复制文字版
import { computed, nextTick, ref } from 'vue'
import { showToast, showImagePreview } from 'vant'
import { useQuote, SCHOOL } from '../state'
import { quoteText } from '../../lib/present'
import Poster from '../../components/Poster.vue'
import SyllabusCard from '../../components/SyllabusCard.vue'
import { resolveImages } from '../../lib/images'
import { renderPoster, copyText } from '../output'

/** 全屏看图：双指缩放、左右滑动切换 */
const preview = (i: number) => showImagePreview({ images: imgs.value, startPosition: i, closeable: true, showIndex: true })
const show = defineModel<boolean>('show', { required: true })
const { cfg, stu, me, plans, toSend, gradeName, today, withNote, withDetail, note, noteEdited, noteOptions, resetNote, addNote, sendNote, withSyllabus, sendSyllabi, sylSkip, pickedSyllabi } = useQuote()

// ---------- 文字版 ----------
const showText = ref(false)
const text = computed(() => toSend.value.length
  ? quoteText(cfg.value, toSend.value, gradeName.value, { student: stu.name.trim(), note: sendNote.value, today }) : '')

// ---------- 海报（+ 大纲） ----------
const posterEl = ref<HTMLElement>()
const sylEl = ref<HTMLElement>()
const imgs = ref<string[]>([])
const labels = ref<string[]>([])   // 每张图叫什么：报价 / 初三数学大纲 …
const busy = ref(false)
const busyText = ref('')
const rendering = ref(false) // 生成期间才把海报、大纲渲染出来
async function makePoster() {
  if (!toSend.value.length) return showToast('请先选课')
  show.value = false
  busy.value = true; rendering.value = true; imgs.value = []
  busyText.value = '正在生成海报…'
  await nextTick()
  try {
    const out = [await renderPoster(posterEl.value!.firstElementChild as HTMLElement)]
    const names = ['报价']
    if (pickedSyllabi.value.length) {
      const list = pickedSyllabi.value
      const cards = [...(sylEl.value?.querySelectorAll<HTMLElement>('.poster') ?? [])]
      let t = 0
      for (const s of list) {
        busyText.value = `正在生成大纲（${list.indexOf(s) + 1}/${list.length}）…`
        const name = sylLabel(s)
        if (s.kind === 'template') { out.push(await renderPoster(cards[t++])); names.push(name) }
        else {
          const urls = await resolveImages(s.images ?? [])
          out.push(...urls); names.push(...urls.map((_, k) => urls.length > 1 ? `${name} ${k + 1}/${urls.length}` : name))
        }
      }
    }
    imgs.value = out; labels.value = names
  } catch (e) { showToast('生成失败，请重试'); console.error(e) }
  finally { busy.value = false; rendering.value = false }
}
/** “初三英语寒假（一轮复习）” → “初三英语寒假（一轮复习）大纲”；去掉后台用的“（原图）”标注 */
const sylLabel = (s: { name: string }) => s.name.replace(/（原图）$/, '') + ' 大纲'
const templateSyllabi = computed(() => pickedSyllabi.value.filter(s => s.kind === 'template'))
</script>

<template>
  <van-popup v-model:show="show" position="bottom" round closeable>
    <div class="sheet">
      <h3>发给家长 <small>{{ plans.length ? `发送 ${plans.length} 个方案的对比` : '发送当前方案' }}</small></h3>
      <div class="two">
        <input v-model="stu.name" class="inp" placeholder="学生姓名（选填）" />
        <input v-model="stu.school" class="inp" placeholder="就读学校（选填）" />
      </div>
      <label class="switch-row"><span>附带寄语<small>海报底部一段老师的话，按方案自动生成，可改</small></span><van-switch v-model="withNote" size="20" /></label>
      <template v-if="withNote">
        <div class="note-h"><span>寄语<small>可直接改；清空则不印</small></span><a @click="resetNote">恢复推荐文案</a></div>
        <textarea v-model="note" class="inp note" rows="3" placeholder="寄语，会以引语形式印在海报上" @input="noteEdited = true"></textarea>
        <div class="presets"><button v-for="n in noteOptions" :key="n" class="preset" @click="addNote(n)">＋ {{ n }}</button></div>
      </template>
      <label class="switch-row"><span>附带计算明细<small>家长能看到每门课怎么算的</small></span><van-switch v-model="withDetail" size="20" /></label>
      <template v-if="sendSyllabi.items.length">
        <label class="switch-row"><span>附带课程大纲<small>报价海报后面，每份大纲一张图；点下面的课可以单独取消</small></span><van-switch v-model="withSyllabus" size="20" /></label>
        <div v-if="withSyllabus" class="syl-picks">
          <button v-for="x in sendSyllabi.items" :key="x.s.id" class="syl-pick" :class="{ on: !sylSkip[x.s.id] }" @click="sylSkip[x.s.id] = !sylSkip[x.s.id]">
            <span class="tick">✓</span>{{ x.label }}
          </button>
          <span v-for="m in sendSyllabi.missing" :key="m" class="syl-pick none">{{ m }} · 暂无大纲</span>
        </div>
      </template>
      <div v-else class="switch-row"><span>课程大纲<small>这几门课教务还没配大纲，这次只发报价</small></span></div>
      <button class="btn-primary block" @click="makePoster">生成海报图片</button>
      <button class="btn-ghost block" @click="showText = !showText">{{ showText ? '收起文字版' : '不发图？用文字版' }}</button>
      <div v-if="showText" class="txt-prev">
        <div class="muted">下面就是会复制的内容，可以直接粘贴到微信：</div>
        <pre>{{ text }}</pre>
        <button class="btn-ghost accent block" @click="copyText(text, '已复制，可直接粘贴发给家长')">复制这段文字</button>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="busy" :close-on-click-overlay="false" class="busy">{{ busyText }}</van-popup>
  <!-- 结果：缩略图一屏看全；点开全屏可双指缩放、左右滑动，长按保存或发送 -->
  <van-popup :show="!!imgs.length" closeable round class="res-pop" @update:show="v => { if (!v) imgs = [] }">
    <div class="res-body">
      <div class="res-tip">共 {{ imgs.length }} 张<template v-if="imgs.length > 1">：报价 + {{ imgs.length - 1 }} 张大纲</template>。点图片放大查看，长按保存或发给家长</div>
      <div :class="['res-grid', { one: imgs.length === 1 }]">
        <figure v-for="(u, i) in imgs" :key="i" class="res-item" @click="preview(i)">
          <div class="res-thumb"><img :src="u" /><span class="res-more">点开看全图</span></div>
          <figcaption>{{ labels[i] ?? (i === 0 ? '报价' : `大纲 ${i}`) }}</figcaption>
        </figure>
      </div>
    </div>
  </van-popup>
  <!-- 海报放到页面外面渲染，不受报价页样式影响 -->
  <Teleport to="body"><div ref="posterEl" style="position: fixed; left: -10000px; top: 0">
    <Poster v-if="rendering" :cfg="cfg" :plans="toSend" :school="SCHOOL" :grade-name="gradeName"
      :teacher="me.teacher" :phone="me.phone" :today="today" :valid-days="7" :detail="withDetail"
      :student="stu.name.trim()" :student-school="stu.school.trim()" :note="sendNote" />
  </div></Teleport>
  <Teleport to="body"><div ref="sylEl" style="position: fixed; left: -10000px; top: 0">
    <template v-if="rendering"><SyllabusCard v-for="x in templateSyllabi" :key="x.id" :s="x" :school="SCHOOL" /></template>
  </div></Teleport>
</template>
