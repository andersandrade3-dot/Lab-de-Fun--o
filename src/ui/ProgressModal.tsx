import { ArrowRight, CheckCircle2, Circle, FileCheck2, X } from 'lucide-react'
import { MODULE_LIST, type ModuleId } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, completedCount } from '../storage/types'
import { go, href } from '../router'

interface Props {
  onClose: () => void
  onSelectModule: (id: ModuleId) => void
}

export default function ProgressModal({ onClose, onSelectModule }: Props) {
  const { record } = useStudent()
  if (!record) return null
  const done = completedCount(record)
  const complete = allComplete(record)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18241d]/40 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-title"
    >
      <div className="modal-in flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-brand-dark px-5 py-3.5 text-white">
          <div>
            <h2 id="progress-title" className="text-base font-bold">
              Acompanhamento das atividades
            </h2>
            <p className="text-xs text-white/75">
              {done} de {MODULE_LIST.length} funções concluídas · {record.name} ({record.className})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar acompanhamento"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-2">
            {MODULE_LIST.map((m) => {
              const mp = record.modules[m.id]
              return (
                <li
                  key={m.id}
                  className="flex flex-col gap-2 rounded-xl border border-line bg-surface/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {mp.completed ? (
                        <CheckCircle2 size={16} className="shrink-0 text-brand" aria-hidden />
                      ) : (
                        <Circle size={15} className="shrink-0 text-muted/60" aria-hidden />
                      )}
                      <span className="font-mono text-sm font-bold text-brand-dark">={m.name}</span>
                      <span className="text-xs text-muted">
                        {mp.completed ? 'Concluída' : mp.demo.done || mp.practice.done ? 'Em andamento' : 'Pendente'}
                      </span>
                    </div>
                    <div className="mt-1.5 grid gap-1 pl-6 text-xs text-muted">
                      <div>
                        <strong className="text-ink">Guiado:</strong>{' '}
                        {mp.demo.formula ? (
                          <code className="font-mono text-ink">{mp.demo.formula}</code>
                        ) : (
                          'Pendente'
                        )}
                        {mp.demo.done && mp.demo.result ? ` (${mp.demo.result})` : ''}
                      </div>
                      <div>
                        <strong className="text-ink">Desafio:</strong>{' '}
                        {mp.practice.formula ? (
                          <code className="font-mono text-ink">{mp.practice.formula}</code>
                        ) : (
                          'Pendente'
                        )}
                        {mp.practice.done && mp.practice.result ? ` (${mp.practice.result})` : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectModule(m.id)}
                    className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-brand-light hover:text-brand-dark"
                  >
                    Abrir aba <ArrowRight size={13} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-line bg-white px-4 text-xs font-semibold text-ink hover:bg-surface"
          >
            Voltar à planilha
          </button>
          {complete && (
            <button
              type="button"
              onClick={() => {
                onClose()
                go(href.receipt)
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              <FileCheck2 size={15} aria-hidden /> Emitir comprovante
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
