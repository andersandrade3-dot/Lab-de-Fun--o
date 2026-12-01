import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react'
import { MODULE_LIST } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { href } from '../router'

export default function Completion() {
  const { record, issueReceipt } = useStudent()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const has = !!record?.receiptCode

  useEffect(() => {
    if (!record || record.receiptCode) return
    let cancelled = false
    setBusy(true)
    issueReceipt()
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Não foi possível gerar o comprovante.'))
      .finally(() => !cancelled && setBusy(false))
    return () => {
      cancelled = true
    }
    // emite uma única vez ao abrir a tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!record) return null
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="card fade-in p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-brand">
          <CheckCircle2 size={28} aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Laboratório concluído</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted">
          {record.name}, você realizou as atividades das seis funções. Na análise da base de dados no LibreOffice Calc, você usará as mesmas fórmulas
          com intervalos maiores.
        </p>

        <ul className="mx-auto mt-6 grid max-w-md gap-2 text-left sm:grid-cols-2">
          {MODULE_LIST.map((m) => (
            <li key={m.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
              <CheckCircle2 size={15} className="text-brand" aria-hidden />
              <a href={href.module(m.id)} className="font-mono font-medium hover:underline">
                {m.name}
              </a>
            </li>
          ))}
        </ul>

        {error && (
          <p className="mx-auto mt-5 max-w-md rounded-md bg-danger-light px-3 py-2 text-sm text-danger" role="alert">
            {error}
          </p>
        )}

        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <a href={href.home} className="btn">
            Voltar ao painel
          </a>
          {has ? (
            <a href={href.receipt} className="btn btn-primary">
              Ver comprovante <ArrowRight size={15} aria-hidden />
            </a>
          ) : (
            <button type="button" className="btn btn-primary" disabled>
              {busy ? (
                <>
                  <Loader2 size={15} className="animate-spin" aria-hidden /> Gerando comprovante…
                </>
              ) : (
                'Comprovante indisponível'
              )}
            </button>
          )}
        </div>
        {error && (
          <button
            type="button"
            className="btn mt-3"
            onClick={() => {
              setError('')
              setBusy(true)
              issueReceipt()
                .catch((e) => setError(e instanceof Error ? e.message : 'Não foi possível gerar o comprovante.'))
                .finally(() => setBusy(false))
            }}
          >
            Tentar novamente
          </button>
        )}
      </div>
    </main>
  )
}
