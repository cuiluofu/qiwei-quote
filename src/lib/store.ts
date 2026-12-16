// 配置存储。两种实现：
// - CloudBase：全校共用，构建时设置 VITE_CLOUDBASE_ENV 即启用（部署说明见 DEPLOY.md）
// - 本机：没配 CloudBase 时使用，数据只在这台手机/电脑的浏览器里，适合演示和试用
import type { PricingConfig } from '../engine/types'
import bundled from '../config/2027-winter-spring.json'
import { normalizeConfig } from '../engine/normalize'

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
  /** 上传大纲图片，返回以后可以存进配置的引用（云存储 fileID，或本机模式下的 data URL） */
  uploadImage(blob: Blob, name: string): Promise<string>
  /** 把图片引用换成能直接显示的地址 */
  imageUrls(refs: string[]): Promise<string[]>
}

/** 内置图片（public/ 下，如 syllabi/g7-chinese-winter.jpg）和 data URL 直接用；云存储的交给各自实现 */
const staticUrl = (ref: string) => /^(data:|https?:|blob:)/.test(ref) ? ref : import.meta.env.BASE_URL + ref.replace(/^\//, '')
const blobToDataUrl = (b: Blob) => new Promise<string>((ok, bad) => {
  const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(b)
})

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
  // 本机模式没有服务器：图片直接以 data URL 存进配置（只适合演示，图多了浏览器存不下）
  async uploadImage(blob: Blob) { return blobToDataUrl(blob) }
  async imageUrls(refs: string[]) { return refs.map(staticUrl) }
}

// ---------------- CloudBase ----------------
// 集合 pricing_versions：每条 = 一个已发布版本 {note, publishedAt, publishedBy, config}
// 集合 pricing_drafts：只有一条，_id = 'current'
// 网页端只读 pricing_versions；草稿和发布都经云函数 cloudfunctions/qiwei-admin
/** 数据库里一条已发布版本的样子 */
interface VersionDoc { _id: string; note: string; publishedAt: string; publishedBy: string; config: PricingConfig }
/** 云函数 qiwei-admin 的返回 */
interface FnResult { ok: boolean; msg?: string; draft?: Draft | null; uid?: string; admin?: boolean; id?: string }
type CloudApp = ReturnType<typeof import('@cloudbase/js-sdk')['init']>

class CloudBaseStore implements Store {
  kind = 'cloudbase' as const
  private appP: Promise<CloudApp>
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
    const d = (r.data as VersionDoc[] | undefined)?.[0]
    return d ? { id: d._id, config: d.config, meta: { id: d._id, note: d.note, publishedAt: d.publishedAt, publishedBy: d.publishedBy } }
      : { id: null, config: bundledConfig() }
  }
  async listPublished() {
    const db = await this.db()
    const r = await db.collection('pricing_versions').orderBy('publishedAt', 'desc').limit(50)
      .field({ note: true, publishedAt: true, publishedBy: true }).get()
    return ((r.data ?? []) as VersionDoc[]).map(d => ({ id: d._id, note: d.note, publishedAt: d.publishedAt, publishedBy: d.publishedBy }))
  }
  async getVersion(id: string) {
    const db = await this.db()
    const r = await db.collection('pricing_versions').doc(id).get()
    return (r.data as VersionDoc[] | undefined)?.[0]?.config as PricingConfig
  }
  // 写操作和草稿都走云函数 qiwei-admin（它检查是否教务账号），网页端对两个集合都不可写
  private async fn(action: string, data: Record<string, unknown> = {}): Promise<FnResult> {
    const app = await this.appP
    let r: { result?: FnResult }
    try { r = await app.callFunction({ name: 'qiwei-admin', data: { action, ...data } }) as { result?: FnResult } }
    catch (e) {
      const err = e as { code?: string; message?: string }
      throw new Error(`调用云函数 qiwei-admin 失败：${err?.code ?? ''} ${err?.message ?? e}`)
    }
    const res = r?.result
    if (!res || (!res.ok && action !== 'whoami')) throw new Error(res?.msg || '保存失败，请检查网络或云函数 qiwei-admin')
    return res
  }
  async loadDraft() {
    return (await this.fn('loadDraft')).draft ?? null
  }
  async saveDraft(d: Draft) {
    await this.fn('saveDraft', { draft: { config: d.config, baseId: d.baseId, savedAt: d.savedAt } })
  }
  async discardDraft() {
    await this.fn('discardDraft')
  }
  async publish(config: PricingConfig, note: string) {
    const by = localStorage.getItem('qw-admin') ?? ''
    return (await this.fn('publish', { config, note, by })).id as string
  }
  async login(username: string, password: string) {
    const auth = (await this.appP).auth()
    const { error } = await auth.signInWithPassword({ username, password })
    if (error) throw new Error(error.message || '登录失败')
    const me = await this.fn('whoami')
    if (!me?.admin) {
      await auth.signOut().catch(() => {})
      throw new Error(`账号密码正确，但还没设为教务账号。请把这串 uid 加到云函数 qiwei-admin 的环境变量 ADMIN_UIDS：${me?.uid ?? ''}`)
    }
    localStorage.setItem('qw-admin', username)
  }
  async isAdmin() {
    const auth = (await this.appP).auth()
    const s = await auth.getLoginState()
    // SDK 类型里没写这两个字段，但运行时有（不同版本叫法不同）
    const anon = (s as unknown as { user?: { is_anonymous?: boolean }; isAnonymousAuth?: boolean } | null)
    return !!s && !!localStorage.getItem('qw-admin') && !(anon?.user?.is_anonymous ?? anon?.isAnonymousAuth)
  }
  async logout() {
    localStorage.removeItem('qw-admin')
    await (await this.appP).auth().signOut()
  }
  // 大纲图片放云存储的 syllabi/ 目录。控制台“云存储 → 权限设置”需设为“所有用户可读，仅创建者及管理员可写”
  async uploadImage(blob: Blob, name: string) {
    const app = await this.appP
    const safe = name.replace(/[^0-9A-Za-z._-]/g, '') || 'img.jpg'
    const r = await app.uploadFile({ cloudPath: `syllabi/${Date.now().toString(36)}-${safe}`, filePath: blob })
    const id = (r as { fileID?: string }).fileID
    if (!id) throw new Error('图片上传失败')
    return id
  }
  async imageUrls(refs: string[]) {
    const cloud = refs.filter(r => r.startsWith('cloud://'))
    const map = new Map<string, string>()
    if (cloud.length) {
      await this.db() // 确保已登录（老师端匿名）
      const app = await this.appP
      const r = await app.getTempFileURL({ fileList: cloud.map(fileID => ({ fileID, maxAge: 3600 })) })
      for (const f of (r as { fileList?: { fileID: string; tempFileURL: string }[] }).fileList ?? []) map.set(f.fileID, f.tempFileURL)
    }
    return refs.map(r => map.get(r) ?? staticUrl(r))
  }
}

const ENV = import.meta.env.VITE_CLOUDBASE_ENV as string | undefined
// 读出来的配置统一转成新格式（旧版本里多科价是绝对价，新版是“每节减多少元”）
function withNormalize(s: Store): Store {
  const loadPublished = s.loadPublished.bind(s), getVersion = s.getVersion.bind(s), loadDraft = s.loadDraft.bind(s)
  s.loadPublished = async () => { const r = await loadPublished(); return { ...r, config: normalizeConfig(r.config) } }
  s.getVersion = async (id: string) => normalizeConfig(await getVersion(id))
  s.loadDraft = async () => { const d = await loadDraft(); return d ? { ...d, config: normalizeConfig(d.config) } : d }
  return s
}
export const store: Store = withNormalize(ENV ? new CloudBaseStore(ENV, import.meta.env.VITE_CLOUDBASE_REGION as string | undefined) : new LocalStore())
