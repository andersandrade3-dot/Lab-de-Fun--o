import { ArrowRight, Check, FileCheck2, Target } from 'lucide-react'
import { MODULE_LIST, MODULE_ORDER } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, completedCount, moduleStatus } from '../storage/types'
import { href } from '../router'

const STATUS = {
  done: { label: 'Concluída', cls: 'bg-brand-light text-brand-dark' },
  progress: { label: 'Em andamento', cls: 'bg-warn-light text-warn' },
  new: { label: 'Não iniciada', cls: 'bg-surface text-muted' },
}

export default function Dashboard() {
  const { record } = useStudent()
  if (!record) return null
  const done = completedCount(record)
  const total = MODULE_ORDER.length
  const nextId = MODULE_ORDER.find((id) => !record.modules[id].completed)
  const complete = allComplete(record)

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Funções do laboratório</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Siga a sequência: cada função parte do que você aprendeu na anterior. Conclua as seis para liberar o comprovante.
          </p>
        </div>
        <div className="w-full max-w-xs" aria-label={`${done} de ${total} funções concluídas`}>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">
              {done} de {total} concluídas
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <div className="h-full rounded-full bg-brand transition-all duration-300" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>
      </div>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULE_LIST.map((m) => {
          const mp = record.modules[m.id]
          const st = moduleStatus(mp)
          const isNext = m.id === nextId
          return (
            <li key={m.id} className={`card fade-in flex flex-col p-5 ${isNext ? 'border-brand ring-1 ring-brand/30' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">Etapa {m.step} de {total}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[st].cls}`}>
                  {st === 'done' && <Check size={12} aria-hidden />}
                  {STATUS[st].label}
                </span>
              </div>
              <h2 className="mt-3 font-mono text-xl font-semibold text-brand-dark">{m.name}</h2>
              <p className="mt-1 text-sm">{m.description}</p>
              <p className="mt-3 flex gap-2 text-sm text-muted">
                <Target size={15} className="mt-0.5 shrink-0" aria-hidden />
                <span>
                  <span className="font-medium text-ink">Objetivo: </span>
                  {m.objective}
                </span>
              </p>
              <div className="mt-auto pt-5">
                <a href={href.module(m.id)} className={`btn w-full ${isNext || st !== 'done' ? 'btn-primary' : ''}`}>
                  {st === 'done' ? 'Revisar atividade' : st === 'progress' ? 'Continuar atividade' : 'Acessar atividade'}
                  <ArrowRight size={15} aria-hidden />
                </a>
              </div>
            </li>
          )
        })}
      </ul>

      <section className="card mt-6 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-3">
          <FileCheck2 size={20} className={complete ? 'text-brand' : 'text-muted'} aria-hidden />
          <div>
            <h2 className="text-sm font-semibold">Comprovante de conclusão</h2>
            <p className="text-sm text-muted">
              {complete
                ? 'As seis funções foram concluídas. O comprovante está liberado.'
                : `Disponível após concluir as seis funções. Faltam ${total - done}.`}
            </p>
          </div>
        </div>
        {complete ? (
          <a href={href.done} className="btn btn-primary">
            Ver comprovante <ArrowRight size={15} aria-hidden />
          </a>
        ) : (
          <button type="button" className="btn" disabled>
            Comprovante bloqueado
          </button>
        )}
      </section>
    </main>
  )
}
