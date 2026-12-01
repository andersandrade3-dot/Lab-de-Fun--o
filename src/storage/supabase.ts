import { createClient } from '@supabase/supabase-js'
import { MODULE_ORDER, type ModuleId } from '../content/modules'
import { emptyModule, emptyTask, type ModuleProgress, type Store, type StudentRecord, type TaskProgress } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && anonKey && !url.includes('seu-projeto'))

/**
 * Cliente com a chave pública (anon). Não há login: todo acesso passa por funções SQL
 * (RPC) que exigem o id do estudante e o código de continuidade. Veja supabase/schema.sql.
 */
const client = supabaseConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null

interface RemoteRow {
  id: string
  name: string
  class_name: string
  resume_code: string
  progress: Record<string, Partial<{ viewedExplanation: boolean; viewedSyntax: boolean; completed: boolean; completedAt: string | null; demoDone: boolean; practiceDone: boolean }>>
  formulas: Record<string, Partial<Record<'demo' | 'practice', { formula: string; target: string | null }>>>
  results: Record<string, Partial<Record<'demo' | 'practice', { result: string | null; attempts: number }>>>
  completed_at: string | null
  receipt_code: string | null
  created_at: string
  updated_at: string
}

function fromRemote(row: RemoteRow): StudentRecord {
  const modules = {} as Record<ModuleId, ModuleProgress>
  for (const id of MODULE_ORDER) {
    const p = row.progress?.[id] ?? {}
    const f = row.formulas?.[id] ?? {}
    const r = row.results?.[id] ?? {}
    const task = (k: 'demo' | 'practice', done: boolean | undefined): TaskProgress => ({
      ...emptyTask(),
      formula: f[k]?.formula ?? '',
      target: f[k]?.target ?? null,
      result: r[k]?.result ?? null,
      attempts: r[k]?.attempts ?? 0,
      done: Boolean(done),
    })
    modules[id] = {
      ...emptyModule(),
      viewedExplanation: Boolean(p.viewedExplanation),
      viewedSyntax: Boolean(p.viewedSyntax),
      completed: Boolean(p.completed),
      completedAt: p.completedAt ?? null,
      demo: task('demo', p.demoDone),
      practice: task('practice', p.practiceDone),
    }
  }
  return {
    id: row.id,
    name: row.name,
    className: row.class_name,
    code: row.resume_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modules,
    completedAt: row.completed_at,
    receiptCode: row.receipt_code,
  }
}

function toRemote(rec: StudentRecord) {
  const progress: Record<string, unknown> = {}
  const formulas: Record<string, unknown> = {}
  const results: Record<string, unknown> = {}
  for (const id of MODULE_ORDER) {
    const m = rec.modules[id]
    progress[id] = {
      viewedExplanation: m.viewedExplanation,
      viewedSyntax: m.viewedSyntax,
      completed: m.completed,
      completedAt: m.completedAt,
      demoDone: m.demo.done,
      practiceDone: m.practice.done,
    }
    formulas[id] = {
      demo: { formula: m.demo.formula, target: m.demo.target },
      practice: { formula: m.practice.formula, target: m.practice.target },
    }
    results[id] = {
      demo: { result: m.demo.result, attempts: m.demo.attempts },
      practice: { result: m.practice.result, attempts: m.practice.attempts },
    }
  }
  return { progress, formulas, results }
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!client) throw new Error('Supabase não configurado.')
  const { data, error } = await client.rpc(fn, args)
  if (error) {
    const msg = error.message || ''
    if (msg.includes('credenciais_invalidas')) throw new Error('Código de continuidade inválido ou aluno não encontrado.')
    if (msg.includes('nao_concluido')) throw new Error('Conclua as seis funções para emitir o comprovante.')
    throw new Error(msg || 'Falha ao comunicar com o servidor.')
  }
  return data as T
}

export const supabaseStore: Store = {
  kind: 'supabase',
  async register(name, className) {
    const row = await rpc<RemoteRow>('lab_register', { p_name: name.trim(), p_class: className.trim() })
    return fromRemote(row)
  },
  async recover(name, className, code) {
    const row = await rpc<RemoteRow>('lab_recover', {
      p_name: name.trim(),
      p_class: className.trim(),
      p_code: code.trim().toUpperCase(),
    })
    return fromRemote(row)
  },
  async load(id, code) {
    const row = await rpc<RemoteRow | null>('lab_load', { p_id: id, p_code: code })
    return row ? fromRemote(row) : null
  },
  async save(rec) {
    const { progress, formulas, results } = toRemote(rec)
    await rpc<unknown>('lab_save', {
      p_id: rec.id,
      p_code: rec.code,
      p_progress: progress,
      p_formulas: formulas,
      p_results: results,
      p_completed_at: rec.completedAt,
    })
  },
  async issueReceipt(rec) {
    const res = await rpc<{ receipt_code: string; completed_at: string }>('lab_issue_receipt', {
      p_id: rec.id,
      p_code: rec.code,
    })
    return { receiptCode: res.receipt_code, completedAt: res.completed_at }
  },
}
