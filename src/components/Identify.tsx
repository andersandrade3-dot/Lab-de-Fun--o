import { useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, KeyRound, Table2 } from 'lucide-react'
import { useStudent } from '../state/StudentContext'
import { MODULE_LIST } from '../content/modules'
import { go, href } from '../router'

export default function Identify() {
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
    if (other && code.replace(/[^A-Za-z0-9]/g, '').length < 10) return setError('Informe o código de continuidade completo (10 caracteres).')
    setBusy(true)
    try {
      await identify(n, turma.trim(), other ? code.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : undefined)
      go(href.home)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-57px)] max-w-5xl items-center gap-8 px-4 py-10 md:grid-cols-[1.1fr_1fr]">
      <section className="fade-in">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand text-white">
          <Table2 size={24} aria-hidden />
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Laboratório de Funções – Calc</h1>
        <p className="mt-2 max-w-md text-base text-muted">
          Pratique, em pequenas planilhas, as seis funções que você usará na análise da base de dados de produção aquícola no LibreOffice Calc.
        </p>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Funções estudadas">
          {MODULE_LIST.map((m) => (
            <li key={m.id} className="rounded-md border border-line bg-white px-2.5 py-1 font-mono text-xs font-medium text-brand-dark">
              {m.name}
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-muted">Duração sugerida: 2 horas de atividades práticas.</p>
      </section>

      <form onSubmit={submit} className="card fade-in p-6" noValidate>
        <h2 className="text-lg font-semibold">Identificação</h2>
        <p className="mt-1 text-sm text-muted">Seu progresso fica salvo e você poderá continuar de onde parou.</p>

        <label htmlFor="nome" className="mt-5 block text-sm font-medium">
          Nome completo
        </label>
        <input
          id="nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          required
          className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
        />

        <label htmlFor="turma" className="mt-4 block text-sm font-medium">
          Turma
        </label>
        <input
          id="turma"
          value={turma}
          onChange={(e) => setTurma(e.target.value)}
          autoComplete="off"
          required
          placeholder="Exemplo: 2026.2 – Turma A"
          className="mt-1 w-full rounded-md border border-line bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
        />

        {mode === 'supabase' && (
          <div className="mt-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={other} onChange={(e) => setOther(e.target.checked)} className="h-4 w-4 accent-[#16834A]" />
              Já iniciei em outro computador
            </label>
            {other && (
              <div className="fade-in mt-2">
                <label htmlFor="codigo" className="block text-sm font-medium">
                  Código de continuidade
                </label>
                <div className="relative mt-1">
                  <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    id="codigo"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    autoComplete="off"
                    placeholder="XXXXX-XXXXX"
                    className="w-full rounded-md border border-line bg-white py-2 pl-9 pr-3 font-mono text-sm uppercase tracking-wider focus:border-brand focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-xs text-muted">O código aparece no menu com o seu nome, no canto superior direito.</p>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="mt-4 flex gap-2 rounded-md bg-danger-light px-3 py-2 text-sm text-danger" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /> {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn btn-primary mt-5 w-full py-2.5">
          {busy ? 'Iniciando…' : other ? 'Continuar laboratório' : 'Iniciar laboratório'} <ArrowRight size={16} aria-hidden />
        </button>
        <p className="mt-3 text-xs text-muted">
          {mode === 'supabase'
            ? 'Apenas nome e turma são solicitados. O progresso é salvo online.'
            : 'Apenas nome e turma são solicitados. O progresso é salvo neste navegador. Se usar outro computador, o progresso não será levado junto.'}
        </p>
      </form>
    </main>
  )
}
