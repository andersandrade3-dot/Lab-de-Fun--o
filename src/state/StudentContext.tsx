import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cache, localStore } from '../storage/local'
import { supabaseConfigured, supabaseStore } from '../storage/supabase'
import { allComplete, type Store, type StudentRecord } from '../storage/types'

export type SyncState = 'saved' | 'saving' | 'local' | 'error'

interface Ctx {
  ready: boolean
  record: StudentRecord | null
  mode: 'local' | 'supabase'
  sync: SyncState
  syncMessage: string
  identify: (name: string, className: string, code?: string) => Promise<void>
  update: (fn: (r: StudentRecord) => StudentRecord) => void
  logout: () => void
  issueReceipt: () => Promise<void>
}

const StudentCtx = createContext<Ctx | null>(null)

const store: Store = supabaseConfigured ? supabaseStore : localStore

export function StudentProvider({ children }: { children: ReactNode }) {
  const [record, setRecord] = useState<StudentRecord | null>(null)
  const [ready, setReady] = useState(false)
  const [sync, setSync] = useState<SyncState>('saved')
  const [syncMessage, setSyncMessage] = useState('')
  const latest = useRef<StudentRecord | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const saving = useRef(false)
  const again = useRef(false)

  const flush = useCallback(async () => {
    const rec = latest.current
    if (!rec) return
    if (saving.current) {
      again.current = true
      return
    }
    saving.current = true
    setSync('saving')
    try {
      await store.save(rec)
      if (latest.current?.updatedAt === rec.updatedAt) cache.setDirty(rec.id, false)
      setSync('saved')
      setSyncMessage('')
    } catch (e) {
      setSync(store.kind === 'supabase' ? 'local' : 'error')
      setSyncMessage(e instanceof Error ? e.message : 'Falha ao salvar')
    } finally {
      saving.current = false
      if (again.current) {
        again.current = false
        void flush()
      }
    }
  }, [])

  // Restaura a sessão ao abrir
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const s = cache.getSession()
      if (!s) {
        setReady(true)
        return
      }
      const local = cache.getRecord(s.id)
      let chosen = local
      if (store.kind === 'supabase') {
        try {
          const remote = await store.load(s.id, s.code)
          if (remote) {
            const dirty = cache.isDirty(s.id)
            chosen = local && dirty && local.updatedAt > remote.updatedAt ? local : remote
            if (chosen === local) setSync('saving')
          } else if (!local) {
            cache.clearSession()
          }
        } catch {
          setSync('local')
          setSyncMessage('Sem conexão com o servidor: o progresso está salvo neste computador.')
        }
      }
      if (cancelled) return
      if (chosen) {
        latest.current = chosen
        cache.setRecord(chosen)
        setRecord(chosen)
        if (cache.isDirty(chosen.id) && store.kind === 'supabase') void flush()
      }
      setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [flush])

  const update = useCallback(
    (fn: (r: StudentRecord) => StudentRecord) => {
      const cur = latest.current
      if (!cur) return
      const next = { ...fn(cur), updatedAt: new Date().toISOString() }
      latest.current = next
      setRecord(next)
      cache.setRecord(next)
      cache.setDirty(next.id, true)
      setSync('saving')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), 600)
    },
    [flush],
  )

  // Tenta salvar quando a aba é fechada ou escondida
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && cache.getSession() && latest.current) {
        window.clearTimeout(timer.current)
        void flush()
      }
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
    }
  }, [flush])

  const identify = useCallback(async (name: string, className: string, code?: string) => {
    const rec = code ? await store.recover(name, className, code) : await store.register(name, className)
    cache.setRecord(rec)
    cache.setSession({ id: rec.id, code: rec.code })
    latest.current = rec
    setRecord(rec)
    setSync('saved')
    setSyncMessage('')
  }, [])

  const logout = useCallback(() => {
    window.clearTimeout(timer.current)
    void flush()
    cache.clearSession()
    latest.current = null
    setRecord(null)
    window.location.hash = '#/'
  }, [flush])

  const issueReceipt = useCallback(async () => {
    const rec = latest.current
    if (!rec || !allComplete(rec) || rec.receiptCode) return
    window.clearTimeout(timer.current)
    if (store.kind === 'supabase') await store.save(rec)
    const res = await store.issueReceipt(rec)
    update((r) => ({ ...r, receiptCode: res.receiptCode, completedAt: res.completedAt }))
  }, [update])

  const value = useMemo<Ctx>(
    () => ({ ready, record, mode: store.kind, sync, syncMessage, identify, update, logout, issueReceipt }),
    [ready, record, sync, syncMessage, identify, update, logout, issueReceipt],
  )
  return <StudentCtx.Provider value={value}>{children}</StudentCtx.Provider>
}

export function useStudent(): Ctx {
  const c = useContext(StudentCtx)
  if (!c) throw new Error('useStudent fora do StudentProvider')
  return c
}
