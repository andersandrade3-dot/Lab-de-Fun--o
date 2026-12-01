import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Download, Loader2, Printer, Table2 } from 'lucide-react'
import { MODULE_LIST } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { href } from '../router'

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export default function CompletionReceipt() {
  const { record, issueReceipt } = useStudent()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!record) return null

  const savePdf = () => {
    if (!record.receiptCode) return
    const old = document.title
    document.title = `Comprovante-${slug(record.name)}-${record.receiptCode}`
    const restore = () => {
      document.title = old
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  return (
    <div className="min-h-dvh bg-surface">
      {/* Barra superior (oculta na impressão) */}
      <header className="no-print flex h-12 items-center justify-between bg-brand-dark px-4 text-white">
        <a
          href={href.sheet('se', 'guiado')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/12 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
        >
          <ArrowLeft size={14} aria-hidden /> Voltar à planilha
        </a>
        {record.receiptCode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/12 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
            >
              <Printer size={14} aria-hidden /> Imprimir
            </button>
            <button
              type="button"
              onClick={savePdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light"
            >
              <Download size={14} aria-hidden /> Salvar em PDF
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6">
        {!record.receiptCode ? (
          <div className="mx-auto max-w-md rounded-2xl border border-line bg-white p-8 text-center">
            {busy ? (
              <div className="flex flex-col items-center gap-3 text-sm text-muted">
                <Loader2 size={24} className="animate-spin text-brand" aria-hidden />
                Gerando seu comprovante…
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm font-medium text-danger" role="alert">
                  {error || 'Comprovante indisponível.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setError('')
                    setBusy(true)
                    issueReceipt()
                      .catch((e) => setError(e instanceof Error ? e.message : 'Falha ao gerar comprovante.'))
                      .finally(() => setBusy(false))
                  }}
                  className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark"
                >
                  Tentar novamente
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="no-print mb-3 text-center text-xs text-muted">
              Para salvar em PDF, clique em “Salvar em PDF” e escolha “Salvar como PDF” na janela de impressão.
            </p>

            <article
              id="receipt"
              aria-label="Comprovante de conclusão"
              className="receipt-sheet relative mx-auto flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
            >
              <div className="h-3 bg-brand" />
              <div className="flex flex-1 flex-col px-6 py-6 sm:px-12 sm:py-9">
                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
                      <Table2 size={22} aria-hidden />
                    </span>
                    <div className="leading-tight">
                      <div className="text-sm font-bold text-brand-dark">Laboratório de Funções – Calc</div>
                      <div className="text-xs text-muted">Engenharia de Pesca · Informática</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Código do comprovante</div>
                    <div className="font-mono text-base font-bold text-brand-dark">{record.receiptCode}</div>
                  </div>
                </header>

                <div className="mt-6 text-center">
                  <h1 className="text-2xl font-bold tracking-[0.12em] text-brand-dark sm:text-3xl">
                    COMPROVANTE DE CONCLUSÃO
                  </h1>
                  <p className="mt-1 text-sm text-muted">Laboratório de Funções – Calc</p>
                </div>

                <div className="mt-6 text-center">
                  <p className="text-sm text-muted">Certificamos que:</p>
                  <p className="mt-2 border-b-2 border-brand pb-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                    {record.name}
                  </p>
                  <p className="mt-2 text-base">
                    Turma: <strong>{record.className}</strong>
                  </p>
                </div>

                <p className="mx-auto mt-5 max-w-2xl text-center text-sm">
                  Concluiu todas as seis etapas do Laboratório de Funções do Calc, contemplando:
                </p>

                <ul className="mx-auto mt-3 grid w-full max-w-xl grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
                  {MODULE_LIST.map((m) => (
                    <li key={m.id} className="flex items-center gap-2 text-sm">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                        <Check size={12} aria-hidden />
                      </span>
                      Função <span className="font-mono font-bold">{m.name}</span>.
                    </li>
                  ))}
                </ul>

                <div className="mt-6 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Carga horária sugerida</div>
                    <div className="mt-0.5 font-semibold">2 horas de atividades práticas</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Data de conclusão</div>
                    <div className="mt-0.5 font-semibold">{longDate(record.completedAt ?? new Date().toISOString())}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Professor responsável</div>
                    <div className="mt-0.5 font-semibold">Professor Anderson Andrade</div>
                  </div>
                </div>

                <p className="mt-auto pt-5 text-center text-xs text-muted">
                  Este documento é um comprovante de realização das atividades do laboratório. Não possui validade de certificação profissional.
                </p>
              </div>
              <div className="h-3 bg-brand-dark" />
            </article>
          </>
        )}
      </main>
    </div>
  )
}
