<script setup lang="ts">
// 顶部：学校、价格版本、老师自己的信息（印在海报上）
import { ref } from 'vue'
import { useQuote, SCHOOL } from '../state'
const { me, cfgNote } = useQuote()
const show = ref(false)
</script>

<template>
  <header class="top">
    <div>
      <div class="top-school">{{ SCHOOL }}</div>
      <div class="top-title">报价助手</div>
      <div class="top-ver">{{ cfgNote }}</div>
    </div>
    <button class="me-btn" @click="show = true">
      <span class="avatar">{{ (me.teacher || '我').slice(0, 1) }}</span>
      <span>{{ me.teacher || '我的信息' }}</span>
    </button>
  </header>
  <van-dialog v-model:show="show" title="我的信息（印在海报上）">
    <van-field v-model="me.teacher" label="姓名" placeholder="如：王老师" />
    <van-field v-model="me.phone" label="电话/微信" />
  </van-dialog>
</template>
