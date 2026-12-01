import { useEffect, useRef, useState } from 'react'
import { Check, ClipboardList, Cloud, CloudOff, Copy, LayoutGrid, LogOut, Table2, User } from 'lucide-react'
import { useStudent } from '../state/StudentContext'
import { completedCount } from '../storage/types'
import { MODULE_ORDER } from '../content/modules'
import { href, go, type Route } from '../router'

export default function Header({ route }: { route: Route }) {
  const { record, mode, sync, syncMessage, logout } = useStudent()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const nav = [
    { label: 'Painel', icon: LayoutGrid, h: href.home, active: route.name === 'home' || route.name === 'module' },
    { label: 'Acompanhamento', icon: ClipboardList, h: href.progress, active: route.name === 'progress' },
  ]

  const syncLabel =
    sync === 'saving'
      ? 'Salvando…'
      : sync === 'saved'
        ? mode === 'supabase'
          ? 'Salvo online'
          : 'Salvo neste computador'
        : sync === 'local'
          ? 'Salvo só neste computador'
          : 'Erro ao salvar'

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <a href={href.home} className="flex items-center gap-2.5 rounded-md" aria-label="Laboratório de Funções – Calc: ir ao painel">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand text-white">
            <Table2 size={18} aria-hidden />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold">Laboratório de Funções</span>
            <span className="block text-xs text-muted">Calc · Engenharia de Pesca</span>
          </span>
        </a>

        {record && (
          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {nav.map((n) => (
              <a
                key={n.label}
                href={n.h}
                aria-current={n.active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                  n.active ? 'bg-brand-light text-brand-dark' : 'text-muted hover:bg-surface hover:text-ink'
                }`}
              >
                <n.icon size={15} aria-hidden /> {n.label}
              </a>
            ))}
          </nav>
        )}

        {record && (
          <div className="relative ml-auto" ref={ref}>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-left hover:bg-surface"
              aria-haspopup="menu"
              aria-expanded={open}
            >
              <User size={16} className="text-muted" aria-hidden />
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-[200px] truncate text-sm font-medium">{record.name}</span>
                <span className="block text-xs text-muted">Turma {record.className}</span>
              </span>
              <span className="sm:hidden text-sm font-medium">{record.name.split(' ')[0]}</span>
              {sync === 'saving' ? (
                <Cloud size={15} className="text-muted" aria-label={syncLabel} />
              ) : sync === 'saved' ? (
                <Check size={15} className="text-brand" aria-label={syncLabel} />
              ) : (
                <CloudOff size={15} className="text-warn" aria-label={syncLabel} />
              )}
            </button>
            {open && (
              <div role="menu" className="pop absolute right-0 mt-2 w-72 rounded-lg border border-line bg-white p-3 shadow-lg">
                <div className="text-sm font-semibold">{record.name}</div>
                <div className="text-xs text-muted">Turma {record.className}</div>
                <div className="mt-2 text-xs text-muted">
                  {completedCount(record)} de {MODULE_ORDER.length} funções concluídas
                </div>
                <div className={`mt-2 rounded-md px-2 py-1.5 text-xs ${sync === 'error' || sync === 'local' ? 'bg-warn-light' : 'bg-surface'}`}>
                  {syncLabel}
                  {syncMessage ? `: ${syncMessage}` : ''}
                </div>
                {mode === 'supabase' && (
                  <div className="mt-3">
                    <div className="text-xs font-medium">Código de continuidade</div>
                    <div className="mt-1 flex items-center gap-2">
                      <code className="flex-1 rounded-md border border-line bg-surface px-2 py-1.5 text-center font-mono text-sm tracking-wider">
                        {record.code.slice(0, 5)}-{record.code.slice(5)}
                      </code>
                      <button
                        type="button"
                        className="btn px-2.5"
                        aria-label="Copiar código"
                        onClick={() => {
                          void navigator.clipboard?.writeText(record.code)
                          setCopied(true)
                          setTimeout(() => setCopied(false), 1500)
                        }}
                      >
                        {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      Anote este código. Para continuar em outro computador, informe nome, turma e este código.
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  className="btn mt-3 w-full"
                  onClick={() => {
                    setOpen(false)
                    logout()
                  }}
                >
                  <LogOut size={15} aria-hidden /> Sair e trocar de estudante
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {record && (
        <nav className="flex gap-1 border-t border-line px-4 py-1.5 md:hidden" aria-label="Navegação principal">
          {nav.map((n) => (
            <button
              key={n.label}
              type="button"
              onClick={() => go(n.h)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${
                n.active ? 'bg-brand-light text-brand-dark' : 'text-muted'
              }`}
            >
              <n.icon size={15} aria-hidden /> {n.label}
            </button>
          ))}
        </nav>
      )}
    </header>
  )
}
