<script setup lang="ts">
// 检查并发布：错误/提醒、算例核对、这次改了什么、发布说明
import { ref } from 'vue'
import { useAdmin } from './state'
const show = defineModel<boolean>('show', { required: true })
const { pub, issues, errors, caseResults, acceptCase, changes, publishing, publish } = useAdmin()
const note = ref('')
async function doPublish() { if (await publish(note.value)) { note.value = ''; show.value = false } }
</script>

<template>
  <van-popup v-model:show="show" position="bottom" round closeable style="height: 85%">
    <div class="adm"><div class="pad">
      <h3>{{ errors.length ? `有 ${errors.length} 个问题需要先解决` : '检查通过' }}</h3>
      <div v-for="(i, k) in issues" :key="k" :class="i.level === 'error' ? 'err' : 'warn'">{{ i.level === 'error' ? '✗' : '!' }} {{ i.where }}：{{ i.msg }}</div>
      <h4>算例核对</h4>
      <div v-for="r in caseResults" :key="r.c.id" class="case">
        <span :class="r.got === r.c.expected ? 'ok' : 'err'">{{ r.got === r.c.expected ? '✓' : '✗' }}</span>
        {{ r.c.desc }}：应收 {{ r.c.expected }}，算出 {{ r.got }}
        <van-button v-if="r.got !== r.c.expected" size="mini" @click="acceptCase(r.c.id, r.got)">改为新规则就是 {{ r.got }} 元</van-button>
      </div>
      <h4>这次改了什么（{{ changes.length }} 处）</h4>
      <div v-for="c in changes" :key="c" class="chg">· {{ c }}</div>
      <div v-if="!changes.length" class="muted">{{ pub?.id ? '和当前版本相比没有改动' : '第一次发布：把内置初始价格发布到数据库' }}</div>
      <van-field v-model="note" label="发布说明" placeholder="一句话，如：初二早报延到 1 月 5 日" class="mt" />
      <van-button type="primary" block class="mt" :disabled="!!errors.length || (!changes.length && !!pub?.id)" :loading="publishing" @click="doPublish">发布到老师端</van-button>
    </div></div>
  </van-popup>
</template>
