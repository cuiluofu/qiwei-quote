<script setup lang="ts">
// 教务后台：登录 → 修改草稿（各标签页）→ 检查 → 发布 → 可回退。全部在手机上完成。
// 状态和操作在 state.ts，各标签页在 tabs/。
import { onMounted, ref } from 'vue'
import { store } from '../lib/store'
import { provideAdmin } from './state'
import CoursesTab from './tabs/CoursesTab.vue'
import MultiSubjectTab from './tabs/MultiSubjectTab.vue'
import EarlyBirdTab from './tabs/EarlyBirdTab.vue'
import CrossTermTab from './tabs/CrossTermTab.vue'
import SpecialTab from './tabs/SpecialTab.vue'
import PersonalTab from './tabs/PersonalTab.vue'
import GeneralTab from './tabs/GeneralTab.vue'
import SyllabusPage from './syllabus/SyllabusPage.vue'
import { createSyllabusState } from './syllabus/state'
import CheckSheet from './CheckSheet.vue'
import HistorySheet from './HistorySheet.vue'
import './admin.css'

const s = provideAdmin()
const { loggedIn, loading, loginErr, pub, draft, saveState } = s
onMounted(s.init)

const form = ref({ username: '', password: '' })
const tab = ref(0)
const showCheck = ref(false)
const showHistory = ref(false)
const showSyllabi = ref(false)
// 课程大纲和价格版本分开：课程、年级取当前老师端在用的版本
const syl = createSyllabusState(() => (pub.value?.config.courses ?? []), () => (pub.value?.config.grades ?? []))
const TABS = [
  { title: '课程原价', comp: CoursesTab }, { title: '多科价', comp: MultiSubjectTab }, { title: '早报', comp: EarlyBirdTab },
  { title: '同科连报', comp: CrossTermTab }, { title: '特价打包', comp: SpecialTab }, { title: '一对一', comp: PersonalTab },
  { title: '通用和算例', comp: GeneralTab },
]
const themeVars = { primaryColor: '#151826', switchOnBackground: '#151826', tabsBottomBarColor: '#c9993f', tabActiveTextColor: '#151826', buttonPrimaryBackground: '#151826', buttonPrimaryBorderColor: '#151826', cellGroupInsetRadius: '16px' }
</script>

<template>
  <van-config-provider :theme-vars="themeVars" theme-vars-scope="global">
  <div class="adm">
    <header class="adm-top">
      <div><div class="adm-school">青岛启维文化培训学校</div><div class="adm-title">教务后台</div><div class="adm-sub">价格与活动管理</div></div>
      <button v-if="loggedIn" class="adm-out" @click="s.logout">退出</button>
    </header>
    <div v-if="loading" class="pad">加载中…</div>

    <div v-else-if="!loggedIn" class="pad">
      <p class="muted">只有负责改价的老师需要登录。{{ store.kind === 'local' ? '（当前是本机演示模式，数据只保存在这台设备上）' : '' }}</p>
      <van-field v-model="form.username" label="账号" />
      <van-field v-model="form.password" type="password" label="密码" />
      <van-button type="primary" block class="mt" @click="s.login(form.username, form.password)">登录</van-button>
      <p v-if="loginErr" class="login-err">{{ loginErr }}</p>
    </div>

    <template v-else>
      <van-notice-bar v-if="store.kind === 'local'" wrapable text="本机演示模式：改动只保存在这台设备上，别的老师看不到。正式使用请按部署说明连接云开发。" />
      <van-cell-group inset title="当前老师端使用的版本">
        <van-cell :title="pub?.meta ? pub.meta.note : '内置初始价格（还没有发布过）'" :label="pub?.meta ? `${pub.meta.publishedAt.slice(0, 16).replace('T', ' ')} 由 ${pub.meta.publishedBy} 发布` : ''" />
        <van-cell title="历史版本 / 回退" is-link @click="showHistory = true" />
      </van-cell-group>

      <div v-if="!draft" class="pad">
        <van-button type="primary" block @click="s.startDraft">修改价格或活动</van-button>
        <p class="muted">会复制一份当前版本作为草稿。草稿改好、检查通过、点了发布，老师端才会变。</p>
      </div>
      <template v-else>
        <div class="bar-top">
          <span class="muted">{{ saveState }}</span>
          <span>
            <van-button size="small" plain @click="s.discard">放弃草稿</van-button>
            <van-button size="small" type="primary" @click="showCheck = true">检查并发布</van-button>
          </span>
        </div>
        <van-tabs v-model:active="tab" swipeable sticky>
          <van-tab v-for="t in TABS" :key="t.title" :title="t.title"><component :is="t.comp" /></van-tab>
        </van-tabs>
      </template>
      <van-cell-group inset title="课程大纲（和价格分开，随时可以加）">
        <van-cell title="课程大纲" label="上传、编辑、上线每门课的大纲" is-link @click="showSyllabi = true" />
      </van-cell-group>
    </template>

    <CheckSheet v-if="draft" v-model:show="showCheck" />
    <HistorySheet v-model:show="showHistory" />
    <SyllabusPage v-if="showSyllabi" v-model:show="showSyllabi" :st="syl" />
  </div>
  </van-config-provider>
</template>
