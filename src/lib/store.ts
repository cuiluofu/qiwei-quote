// 配置存储。两种实现：
// - CloudBase：全校共用，构建时设置 VITE_CLOUDBASE_ENV 即启用（部署说明见 DEPLOY.md）
// - 本机：没配 CloudBase 时使用，数据只在这台手机/电脑的浏览器里，适合演示和试用
import type { PricingConfig } from '../engine/types'
import bundled from '../config/2027-winter-spring.json'

export interface VersionMeta { id: string; note: string; publishedAt: string; publishedBy: string }
export interface Draft { config: PricingConfig; baseId: string | null; savedAt: string }

export interface Store {
  kind: 'cloudbase' | 'local'
  loadPublished(): Promise<{ id: string | null; config: PricingConfig; meta?: VersionMeta }>
  listPublished(): Promise<VersionMeta[]>
  getVersion(id: string): Promise<PricingConfig>
  loadDraft(): Promise<Draft | null>
  saveDraft(d: Draft): Promise<void>
  discardDraft(): Promise<void>
  publish(config: PricingConfig, note: string): Promise<string>
  login(username: string, password: string): Promise<void>
  isAdmin(): Promise<boolean>
  logout(): Promise<void>
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const now = () => new Date().toISOString()
export const bundledConfig = () => clone(bundled) as PricingConfig

// ---------------- 本机存储 ----------------
class LocalStore implements Store {
  kind = 'local' as const
  private get versions(): (VersionMeta & { config: PricingConfig })[] { return JSON.parse(localStorage.getItem('qw-versions') ?? '[]') }
  private set versions(v) { localStorage.setItem('qw-versions', JSON.stringify(v)) }
  async loadPublished() {
    const v = this.versions.at(-1)
    return v ? { id: v.id, config: clone(v.config), meta: v } : { id: null, config: bundledConfig() }
  }
  async listPublished() { return this.versions.map(({ config: _c, ...m }) => m).reverse() }
  async getVersion(id: string) { return clone(this.versions.find(v => v.id === id)!.config) }
  async loadDraft() { const d = localStorage.getItem('qw-draft'); return d ? JSON.parse(d) : null }
  async saveDraft(d: Draft) { localStorage.setItem('qw-draft', JSON.stringify(d)) }
  async discardDraft() { localStorage.removeItem('qw-draft') }
  async publish(config: PricingConfig, note: string) {
    const id = `v${Date.now()}`
    this.versions = [...this.versions, { id, note, publishedAt: now(), publishedBy: localStorage.getItem('qw-admin') ?? '', config: clone(config) }]
    await this.discardDraft()
    return id
  }
  async login(username: string, password: string) {
    const pwd = (import.meta.env.VITE_LOCAL_ADMIN_PASSWORD as string | undefined) ?? 'qiwei'
    if (password !== pwd) throw new Error('密码不对')
    localStorage.setItem('qw-admin', username || '教务')
  }
  async isAdmin() { return !!localStorage.getItem('qw-admin') }
  async logout() { localStorage.removeItem('qw-admin') }
}

// ---------------- CloudBase ----------------
// 集合 pricing_versions：每条 = 一个已发布版本 {note, publishedAt, publishedBy, config}
// 集合 pricing_drafts：只有一条，_id = 'current'
class CloudBaseStore implements Store {
  kind = 'cloudbase' as const
  private appP: Promise<any>
  constructor(env: string, region?: string) {
    this.appP = import('@cloudbase/js-sdk').then(m => {
      const app = m.default.init({ env, region: region || 'ap-shanghai' })
      return app
    })
  }
  private async db() {
    const app = await this.appP
    const auth = app.auth()
    if (!(await auth.getLoginState())) await auth.signInAnonymously() // 老师端匿名只读
    return app.database()
  }
  async loadPublished() {
    const db = await this.db()
    const r = await db.collection('pricing_versions').orderBy('publishedAt', 'desc').limit(1).get()
    const d = r.data?.[0]
    return d ? { id: d._id, config: d.config, meta: { id: d._id, note: d.note, publishedAt: d.publishedAt, publishedBy: d.publishedBy } }
      : { id: null, config: bundledConfig() }
  }
  async listPublished() {
    const db = await this.db()
    const r = await db.collection('pricing_versions').orderBy('publishedAt', 'desc').limit(50)
      .field({ note: true, publishedAt: true, publishedBy: true }).get()
    return (r.data ?? []).map((d: any) => ({ id: d._id, note: d.note, publishedAt: d.publishedAt, publishedBy: d.publishedBy }))
  }
  async getVersion(id: string) {
    const db = await this.db()
    const r = await db.collection('pricing_versions').doc(id).get()
    return r.data?.[0]?.config
  }
  async loadDraft() {
    const db = await this.db()
    const r = await db.collection('pricing_drafts').doc('current').get()
    const d = r.data?.[0]
    return d ? { config: d.config, baseId: d.baseId ?? null, savedAt: d.savedAt } : null
  }
  async saveDraft(d: Draft) {
    const db = await this.db()
    await db.collection('pricing_drafts').doc('current').set({ config: d.config, baseId: d.baseId, savedAt: d.savedAt })
  }
  async discardDraft() {
    const db = await this.db()
    await db.collection('pricing_drafts').doc('current').remove()
  }
  async publish(config: PricingConfig, note: string) {
    const db = await this.db()
    const user = localStorage.getItem('qw-admin') ?? ''
    const r = await db.collection('pricing_versions').add({ note, publishedAt: now(), publishedBy: user, config })
    await this.discardDraft().catch(() => {})
    return r.id
  }
  async login(username: string, password: string) {
    const auth = (await this.appP).auth()
    const { error } = await auth.signInWithPassword({ username, password })
    if (error) throw new Error(error.message || '登录失败')
    localStorage.setItem('qw-admin', username)
  }
  async isAdmin() {
    const auth = (await this.appP).auth()
    const s = await auth.getLoginState()
    return !!s && !!localStorage.getItem('qw-admin') && !(s.user?.is_anonymous ?? s.isAnonymousAuth)
  }
  async logout() {
    localStorage.removeItem('qw-admin')
    await (await this.appP).auth().signOut()
  }
}

const ENV = import.meta.env.VITE_CLOUDBASE_ENV as string | undefined
export const store: Store = ENV ? new CloudBaseStore(ENV, import.meta.env.VITE_CLOUDBASE_REGION as string | undefined) : new LocalStore()
