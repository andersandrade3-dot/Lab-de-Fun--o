import { ArrowLeft, ArrowRight, Check, Circle } from 'lucide-react'
import { MODULE_LIST } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, completedCount, type TaskProgress } from '../storage/types'
import { href } from '../router'

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

function TaskCell({ t }: { t: TaskProgress }) {
  if (!t.formula) return <span className="text-xs text-muted">Pendente</span>
  return (
    <div className="space-y-0.5">
      <code className="block font-mono text-xs font-medium text-ink [overflow-wrap:anywhere]">{t.formula}</code>
      <div className="text-[11px] text-muted">
        {t.done ? `${t.result ?? 'Correta'}` : 'Em ajuste'} · {t.attempts} {t.attempts === 1 ? 'tentativa' : 'tentativas'}
      </div>
    </div>
  )
}

export default function ProgressView() {
  const { record } = useStudent()
  if (!record) return null
  const done = completedCount(record)

  return (
    <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Acompanhamento das atividades</h1>
          <p className="mt-1 text-sm text-muted">
            {done} de {MODULE_LIST.length} funções concluídas.
          </p>
        </div>
        <div className="flex gap-2">
          <a href={href.home} className="btn text-xs sm:text-sm">
            <ArrowLeft size={15} aria-hidden /> Painel
          </a>
          {allComplete(record) && (
            <a href={href.done} className="btn btn-primary text-xs sm:text-sm">
              Ver comprovante <ArrowRight size={15} aria-hidden />
            </a>
          )}
        </div>
      </div>

      {/* Desktop: tabela limpa */}
      <div className="panel mt-5 hidden overflow-hidden md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-[#FAFBF9] text-xs font-semibold uppercase tracking-wide text-muted">
              <th className="px-4 py-3">Função</th>
              <th className="px-4 py-3">1. Guiado</th>
              <th className="px-4 py-3">2. Desafio</th>
              <th className="px-4 py-3">Situação</th>
            </tr>
          </thead>
          <tbody>
            {MODULE_LIST.map((m) => {
              const mp = record.modules[m.id]
              return (
                <tr key={m.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-3">
                    <a href={href.module(m.id)} className="font-mono font-bold text-brand-dark hover:underline">
                      ={m.name}
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <TaskCell t={mp.demo} />
                  </td>
                  <td className="px-4 py-3">
                    <TaskCell t={mp.practice} />
                  </td>
                  <td className="px-4 py-3">
                    {mp.completed ? (
                      <div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-dark">
                          <Check size={14} aria-hidden /> Concluída
                        </span>
                        <div className="text-[11px] text-muted">{fmtDate(mp.completedAt)}</div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <Circle size={12} aria-hidden /> Em aberto
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Celular/Tablet: cartões compactos sem rolagem lateral */}
      <ul className="mt-4 space-y-2.5 md:hidden">
        {MODULE_LIST.map((m) => {
          const mp = record.modules[m.id]
          return (
            <li key={m.id} className="panel p-3.5">
              <div className="flex items-center justify-between">
                <a href={href.module(m.id)} className="font-mono text-base font-bold text-brand-dark">
                  ={m.name}
                </a>
                {mp.completed ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-[11px] font-semibold text-brand-dark">
                    <Check size={11} aria-hidden /> Concluída
                  </span>
                ) : (
                  <span className="text-xs text-muted">Em aberto</span>
                )}
              </div>
              <div className="mt-2.5 grid gap-2 border-t border-line pt-2.5 text-xs">
                <div>
                  <span className="font-semibold text-muted">Guiado: </span>
                  <TaskCell t={mp.demo} />
                </div>
                <div>
                  <span className="font-semibold text-muted">Desafio: </span>
                  <TaskCell t={mp.practice} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
