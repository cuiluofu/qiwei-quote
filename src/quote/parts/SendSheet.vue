<script setup lang="ts">
// 发给家长：学员称呼、寄语（可选）、计算明细（可选）→ 生成海报图片，或复制文字版
import { computed, nextTick, ref } from 'vue'
import { showToast } from 'vant'
import { useQuote, SCHOOL } from '../state'
import { quoteText } from '../../lib/present'
import Poster from '../../components/Poster.vue'
import { renderPoster, copyText } from '../output'
const show = defineModel<boolean>('show', { required: true })
const { cfg, stu, me, plans, toSend, gradeName, today, withNote, withDetail, note, noteEdited, noteOptions, resetNote, addNote, sendNote } = useQuote()

// ---------- 文字版 ----------
const showText = ref(false)
const text = computed(() => toSend.value.length
  ? quoteText(cfg.value, toSend.value, gradeName.value, { student: stu.name.trim(), note: sendNote.value, today }) : '')

// ---------- 海报 ----------
const posterEl = ref<HTMLElement>()
const img = ref('')
const busy = ref(false)
async function makePoster() {
  if (!toSend.value.length) return showToast('请先选课')
  show.value = false
  busy.value = true; img.value = ''
  await nextTick()
  try { img.value = await renderPoster(posterEl.value!.firstElementChild as HTMLElement) }
  catch (e) { showToast('生成失败，请重试'); console.error(e) }
  finally { busy.value = false }
}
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
      <button class="btn-primary block" @click="makePoster">生成海报图片</button>
      <button class="btn-ghost block" @click="showText = !showText">{{ showText ? '收起文字版' : '不发图？用文字版' }}</button>
      <div v-if="showText" class="txt-prev">
        <div class="muted">下面就是会复制的内容，可以直接粘贴到微信：</div>
        <pre>{{ text }}</pre>
        <button class="btn-ghost accent block" @click="copyText(text, '已复制，可直接粘贴发给家长')">复制这段文字</button>
      </div>
    </div>
  </van-popup>

  <van-popup v-model:show="busy" :close-on-click-overlay="false" class="busy">正在生成海报…</van-popup>
  <van-popup :show="!!img" closeable round style="width: 92%; max-height: 92%" @update:show="v => { if (!v) img = '' }">
    <div style="padding: 40px 12px 14px; text-align: center">
      <img :src="img" style="width: 100%; border-radius: 8px" />
      <div class="muted">长按图片保存，或直接发给家长</div>
    </div>
  </van-popup>
  <!-- 海报放到页面外面渲染，不受报价页样式影响 -->
  <Teleport to="body"><div ref="posterEl" style="position: fixed; left: -10000px; top: 0">
    <Poster v-if="busy || img" :cfg="cfg" :plans="toSend" :school="SCHOOL" :grade-name="gradeName"
      :teacher="me.teacher" :phone="me.phone" :today="today" :valid-days="7" :detail="withDetail"
      :student="stu.name.trim()" :student-school="stu.school.trim()" :note="sendNote" />
  </div></Teleport>
</template>
