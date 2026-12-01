import { ArrowRight, Layers, MessageSquareText, MousePointerClick, Table2, X } from 'lucide-react'

interface Props {
  studentName: string
  onClose: () => void
}

export default function WelcomeModal({ studentName, onClose }: Props) {
  const firstName = studentName.split(' ')[0]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18241d]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="modal-in w-full max-w-md overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-brand-dark px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
              <Table2 size={18} aria-hidden />
            </span>
            <div>
              <h2 id="welcome-title" className="text-base font-bold leading-tight">
                Olá, {firstName}!
              </h2>
              <p className="text-xs text-white/75">Simulador interativo do LibreOffice Calc</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar explicação"
            className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="space-y-3.5 p-5">
          <p className="text-sm text-ink">
            Logo atrás está a sua planilha de prática. Você vai aprender as 6 funções executando direto nas células:
          </p>

          <ul className="space-y-2.5">
            <li className="flex items-start gap-3 rounded-xl bg-surface p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                <MessageSquareText size={16} aria-hidden />
              </span>
              <div className="text-xs leading-relaxed sm:text-sm">
                <strong className="text-ink">Mensagens dentro da planilha</strong>
                <p className="text-muted">Balões guiam cada clique e mostram como montar e ler cada fórmula.</p>
              </div>
            </li>

            <li className="flex items-start gap-3 rounded-xl bg-surface p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                <MousePointerClick size={16} aria-hidden />
              </span>
              <div className="text-xs leading-relaxed sm:text-sm">
                <strong className="text-ink">Funciona no PC, tablet e celular</strong>
                <p className="text-muted">Arraste nas células, toque no início e no fim ou toque na letra da coluna.</p>
              </div>
            </li>

            <li className="flex items-start gap-3 rounded-xl bg-surface p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                <Layers size={16} aria-hidden />
              </span>
              <div className="text-xs leading-relaxed sm:text-sm">
                <strong className="text-ink">6 abas no rodapé</strong>
                <p className="text-muted">Conclua o Guiado e o Desafio das 6 funções para emitir o comprovante.</p>
              </div>
            </li>
          </ul>

          <button
            type="button"
            onClick={onClose}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
          >
            Começar na planilha <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}
