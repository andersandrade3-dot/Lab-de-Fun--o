import { AlertTriangle, ArrowRight, CheckCircle2, CopyCheck, XCircle } from 'lucide-react'
import type { Feedback } from '../engine/validate'

interface Props {
  fb: Feedback | null
  resultText: string
  resultNote: string
  formula: string
  onFill?: () => void
  filled?: boolean
  nextAction?: { label: string; onClick: () => void }
}

export default function FeedbackPanel({ fb, resultText, resultNote, formula, onFill, filled, nextAction }: Props) {
  const ok = fb?.ok === true
  const hasErr = fb && !fb.ok && fb.status !== 'empty'

  return (
    <section
      className={`border-t border-line px-3.5 py-3 sm:px-4 ${
        ok ? 'bg-brand-light/55' : hasErr ? 'bg-warn-light/70' : 'bg-[#FAFBF9]'
      }`}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-line bg-white px-3 py-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Resultado</div>
            <div className={`font-mono text-lg font-bold tabular-nums leading-tight sm:text-xl ${ok ? 'text-brand-dark' : 'text-ink'}`}>
              {resultText || '—'}
            </div>
          </div>

          <div className="min-w-0">
            {!fb && (
              <p className="text-xs text-muted sm:text-sm">
                Siga o guia acima para montar a fórmula e visualizar o resultado na planilha.
              </p>
            )}
            {ok && (
              <div className="fade-in">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-brand-dark">
                  <CheckCircle2 size={16} className="shrink-0 text-brand" aria-hidden />
                  {fb.title}
                </div>
                {fb.explanation.length > 0 && (
                  <p className="mt-0.5 text-xs text-ink/85 sm:text-sm">{fb.explanation.slice(0, 3).join(' ')}</p>
                )}
                <p className="mt-0.5 text-xs text-muted">{resultNote}</p>
              </div>
            )}
            {hasErr && (
              <div className="fade-in">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-danger">
                  {fb.status === 'syntax' || fb.status === 'function' ? (
                    <XCircle size={16} className="shrink-0" aria-hidden />
                  ) : (
                    <AlertTriangle size={16} className="shrink-0 text-warn" aria-hidden />
                  )}
                  <span className={fb.status === 'syntax' || fb.status === 'function' ? 'text-danger' : 'text-warn'}>
                    {fb.title}
                  </span>
                </div>
                <ul className="mt-0.5 space-y-0.5 text-xs text-ink sm:text-sm">
                  {fb.messages.map((m, i) => (
                    <li key={i}>{m.text}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ok && onFill && (
            <button type="button" className="btn btn-soft text-xs sm:text-sm" onClick={onFill} disabled={filled}>
              <CopyCheck size={15} aria-hidden />
              {filled ? 'Copiada para as demais linhas' : 'Copiar para as demais linhas'}
            </button>
          )}
          {ok && nextAction && (
            <button type="button" className="btn btn-primary text-xs sm:text-sm" onClick={nextAction.onClick}>
              {nextAction.label} <ArrowRight size={15} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {formula && !ok && !hasErr && (
        <div className="mt-2 truncate font-mono text-xs text-muted">Fórmula atual: {formula}</div>
      )}
    </section>
  )
}
