// 新建大纲的默认内容
import type { Syllabus } from '../engine/types'

const id = () => `s-${Date.now().toString(36)}`

export function blankTemplate(subject: string, grade: string, gradeName: string): Syllabus {
  return {
    id: id(), kind: 'template', courseIds: [], status: 'draft', name: `${gradeName}${subject}`, subject, grade,
    title: `${gradeName}${subject}`, subtitle: '寒假班', headline: '',
    stats: [{ value: '15', label: '节课' }],
    whyTitle: '为什么要学', pains: [], gains: [], units: [], footer: '课程以实际授课为准',
  }
}

export function blankImage(subject: string, grade: string, gradeName: string, images: string[] = []): Syllabus {
  return { id: id(), kind: 'image', courseIds: [], status: 'draft', name: `${gradeName}${subject}（原图）`, subject, grade, images }
}
