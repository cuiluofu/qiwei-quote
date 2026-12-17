// 一份大纲能不能上线：error 挡住上线，warn 只提示
import type { Syllabus } from '../engine/types'

export interface SylIssue { level: 'error' | 'warn'; msg: string }

export function checkSyllabus(s: Syllabus): SylIssue[] {
  const out: SylIssue[] = []
  const err = (msg: string) => out.push({ level: 'error', msg }), warn = (msg: string) => out.push({ level: 'warn', msg })
  if (!s.name?.trim()) err('缺少名称')
  if (s.kind === 'image' && !s.images?.length) err('还没上传图片')
  if (s.kind === 'template') {
    if (!s.title?.trim()) err('缺少大标题')
    if (!s.units?.length) err('课程安排是空的')
    ;(s.units ?? []).forEach((u, i) => { if (!u.title?.trim()) err(`课程安排第 ${i + 1} 行缺少标题`) })
    ;(s.pains ?? []).forEach((p, i) => { if (!p.title?.trim()) err(`痛点第 ${i + 1} 条缺少一句话`) })
    if (s.unconfirmed) warn('文案还没请任课老师确认：老师看过后，在最下面打开“文案已确认”')
  }
  if (!s.courseIds.length) warn('还没选用于哪些课程，老师端不会发它')
  return out
}
