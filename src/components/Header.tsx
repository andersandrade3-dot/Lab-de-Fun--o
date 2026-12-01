import { useEffect, useRef, useState } from 'react'
import { Check, ClipboardList, Cloud, CloudOff, Copy, LogOut, Table2, User } from 'lucide-react'
import { useStudent } from '../state/StudentContext'
import { completedCount } from '../storage/types'
import { MODULE_ORDER } from '../content/modules'
import { href, type Route } from '../router'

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

  const done = record ? completedCount(record) : 0
  const total = MODULE_ORDER.length

  const syncLabel =
    sync === 'saving'
      ? 'Salvando…'
      : sync === 'saved'
        ? mode === 'supabase'
          ? 'Salvo online'
          : 'Salvo neste dispositivo'
        : sync === 'local'
          ? 'Salvo só neste dispositivo'
          : 'Erro ao salvar'

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <a
          href={href.home}
          className="flex items-center gap-2 rounded-lg"
          aria-label="Laboratório de Funções – Calc: ir ao painel"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
            <Table2 size={17} aria-hidden />
          </span>
          <span className="leading-none">
            <span className="block text-sm font-bold tracking-tight text-ink">Laboratório Calc</span>
            <span className="mt-0.5 hidden text-[11px] font-medium text-muted sm:block">Engenharia de Pesca</span>
          </span>
        </a>

        {record && (
          <nav className="ml-auto flex items-center gap-1.5 sm:gap-2" aria-label="Navegação principal">
            <a
              href={href.progress}
              aria-current={route.name === 'progress' ? 'page' : undefined}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                route.name === 'progress'
                  ? 'border-brand/30 bg-brand-light text-brand-dark'
                  : 'border-line bg-surface/60 text-ink hover:bg-surface'
              }`}
              title="Acompanhamento das atividades"
            >
              <ClipboardList size={15} className="text-brand" aria-hidden />
              <span className="font-mono">
                {done}/{total}
              </span>
              <span className="hidden md:inline">Acompanhamento</span>
            </a>

            <div className="relative" ref={ref}>
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-left hover:bg-surface"
                aria-haspopup="menu"
                aria-expanded={open}
              >
                <User size={15} className="shrink-0 text-muted" aria-hidden />
                <span className="hidden leading-tight sm:block">
                  <span className="block max-w-[160px] truncate text-xs font-semibold text-ink">{record.name}</span>
                  <span className="block text-[11px] text-muted">Turma {record.className}</span>
                </span>
                <span className="max-w-[84px] truncate text-xs font-semibold text-ink sm:hidden">
                  {record.name.split(' ')[0]}
                </span>
                {sync === 'saving' ? (
                  <Cloud size={14} className="text-muted" aria-label={syncLabel} />
                ) : sync === 'saved' ? (
                  <Check size={14} className="text-brand" aria-label={syncLabel} />
                ) : (
                  <CloudOff size={14} className="text-warn" aria-label={syncLabel} />
                )}
              </button>

              {open && (
                <div
                  role="menu"
                  className="pop absolute right-0 mt-2 w-72 rounded-xl border border-line bg-white p-3.5 shadow-lg"
                >
                  <div className="text-sm font-bold text-ink">{record.name}</div>
                  <div className="text-xs text-muted">Turma {record.className}</div>
                  <div className="mt-2 text-xs font-medium text-brand-dark">
                    {done} de {total} funções concluídas
                  </div>
                  <div
                    className={`mt-2 rounded-lg px-2.5 py-1.5 text-xs ${
                      sync === 'error' || sync === 'local' ? 'bg-warn-light text-warn' : 'bg-surface text-muted'
                    }`}
                  >
                    {syncLabel}
                    {syncMessage ? `: ${syncMessage}` : ''}
                  </div>
                  {mode === 'supabase' && (
                    <div className="mt-3">
                      <div className="text-xs font-semibold text-ink">Código de continuidade</div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <code className="flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-center font-mono text-xs font-semibold tracking-wider">
                          {record.code.slice(0, 5)}-{record.code.slice(5)}
                        </code>
                        <button
                          type="button"
                          className="btn h-8 px-2.5"
                          aria-label="Copiar código"
                          onClick={() => {
                            void navigator.clipboard?.writeText(record.code)
                            setCopied(true)
                            setTimeout(() => setCopied(false), 1500)
                          }}
                        >
                          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        Use este código com seu nome e turma para continuar em outro dispositivo.
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn mt-3 w-full text-xs"
                    onClick={() => {
                      setOpen(false)
                      logout()
                    }}
                  >
                    <LogOut size={14} aria-hidden /> Sair e trocar de estudante
                  </button>
                </div>
              )}
            </div>
          </nav>
        )}
      </div>
    </header>
  )
}
