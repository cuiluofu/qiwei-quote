<script setup lang="ts">
// 历史版本与回退
import { ref, watch } from 'vue'
import type { VersionMeta } from '../lib/store'
import { useAdmin } from './state'
const show = defineModel<boolean>('show', { required: true })
const { listHistory, rollback } = useAdmin()
const list = ref<VersionMeta[]>([])
watch(show, async v => { if (v) list.value = await listHistory() })
async function back(v: VersionMeta) { await rollback(v); show.value = false }
</script>

<template>
  <van-popup v-model:show="show" position="bottom" round closeable style="max-height: 80%">
    <div class="adm"><div class="pad">
      <h3>历史版本</h3>
      <div v-if="!list.length" class="muted">还没有发布过。老师端现在用的是内置初始价格。</div>
      <div v-for="(v, i) in list" :key="v.id" class="case">
        <div>{{ v.publishedAt.slice(0, 16).replace('T', ' ') }} · {{ v.publishedBy }}{{ i === 0 ? '（当前）' : '' }}</div>
        <div class="muted">{{ v.note }}</div>
        <van-button v-if="i > 0" size="mini" @click="back(v)">回退到这一版</van-button>
      </div>
    </div></div>
  </van-popup>
</template>
