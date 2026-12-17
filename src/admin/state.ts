// 教务后台的全部状态和操作：登录、草稿（自动保存）、检查、发布、回退，以及各标签页共用的小工具。
// 各标签页组件通过 useAdmin() / useDraft() 取用。
import { computed, inject, provide, ref, watch, type InjectionKey } from 'vue'
import { showToast, showSuccessToast, showConfirmDialog, showDialog } from 'vant'
import type { PricingConfig, Rule } from '../engine/types'
import { validate, runCase, ruleTitle } from '../engine/validate'
import { diffConfig } from '../engine/diff'
import { store, type VersionMeta } from '../lib/store'
import { newRule } from './rules'

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
export const errMsg = (e: unknown): string => {
  if (e instanceof Error) return e.message
  if (e && typeof e === 'object') {
    const o = e as Record<string, unknown>
    const m = [o.code, o.message ?? o.msg ?? o.errMsg].filter(Boolean).join('：')
    if (m) return String(m)
    try { return JSON.stringify(e).slice(0, 300) } catch { /* 循环引用等 */ }
  }
  return String(e)
}
/** 0.92 → “92 折” */
export const pct = (r?: number) => r ? `${+(r * 100).toFixed(1)}`.replace(/(\d)0$/, '$1') + ' 折' : ''
export const toggleIn = <T,>(arr: T[], v: T) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v) }

export function createAdminState() {
  // ---------- 登录 ----------
  const loggedIn = ref(false)
  const loading = ref(true)
  const loginErr = ref('')
  async function init() {
    loggedIn.value = await store.isAdmin().catch(() => false)
    if (loggedIn.value) await refresh(); else loading.value = false
  }
  async function login(username: string, password: string) {
    loginErr.value = ''
    try { await store.login(username.trim(), password); loggedIn.value = true; await refresh() }
    catch (e) { loginErr.value = errMsg(e) }
  }
  async function logout() { await store.logout(); loggedIn.value = false }

  // ---------- 当前版本与草稿 ----------
  const pub = ref<{ id: string | null; config: PricingConfig; meta?: VersionMeta }>()
  const draft = ref<PricingConfig | null>(null)
  const baseId = ref<string | null>(null)
  const saveState = ref('')
  async function refresh() {
    loading.value = true
    try {
      pub.value = await store.loadPublished()
      const d = await store.loadDraft()
      draft.value = d?.config ?? null
      baseId.value = d?.baseId ?? null
    } catch (e) { showToast('读取失败：' + errMsg(e)) }
    loading.value = false
  }
  function startDraft() { draft.value = clone(pub.value!.config); baseId.value = pub.value!.id; save() }
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(draft, () => {
    if (!draft.value) return
    saveState.value = '未保存'; clearTimeout(timer); timer = setTimeout(save, 1200)
  }, { deep: true })
  async function save() {
    if (!draft.value) return
    try { await store.saveDraft({ config: draft.value, baseId: baseId.value, savedAt: new Date().toISOString() }); saveState.value = '草稿已自动保存' }
    catch (e) { saveState.value = '保存失败：' + errMsg(e) }
  }
  async function discard() {
    await showConfirmDialog({ title: '放弃草稿？', message: '草稿里的修改都会丢掉，老师端不受影响。' })
    await store.discardDraft(); draft.value = null
  }

  // ---------- 检查与发布 ----------
  const issues = computed(() => draft.value ? validate(draft.value) : [])
  const errors = computed(() => issues.value.filter(i => i.level === 'error'))
  const changes = computed(() => draft.value && pub.value ? diffConfig(pub.value.config, draft.value) : [])
  const caseResults = computed(() => (draft.value?.cases ?? []).map(c => ({ c, got: runCase(draft.value!, c).total })))
  function acceptCase(id: string, amount: number) {
    const c = draft.value!.cases!.find(x => x.id === id)!
    c.expected = amount; c.source = `教务 ${new Date().toLocaleDateString('zh-CN')} 改为按新规则`
  }
  const publishing = ref(false)
  /** 发布成功返回 true */
  async function publish(note: string): Promise<boolean> {
    if (errors.value.length) { showToast('还有红色问题没解决，不能发布'); return false }
    if (!changes.value.length && pub.value?.id) { showToast('和当前版本相比没有改动'); return false }
    if (!note.trim()) { showToast('请先写一句发布说明'); return false }
    const cfg = clone(draft.value!); cfg.version = new Date().toISOString().slice(0, 16)
    publishing.value = true
    try {
      await store.publish(cfg, note.trim())
      showSuccessToast('已发布，老师重新打开报价页即生效')
      await refresh(); return true
    } catch (e) {
      showDialog({ title: '发布失败', message: errMsg(e) }); return false
    } finally { publishing.value = false }
  }

  // ---------- 历史与回退 ----------
  const listHistory = () => store.listPublished()
  async function rollback(v: VersionMeta) {
    await showConfirmDialog({ title: '回退到这个版本？', message: `${v.publishedAt.slice(0, 16).replace('T', ' ')}「${v.note}」\n会作为一个新版本发布，之后还能再改回来。` })
    const cfg = await store.getVersion(v.id)
    await store.publish(cfg, `回退到 ${v.publishedAt.slice(0, 10)}「${v.note}」`)
    showSuccessToast('已回退'); await refresh()
  }

  // ---------- 各标签页共用 ----------
  const courseGrade = ref('g8') // 课程、一对一标签页当前看的年级；新建规则也默认用它
  const gradeName = (id: string) => draft.value?.grades.find(g => g.id === id)?.name ?? id
  const rulesOf = <T extends Rule['type']>(t: T) => (draft.value?.rules.filter(r => r.type === t) ?? []) as Extract<Rule, { type: T }>[]
  function addRule(type: Rule['type']) { draft.value!.rules.push(newRule(type, draft.value!, courseGrade.value)) }
  async function removeRule(r: Rule) {
    await showConfirmDialog({ title: `删除${ruleTitle(draft.value!, r)}？` })
    draft.value!.rules = draft.value!.rules.filter(x => x !== r)
  }

  return {
    loggedIn, loading, loginErr, init, login, logout,
    pub, draft, saveState, startDraft, discard,
    issues, errors, changes, caseResults, acceptCase, publishing, publish,
    listHistory, rollback,
    courseGrade, gradeName, rulesOf, addRule, removeRule,
  }
}

export type AdminState = ReturnType<typeof createAdminState>
const KEY: InjectionKey<AdminState> = Symbol('admin')
export function provideAdmin() { const s = createAdminState(); provide(KEY, s); return s }
export function useAdmin() {
  const s = inject(KEY)
  if (!s) throw new Error('useAdmin() 只能在教务后台里用')
  return s
}
/** 标签页里用：草稿一定存在（标签页只在有草稿时显示） */
export function useDraft() {
  const s = useAdmin()
  return computed(() => s.draft.value!)
}
