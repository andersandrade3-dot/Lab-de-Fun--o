import { ArrowLeft, Check, Download, Printer, Table2 } from 'lucide-react'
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

export default function Receipt() {
  const { record } = useStudent()
  if (!record || !record.receiptCode || !record.completedAt) return null

  const savePdf = () => {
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
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <a href={href.done} className="btn">
          <ArrowLeft size={15} aria-hidden /> Voltar
        </a>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => window.print()}>
            <Printer size={15} aria-hidden /> Imprimir
          </button>
          <button type="button" className="btn btn-primary" onClick={savePdf}>
            <Download size={15} aria-hidden /> Salvar em PDF
          </button>
        </div>
      </div>
      <p className="no-print mb-3 text-sm text-muted">
        Para salvar em PDF, escolha “Salvar como PDF” como destino na janela de impressão.
      </p>

      <article id="receipt" className="receipt-sheet relative mx-auto flex w-full flex-col overflow-hidden" aria-label="Comprovante de conclusão">
        <div className="h-3 bg-brand" />
        <div className="flex flex-1 flex-col px-6 py-6 sm:px-12 sm:py-8">
          <header className="flex items-center justify-between gap-4 border-b border-line pb-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-brand text-white">
                <Table2 size={24} aria-hidden />
              </span>
              <div className="leading-tight">
                <div className="text-sm font-semibold text-brand-dark">Laboratório de Funções – Calc</div>
                <div className="text-xs text-muted">Engenharia de Pesca · Informática</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs uppercase tracking-wide text-muted">Código do comprovante</div>
              <div className="font-mono text-base font-semibold text-brand-dark">{record.receiptCode}</div>
            </div>
          </header>

          <div className="mt-6 text-center">
            <h1 className="text-2xl font-bold tracking-[0.12em] text-brand-dark sm:text-3xl">COMPROVANTE DE CONCLUSÃO</h1>
            <p className="mt-1 text-sm text-muted">Laboratório de Funções – Calc</p>
          </div>

          <div className="mt-6 text-center">
            <p className="text-sm text-muted">Certificamos que:</p>
            <p className="mt-2 border-b-2 border-brand pb-2 text-3xl font-semibold tracking-tight sm:text-4xl">{record.name}</p>
            <p className="mt-2 text-base">
              Turma: <strong>{record.className}</strong>
            </p>
          </div>

          <p className="mx-auto mt-5 max-w-2xl text-center text-sm leading-relaxed">
            Concluiu todas as seis etapas do Laboratório de Funções do Calc, contemplando:
          </p>
          <ul className="mx-auto mt-3 grid w-full max-w-xl grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
            {MODULE_LIST.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                  <Check size={12} aria-hidden />
                </span>
                Função <span className="font-mono font-semibold">{m.name}</span>.
              </li>
            ))}
          </ul>

          <div className="mt-6 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-3">
            <div>
              <div className="text-xs uppercase tracking-wide text-muted">Carga horária sugerida</div>
              <div className="mt-0.5 font-medium">2 horas de atividades práticas</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-muted">Data de conclusão</div>
              <div className="mt-0.5 font-medium">{longDate(record.completedAt)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-muted">Professor responsável</div>
              <div className="mt-0.5 font-medium">Professor Anderson Andrade</div>
            </div>
          </div>

          <p className="mt-auto pt-5 text-center text-xs text-muted">
            Este documento é um comprovante de realização das atividades do laboratório. Não possui validade de certificação profissional.
          </p>
        </div>
        <div className="h-3 bg-brand-dark" />
      </article>
    </main>
  )
}
