<script setup lang="ts">
// 黑色报价卡：应付、原价、立省、各项优惠、计算明细；手动改价和“价格不对”
import { reactive, ref } from 'vue'
import { showToast } from 'vant'
import { useQuote } from '../state'
import { yuan, savingsBreakdown, foldLabel } from '../../lib/present'
import { encodeCase } from '../../lib/caseCode'
import { copyText } from '../output'
const { cfg, q, stu, manual, input, gradeName, payDate } = useQuote()
const showDetail = ref(false)

const manualDlg = reactive({ show: false, amount: '', reason: '' })
function saveManual() {
  const a = Number(manualDlg.amount)
  if (!a || !manualDlg.reason.trim()) return showToast('请填写金额和原因')
  manual.value = { amount: a, reason: manualDlg.reason.trim() }; manualDlg.show = false
}

const wrongDlg = reactive({ show: false, amount: '' })
function reportWrong() {
  const c = cfg.value
  const lines = [`【报价核对】${gradeName.value}，缴费日 ${payDate.value}`,
    ...c.courses.filter(x => input.value.courseIds.includes(x.id)).map(x => `- ${x.name} ${x.lessons} 节`),
    ...(input.value.personal ?? []).map(p => `- ${c.personalModes.find(m => m.id === p.mode)?.name} ${p.hours} 小时`),
    `系统算的：${q.value.total} 元；应该是：${wrongDlg.amount} 元`,
    `算例码：${encodeCase({ ...input.value, manualTotal: undefined })}`]
  copyText(lines.join('\n'), '已复制，请发给教务负责人')
  wrongDlg.show = false
}
</script>

<template>
  <section class="quote">
    <div class="q-label">{{ stu.name ? `${stu.name}的应付金额` : '应付金额' }}</div>
    <div class="q-pay"><span class="cur">¥</span>{{ yuan(q.total) }}</div>
    <div class="q-anchor">
      <span>原价 <s>¥{{ yuan(q.listTotal) }}</s></span>
      <span v-if="q.savings > 0" class="q-save">立省 ¥{{ yuan(q.savings) }}</span>
      <span v-if="foldLabel(q.total, q.listTotal)" class="q-fold">{{ foldLabel(q.total, q.listTotal) }}</span>
    </div>
    <div v-if="q.perLesson && q.totalLessons" class="q-per">班课共 {{ q.totalLessons }} 节 · 平均每节 ¥{{ yuan(q.perLesson) }}</div>
    <div v-if="q.manual" class="q-manual">已手动改价：系统价 ¥{{ yuan(q.manual.computed) }}（{{ q.manual.reason }}） <a @click="manual = undefined">撤销</a></div>
    <div class="q-rows">
      <div v-for="b in savingsBreakdown(q)" :key="b.label" class="q-row"><span>{{ b.label }}</span><span>−¥{{ yuan(b.amount) }}</span></div>
    </div>
    <button class="q-toggle" @click="showDetail = !showDetail">{{ showDetail ? '收起计算明细' : '查看计算明细' }}</button>
    <div v-if="showDetail" class="q-detail">
      <div v-for="l in q.lines" :key="l.key" class="dline">
        <div class="dname">{{ l.name }}<small>{{ l.qty }}</small></div>
        <div v-for="(s, i) in l.steps" :key="i" class="dstep"><span>{{ i ? '→ ' : '' }}{{ s.label }}</span><span>{{ yuan(s.after) }}</span></div>
      </div>
      <div v-for="a in q.adjustments" :key="a.label" class="dstep"><span>{{ a.label }}</span><span>{{ yuan(a.amount) }}</span></div>
      <div class="dstep total"><span>合计 {{ yuan(q.beforeRounding) }}，{{ cfg.rounding.mode === 'floor' ? '抹零' : '取整' }}后</span><b>{{ yuan(q.manual ? q.manual.computed : q.total) }}</b></div>
    </div>
    <div v-for="w in q.warnings" :key="w" class="q-warn">{{ w }}</div>
    <div class="q-links"><a @click="manualDlg.show = true">手动改价</a><i>·</i><a @click="wrongDlg.show = true">价格不对？</a></div>
  </section>

  <van-dialog v-model:show="manualDlg.show" title="手动改价" show-cancel-button @confirm="saveManual">
    <van-field v-model="manualDlg.amount" type="number" label="应收金额" placeholder="元" />
    <van-field v-model="manualDlg.reason" label="原因" placeholder="如：主管特批、老生优惠" />
  </van-dialog>
  <van-dialog v-model:show="wrongDlg.show" title="这个价格不对" show-cancel-button confirm-button-text="复制给教务" @confirm="reportWrong">
    <div class="muted" style="padding: 0 20px">填上您认为正确的金额，会复制一段核对信息，发给教务负责人即可。</div>
    <van-field v-model="wrongDlg.amount" type="number" label="应该是" placeholder="元" />
  </van-dialog>
</template>
