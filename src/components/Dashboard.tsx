import { ArrowRight, Check, FileCheck2, Lock } from 'lucide-react'
import { MODULE_LIST, MODULE_ORDER } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, completedCount, moduleStatus } from '../storage/types'
import { href } from '../router'

const BADGE = {
  done: { label: 'Concluída', cls: 'bg-brand-light text-brand-dark' },
  progress: { label: 'Em andamento', cls: 'bg-warn-light text-warn' },
  new: { label: 'Pendente', cls: 'bg-surface text-muted' },
}

export default function Dashboard() {
  const { record } = useStudent()
  if (!record) return null
  const done = completedCount(record)
  const total = MODULE_ORDER.length
  const nextId = MODULE_ORDER.find((id) => !record.modules[id].completed)
  const complete = allComplete(record)

  return (
    <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Funções do laboratório</h1>
          <p className="mt-1 text-sm text-muted">
            Pratique cada função na planilha. Ao concluir as seis, o comprovante é liberado.
          </p>
        </div>

        <div className="w-full sm:w-56" aria-label={`${done} de ${total} funções concluídas`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-muted">Progresso</span>
            <span className="font-mono text-brand-dark">
              {done} de {total} concluídas
            </span>
          </div>
          <div
            className="mt-1.5 grid grid-cols-6 gap-1"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            {MODULE_ORDER.map((id) => (
              <span
                key={id}
                className={`h-2 rounded-full transition-colors ${
                  record.modules[id].completed ? 'bg-brand' : 'bg-line'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULE_LIST.map((m) => {
          const mp = record.modules[m.id]
          const st = moduleStatus(mp)
          const isNext = m.id === nextId
          return (
            <li
              key={m.id}
              className={`panel fade-in flex flex-col p-4 transition-all ${
                isNext ? 'border-brand ring-1 ring-brand/25' : 'hover:border-[#bfd3c6]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-muted">
                  {String(m.step).padStart(2, '0')}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[st].cls}`}
                >
                  {st === 'done' && <Check size={11} aria-hidden />}
                  {BADGE[st].label}
                </span>
              </div>

              <h2 className="mt-2.5 font-mono text-xl font-bold tracking-tight text-brand-dark">
                ={m.name}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">{m.objective}</p>

              <div className="mt-auto pt-4">
                <a
                  href={href.module(m.id)}
                  className={`btn w-full text-xs sm:text-sm ${
                    isNext ? 'btn-primary' : st === 'done' ? '' : 'btn-soft'
                  }`}
                >
                  {st === 'done' ? 'Revisar atividade' : st === 'progress' ? 'Continuar atividade' : 'Acessar atividade'}
                  <ArrowRight size={15} aria-hidden />
                </a>
              </div>
            </li>
          )
        })}
      </ul>

      <section className="panel mt-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              complete ? 'bg-brand-light text-brand' : 'bg-surface text-muted'
            }`}
          >
            {complete ? <FileCheck2 size={18} aria-hidden /> : <Lock size={17} aria-hidden />}
          </span>
          <div>
            <h2 className="text-sm font-bold text-ink">Comprovante de conclusão</h2>
            <p className="text-xs text-muted">
              {complete
                ? 'As seis funções foram concluídas.'
                : `Faltam ${total - done} ${total - done === 1 ? 'função' : 'funções'} para liberar.`}
            </p>
          </div>
        </div>
        {complete ? (
          <a href={href.done} className="btn btn-primary text-xs sm:text-sm">
            Ver comprovante <ArrowRight size={15} aria-hidden />
          </a>
        ) : (
          <button type="button" className="btn text-xs sm:text-sm" disabled>
            Comprovante bloqueado
          </button>
        )}
      </section>
    </main>
  )
}
