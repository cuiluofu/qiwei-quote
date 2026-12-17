// 课程大纲后台的状态：和价格草稿无关，每份大纲单独保存、单独上线
import { computed, ref } from 'vue'
import type { ClassCourse, GradeDef, Syllabus } from '../../engine/types'
import { store, bundledSyllabi } from '../../lib/store'

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

export function createSyllabusState(courses: () => ClassCourse[], grades: () => GradeDef[]) {
  const list = ref<Syllabus[]>([])
  const loading = ref(false)
  async function load() {
    loading.value = true
    try { list.value = await store.loadSyllabi() } finally { loading.value = false }
  }
  async function save(s: Syllabus) {
    const by = localStorage.getItem('qw-admin') ?? ''
    const x = { ...clone(s), updatedAt: new Date().toISOString(), updatedBy: by }
    await store.saveSyllabus(x)
    const i = list.value.findIndex(y => y.id === x.id)
    if (i >= 0) list.value[i] = x; else list.value.push(x)
  }
  async function remove(id: string) {
    await store.deleteSyllabus(id)
    list.value = list.value.filter(x => x.id !== id)
  }
  /** 还没导入的内置大纲 */
  const notImported = computed(() => bundledSyllabi().filter(s => !list.value.some(x => x.id === s.id)))
  async function importBundled() {
    for (const s of notImported.value) await save(s)
  }
  const courseName = (id: string) => courses().find(c => c.id === id)?.name ?? '（课程已删除）'
  const gradeName = (id?: string) => grades().find(g => g.id === id)?.name ?? ''
  return { list, loading, load, save, remove, notImported, importBundled, courses, grades, courseName, gradeName }
}
export type SyllabusState = ReturnType<typeof createSyllabusState>
