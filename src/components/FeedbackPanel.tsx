import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import type { Feedback, Msg } from '../engine/validate'

const ICON = {
  ok: <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden />,
  error: <XCircle size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />,
  warn: <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />,
  info: <Info size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden />,
}

function MsgRow({ m }: { m: Msg }) {
  return (
    <li className="flex gap-2 text-sm leading-relaxed">
      {ICON[m.type]}
      <span>{m.text}</span>
    </li>
  )
}

interface Props {
  fb: Feedback | null
  resultNote: string
  onFill?: () => void
  filled?: boolean
}

export default function FeedbackPanel({ fb, resultNote, onFill, filled }: Props) {
  if (!fb) {
    return (
      <section className="card p-4" aria-live="polite">
        <h3 className="text-sm font-semibold">Feedback da execução</h3>
        <p className="mt-1 text-sm text-muted">
          Ao verificar a fórmula, você verá aqui se a sintaxe, os intervalos, os critérios e o resultado estão corretos.
        </p>
      </section>
    )
  }
  const tone = fb.ok ? 'border-brand bg-brand-light' : fb.status === 'syntax' || fb.status === 'function' ? 'border-[#f0c7c2] bg-danger-light' : 'border-[#f0d9a8] bg-warn-light'
  return (
    <section className={`card fade-in border p-4 ${tone}`} aria-live="polite">
      <div className="flex items-center gap-2">
        {fb.ok ? <CheckCircle2 size={18} className="text-brand" aria-hidden /> : <XCircle size={18} className="text-danger" aria-hidden />}
        <h3 className="text-sm font-semibold">{fb.title}</h3>
      </div>
      <ul className="mt-2 space-y-1.5">
        {fb.messages.map((m, i) => (
          <MsgRow key={i} m={m} />
        ))}
      </ul>
      {fb.explanation.length > 0 && (
        <div className="mt-3 rounded-md border border-line bg-white p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Por que esse resultado?</h4>
          <ul className="mt-1.5 space-y-1 text-sm leading-relaxed">
            {fb.explanation.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {fb.ok && <p className="mt-2 text-sm text-muted">{resultNote}</p>}
        </div>
      )}
      {fb.ok && onFill && (
        <button type="button" className="btn mt-3" onClick={onFill} disabled={filled}>
          {filled ? 'Fórmula copiada para as demais linhas' : 'Copiar a fórmula para as demais linhas'}
        </button>
      )}
    </section>
  )
}
