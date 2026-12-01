import { newReceiptCode, nameKey, newRecord, randomCode, allComplete, type Store, type StudentRecord } from './types'

const P = 'lfc:v1:'
const SESSION = P + 'session'
const INDEX = P + 'index'

export interface Session {
  id: string
  code: string
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* armazenamento cheio ou bloqueado: o app segue funcionando em memória */
  }
}

export const cache = {
  getSession: (): Session | null => read<Session>(SESSION),
  setSession: (s: Session) => write(SESSION, s),
  clearSession: () => {
    try {
      localStorage.removeItem(SESSION)
    } catch {
      /* ignora */
    }
  },
  getRecord: (id: string): StudentRecord | null => read<StudentRecord>(P + 'rec:' + id),
  setRecord: (r: StudentRecord) => {
    write(P + 'rec:' + r.id, r)
    const idx = read<{ id: string; key: string }[]>(INDEX) ?? []
    const key = nameKey(r.name) + '|' + nameKey(r.className)
    if (!idx.some((i) => i.id === r.id)) write(INDEX, [...idx, { id: r.id, key }])
  },
  findByNameClass: (name: string, className: string): StudentRecord | null => {
    const key = nameKey(name) + '|' + nameKey(className)
    const idx = read<{ id: string; key: string }[]>(INDEX) ?? []
    const hit = idx.find((i) => i.key === key)
    return hit ? cache.getRecord(hit.id) : null
  },
  isDirty: (id: string) => read<boolean>(P + 'dirty:' + id) === true,
  setDirty: (id: string, dirty: boolean) => write(P + 'dirty:' + id, dirty),
}

/** Modo local: tudo fica no localStorage deste navegador. */
export const localStore: Store = {
  kind: 'local',
  async register(name, className) {
    const existing = cache.findByNameClass(name, className)
    if (existing) return existing
    const rec = newRecord(crypto.randomUUID(), name.trim(), className.trim(), randomCode(10))
    cache.setRecord(rec)
    return rec
  },
  async recover(name, className) {
    const existing = cache.findByNameClass(name, className)
    if (!existing) throw new Error('Não encontramos progresso salvo neste computador para esse nome e turma.')
    return existing
  },
  async load(id) {
    return cache.getRecord(id)
  },
  async save(rec) {
    cache.setRecord(rec)
  },
  async issueReceipt(rec) {
    if (!allComplete(rec)) throw new Error('Conclua as seis funções para emitir o comprovante.')
    return {
      receiptCode: rec.receiptCode ?? newReceiptCode(),
      completedAt: rec.completedAt ?? new Date().toISOString(),
    }
  },
}
