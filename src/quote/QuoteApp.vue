<script setup lang="ts">
// 老师报价页：只负责把各块拼起来。状态和操作在 state.ts，各块在 parts/。
import { onMounted, ref } from 'vue'
import { provideQuote } from './state'
import AccessGate from './parts/AccessGate.vue'
import TopBar from './parts/TopBar.vue'
import StudentPanel from './parts/StudentPanel.vue'
import GradeDatePanel from './parts/GradeDatePanel.vue'
import CoursePanel from './parts/CoursePanel.vue'
import QuoteCard from './parts/QuoteCard.vue'
import SuggestPanel from './parts/SuggestPanel.vue'
import Dock from './parts/Dock.vue'
import PlansSheet from './parts/PlansSheet.vue'
import SendSheet from './parts/SendSheet.vue'
import CopyFallback from './parts/CopyFallback.vue'
import './quote.css'

const s = provideQuote()
onMounted(s.loadConfig)

const CODE = (import.meta.env.VITE_ACCESS_CODE as string | undefined) ?? ''
const unlocked = ref(!CODE || localStorage.getItem('qw-code') === CODE)

const showPlans = ref(false)
const showSend = ref(false)
function openSend() { showPlans.value = false; s.refreshNote(); showSend.value = true }
const themeVars = { primaryColor: '#151826', switchOnBackground: '#151826', dialogRadius: '18px' }
</script>

<template>
  <van-config-provider :theme-vars="themeVars">
    <div class="qa">
      <AccessGate v-if="!unlocked" :code="CODE" @unlock="unlocked = true" />
      <div v-else class="app">
        <TopBar />
        <StudentPanel />
        <GradeDatePanel />
        <CoursePanel />
        <QuoteCard v-if="!s.empty.value" />
        <SuggestPanel />
        <Dock @plans="showPlans = true" @send="openSend" />
        <PlansSheet v-model:show="showPlans" @send="openSend" />
        <SendSheet v-model:show="showSend" />
        <CopyFallback />
      </div>
    </div>
  </van-config-provider>
</template>
