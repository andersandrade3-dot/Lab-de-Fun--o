import { MODULE_ORDER, type ModuleId } from '../content/modules'

export interface TaskProgress {
  formula: string
  target: string | null
  done: boolean
  /** Resultado exibido na última verificação correta */
  result: string | null
  attempts: number
}

export interface ModuleProgress {
  viewedExplanation: boolean
  viewedSyntax: boolean
  demo: TaskProgress
  practice: TaskProgress
  completed: boolean
  completedAt: string | null
}

export interface StudentRecord {
  id: string
  name: string
  className: string
  /** Código de continuidade (usado para retomar em outro computador) */
  code: string
  createdAt: string
  updatedAt: string
  modules: Record<ModuleId, ModuleProgress>
  completedAt: string | null
  receiptCode: string | null
}

export const emptyTask = (): TaskProgress => ({ formula: '', target: null, done: false, result: null, attempts: 0 })

export const emptyModule = (): ModuleProgress => ({
  viewedExplanation: false,
  viewedSyntax: false,
  demo: emptyTask(),
  practice: emptyTask(),
  completed: false,
  completedAt: null,
})

export function newRecord(id: string, name: string, className: string, code: string): StudentRecord {
  const now = new Date().toISOString()
  const modules = {} as Record<ModuleId, ModuleProgress>
  for (const m of MODULE_ORDER) modules[m] = emptyModule()
  return { id, name, className, code, createdAt: now, updatedAt: now, modules, completedAt: null, receiptCode: null }
}

export function canConclude(m: ModuleProgress): boolean {
  return m.viewedExplanation && m.viewedSyntax && m.demo.done && m.practice.done
}

export function completedCount(r: StudentRecord): number {
  return MODULE_ORDER.filter((id) => r.modules[id].completed).length
}

export function allComplete(r: StudentRecord): boolean {
  return completedCount(r) === MODULE_ORDER.length
}

export function moduleStatus(m: ModuleProgress): 'done' | 'progress' | 'new' {
  if (m.completed) return 'done'
  if (m.viewedExplanation || m.demo.formula || m.practice.formula || m.demo.done || m.practice.done) return 'progress'
  return 'new'
}

export interface Store {
  readonly kind: 'local' | 'supabase'
  register(name: string, className: string): Promise<StudentRecord>
  recover(name: string, className: string, code: string): Promise<StudentRecord>
  load(id: string, code: string): Promise<StudentRecord | null>
  save(rec: StudentRecord): Promise<void>
  issueReceipt(rec: StudentRecord): Promise<{ receiptCode: string; completedAt: string }>
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function randomCode(len: number): string {
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export function newReceiptCode(date = new Date()): string {
  const yy = String(date.getFullYear()).slice(2)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `LFC-${yy}${mm}-${randomCode(6)}`
}

export function nameKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}
