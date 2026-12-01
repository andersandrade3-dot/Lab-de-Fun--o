import { ArrowRight, Check, Circle, Minus } from 'lucide-react'
import { MODULE_LIST } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, completedCount, type TaskProgress } from '../storage/types'
import { href } from '../router'

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 text-brand-dark">
      <Check size={15} aria-hidden /> {label}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-muted">
      <Circle size={14} aria-hidden /> Pendente
    </span>
  )
}

function Task({ t }: { t: TaskProgress }) {
  if (!t.formula) {
    return (
      <span className="inline-flex items-center gap-1 text-muted">
        <Minus size={14} aria-hidden /> Sem tentativas
      </span>
    )
  }
  return (
    <div className="space-y-0.5">
      <code className="block font-mono text-xs [overflow-wrap:anywhere]">{t.formula}</code>
      <div className="text-xs text-muted">
        {t.done ? `Resultado: ${t.result ?? '—'}` : 'Ainda não está correta'} · {t.attempts} {t.attempts === 1 ? 'verificação' : 'verificações'}
      </div>
    </div>
  )
}

export default function ProgressView() {
  const { record } = useStudent()
  if (!record) return null
  const done = completedCount(record)
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Acompanhamento das atividades</h1>
      <p className="mt-1 text-sm text-muted">
        {done} de {MODULE_LIST.length} funções concluídas. Aqui ficam registradas as etapas realizadas e as fórmulas construídas.
      </p>

      <div className="card mt-5 overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-2.5 font-semibold">Função</th>
              <th className="px-4 py-2.5 font-semibold">Explicação e sintaxe</th>
              <th className="px-4 py-2.5 font-semibold">Demonstração</th>
              <th className="px-4 py-2.5 font-semibold">Prática orientada</th>
              <th className="px-4 py-2.5 font-semibold">Situação</th>
            </tr>
          </thead>
          <tbody>
            {MODULE_LIST.map((m) => {
              const mp = record.modules[m.id]
              return (
                <tr key={m.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-3">
                    <a href={href.module(m.id)} className="font-mono font-semibold text-brand-dark hover:underline">
                      {m.name}
                    </a>
                    <div className="text-xs text-muted">Etapa {m.step}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Flag ok={mp.viewedExplanation && mp.viewedSyntax} label="Lidas" />
                  </td>
                  <td className="px-4 py-3">
                    <Task t={mp.demo} />
                  </td>
                  <td className="px-4 py-3">
                    <Task t={mp.practice} />
                  </td>
                  <td className="px-4 py-3">
                    {mp.completed ? (
                      <div>
                        <span className="inline-flex items-center gap-1 font-medium text-brand-dark">
                          <Check size={15} aria-hidden /> Concluída
                        </span>
                        <div className="text-xs text-muted">{fmtDate(mp.completedAt)}</div>
                      </div>
                    ) : (
                      <span className="text-muted">Em aberto</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <a href={href.home} className="btn">
          Voltar ao painel
        </a>
        {allComplete(record) && (
          <a href={href.done} className="btn btn-primary">
            Ver comprovante <ArrowRight size={15} aria-hidden />
          </a>
        )}
      </div>
    </main>
  )
}
