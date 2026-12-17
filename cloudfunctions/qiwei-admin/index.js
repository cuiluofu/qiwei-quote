// 教务后台的写操作都走这个云函数（PG 模式数据库没有自定义安全规则，
// 所以两个集合都设成网页端不可写，由这里检查是不是教务账号再写）。
// 环境变量 ADMIN_UIDS：教务账号的 uid，多个用英文逗号隔开。
const tcb = require('@cloudbase/node-sdk')
const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV })
const db = app.database()

const VERSIONS = 'pricing_versions'
const DRAFTS = 'pricing_drafts'
const SYLLABI = 'syllabi'

// PG 模式文档库：读/写不存在的文档会抛 “Document not found”，这里统一当作“没有”
const notFound = e => /not\s*found/i.test(String((e && (e.message || e.code)) || e))
async function getDraft() {
  try {
    const r = await db.collection(DRAFTS).doc('current').get()
    return (r.data && r.data[0]) || null
  } catch (e) { if (notFound(e)) return null; throw e }
}
async function putDraft(data) {
  try { await db.collection(DRAFTS).doc('current').set(data) }
  catch (e) {
    if (!notFound(e)) throw e
    await db.collection(DRAFTS).add(Object.assign({ _id: 'current' }, data))
  }
}

function caller() {
  const u = app.auth().getUserInfo() || {}
  return { uid: u.uid || '', anonymous: !!u.isAnonymous }
}

function isAdmin(uid) {
  const list = (process.env.ADMIN_UIDS || '').split(',').map(s => s.trim()).filter(Boolean)
  return !!uid && list.includes(uid)
}

exports.main = async (event) => {
  try {
    return await handle(event)
  } catch (e) {
    console.error(e)
    return { ok: false, msg: '云函数出错：' + (e && (e.message || e.code) || String(e)) }
  }
}

async function handle(event) {
  const { uid, anonymous } = caller()
  const action = event && event.action
  if (action === 'whoami') return { ok: true, uid, admin: !anonymous && isAdmin(uid) }
  if (anonymous || !isAdmin(uid)) {
    return { ok: false, uid, msg: `这个账号还不是教务账号。请在云函数 qiwei-admin 的环境变量 ADMIN_UIDS 里加上：${uid || '（未登录）'}` }
  }

  if (action === 'loadDraft') {
    const d = await getDraft()
    return { ok: true, draft: d ? { config: d.config, baseId: d.baseId || null, savedAt: d.savedAt } : null }
  }
  if (action === 'saveDraft') {
    const d = event.draft || {}
    if (!d.config) return { ok: false, msg: '草稿是空的' }
    await putDraft({ config: d.config, baseId: d.baseId || null, savedAt: d.savedAt, savedBy: uid })
    return { ok: true }
  }
  if (action === 'discardDraft') {
    await db.collection(DRAFTS).doc('current').remove().catch(() => {})
    return { ok: true }
  }
  if (action === 'publish') {
    if (!event.config) return { ok: false, msg: '没有要发布的配置' }
    const r = await db.collection(VERSIONS).add({
      note: String(event.note || ''),
      publishedAt: new Date().toISOString(),
      publishedBy: String(event.by || uid),
      publishedUid: uid,
      config: event.config,
    })
    await db.collection(DRAFTS).doc('current').remove().catch(() => {})
    return { ok: true, id: r.id }
  }
  // 课程大纲：每份单独保存（和价格版本无关）
  if (action === 'saveSyllabus') {
    const s = event.syllabus || {}
    if (!s.id) return { ok: false, msg: '大纲缺少编号' }
    const data = Object.assign({}, s, { updatedAt: new Date().toISOString(), updatedUid: uid })
    delete data._id
    try { await db.collection(SYLLABI).doc(s.id).set(data) }
    catch (e) {
      if (!notFound(e)) throw e
      await db.collection(SYLLABI).add(Object.assign({ _id: s.id }, data))
    }
    return { ok: true }
  }
  if (action === 'deleteSyllabus') {
    if (!event.id) return { ok: false, msg: '缺少大纲编号' }
    await db.collection(SYLLABI).doc(event.id).remove().catch(e => { if (!notFound(e)) throw e })
    return { ok: true }
  }
  return { ok: false, msg: '未知操作：' + action }
}
