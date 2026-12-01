import { useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, KeyRound, Table2 } from 'lucide-react'
import { useStudent } from '../state/StudentContext'

export default function LoginScreen({ onEntered }: { onEntered: () => void }) {
  const { identify, mode } = useStudent()
  const [name, setName] = useState('')
  const [turma, setTurma] = useState('')
  const [other, setOther] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const n = name.trim().replace(/\s+/g, ' ')
    if (n.split(' ').length < 2 || n.length < 5) return setError('Informe o nome completo (nome e sobrenome).')
    if (!turma.trim()) return setError('Informe a turma.')
    if (other && code.replace(/[^A-Za-z0-9]/g, '').length < 10) {
      return setError('Informe o código de continuidade completo (10 caracteres).')
    }
    setBusy(true)
    try {
      await identify(n, turma.trim(), other ? code.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : undefined)
      onEntered()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-surface p-4">
      {/* Grade sutil de planilha ao fundo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'linear-gradient(to right, #dce5df 1px, transparent 1px), linear-gradient(to bottom, #dce5df 1px, transparent 1px)',
          backgroundSize: '96px 36px',
        }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex h-8 border-b border-line bg-[#eef3ef]/90">
        <div className="w-10 shrink-0 border-r border-line" />
        {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].map((col) => (
          <div
            key={col}
            className="flex w-24 shrink-0 items-center justify-center border-r border-line font-mono text-xs font-medium text-muted"
          >
            {col}
          </div>
        ))}
      </div>

      {/* Janela central de entrada */}
      <form
        onSubmit={submit}
        noValidate
        className="modal-in relative z-10 w-full max-w-[410px] overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
      >
        <div className="bg-brand-dark px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Table2 size={21} aria-hidden />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">Laboratório de Funções – Calc</h1>
              <p className="text-xs text-white/75">Engenharia de Pesca · Informática</p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <h2 className="text-base font-bold text-ink">Identificação</h2>
          <p className="mt-0.5 text-xs text-muted">Informe seu nome e turma para abrir a planilha interativa.</p>

          <label htmlFor="nome" className="mt-4 block text-xs font-semibold text-ink">
            Nome completo
          </label>
          <input
            id="nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            required
            placeholder="Ex.: Maria da Silva Santos"
            className="mt-1 h-11 w-full rounded-lg border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none"
          />

          <label htmlFor="turma" className="mt-3.5 block text-xs font-semibold text-ink">
            Turma
          </label>
          <input
            id="turma"
            value={turma}
            onChange={(e) => setTurma(e.target.value)}
            autoComplete="off"
            required
            placeholder="Ex.: 2026.2 – Turma A"
            className="mt-1 h-11 w-full rounded-lg border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/60 focus:border-brand focus:outline-none"
          />

          {mode === 'supabase' && (
            <div className="mt-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={other}
                  onChange={(e) => setOther(e.target.checked)}
                  className="h-4 w-4 accent-[#16834A]"
                />
                Já iniciei em outro dispositivo
              </label>
              {other && (
                <div className="mt-2">
                  <label htmlFor="codigo" className="block text-xs font-semibold text-ink">
                    Código de continuidade
                  </label>
                  <div className="relative mt-1">
                    <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                    <input
                      id="codigo"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      autoComplete="off"
                      placeholder="XXXXX-XXXXX"
                      className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 font-mono text-sm uppercase tracking-wider focus:border-brand focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="mt-3.5 flex items-start gap-2 rounded-lg bg-danger-light px-3 py-2 text-xs font-medium text-danger" role="alert">
              <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark disabled:opacity-50"
          >
            {busy ? 'Abrindo planilha…' : other ? 'Continuar laboratório' : 'Iniciar laboratório'}
            <ArrowRight size={16} aria-hidden />
          </button>

          <p className="mt-3 text-center text-[11px] text-muted">
            Seu progresso fica salvo automaticamente para continuar de onde parou.
          </p>
        </div>
      </form>
    </div>
  )
}
