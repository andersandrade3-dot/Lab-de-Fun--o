import { useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Check, KeyRound } from 'lucide-react'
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
    if (other && code.replace(/[^A-Za-z0-9]/g, '').length < 10) {
      return setError('Informe o código de continuidade completo (10 caracteres).')
    }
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
    <main className="mx-auto grid min-h-[calc(100vh-105px)] max-w-5xl items-center gap-8 px-4 py-8 md:grid-cols-[1.15fr_1fr] md:py-12">
      <section className="fade-in space-y-5">
        <div>
          <span className="inline-block rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand-dark">
            Informática · Engenharia de Pesca
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Laboratório de Funções – Calc
          </h1>
          <p className="mt-2 max-w-md text-sm text-muted sm:text-base">
            Pratique selecionando células, montando fórmulas e vendo o resultado na hora.
          </p>
        </div>

        {/* Mini-planilha ilustrativa (visual de software real, zero texto excessivo) */}
        <div className="calc-window hidden overflow-hidden sm:block" aria-hidden>
          <div className="flex items-center gap-2 border-b border-line bg-[#FAFBF9] px-3 py-2 font-mono text-xs">
            <span className="rounded border border-line bg-white px-2 py-0.5 font-semibold text-ink">C2</span>
            <span className="italic text-muted">fx</span>
            <span className="text-brand-dark">=SOMASE(A2:A4;&quot;A&quot;;B2:B4)</span>
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#F2F6F3] font-mono text-muted">
                <th className="w-8 border-b border-r border-line py-1.5" />
                <th className="border-b border-r border-line py-1.5">A</th>
                <th className="border-b border-r border-line py-1.5">B</th>
                <th className="border-b border-line py-1.5">C</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[#F8FAF9] font-semibold">
                <td className="border-b border-r border-line py-1.5 text-center font-mono text-muted">1</td>
                <td className="border-b border-r border-line px-2.5 py-1.5">Viveiro</td>
                <td className="border-b border-r border-line px-2.5 py-1.5">Ração (kg)</td>
                <td className="border-b border-line px-2.5 py-1.5">Total A</td>
              </tr>
              <tr className="bg-brand-light/70">
                <td className="border-b border-r border-line bg-brand py-1.5 text-center font-mono text-white">
                  <span className="inline-flex items-center gap-0.5"><Check size={10} />2</span>
                </td>
                <td className="border-b border-r border-line px-2.5 py-1.5 font-medium">A</td>
                <td className="border-b border-r border-line px-2.5 py-1.5 text-right font-mono">15</td>
                <td className="border-b border-line bg-white px-2.5 py-1.5 text-right font-mono font-bold text-brand-dark">33 kg</td>
              </tr>
              <tr className="text-muted/70">
                <td className="border-b border-r border-line bg-[#F2F6F3] py-1.5 text-center font-mono">3</td>
                <td className="border-b border-r border-line px-2.5 py-1.5">B</td>
                <td className="border-b border-r border-line px-2.5 py-1.5 text-right font-mono">20</td>
                <td className="border-b border-line px-2.5 py-1.5" />
              </tr>
              <tr className="bg-brand-light/70">
                <td className="border-r border-line bg-brand py-1.5 text-center font-mono text-white">
                  <span className="inline-flex items-center gap-0.5"><Check size={10} />4</span>
                </td>
                <td className="border-r border-line px-2.5 py-1.5 font-medium">A</td>
                <td className="border-r border-line px-2.5 py-1.5 text-right font-mono">18</td>
                <td className="bg-white px-2.5 py-1.5" />
              </tr>
            </tbody>
          </table>
        </div>

        <ul className="flex flex-wrap gap-1.5" aria-label="Funções estudadas">
          {MODULE_LIST.map((m) => (
            <li
              key={m.id}
              className="rounded-lg border border-line bg-white px-2.5 py-1 font-mono text-xs font-semibold text-brand-dark"
            >
              ={m.name}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className="panel fade-in p-6 sm:p-7" noValidate>
        <h2 className="text-lg font-bold tracking-tight">Identificação</h2>
        <p className="mt-1 text-xs text-muted sm:text-sm">Seu progresso é salvo automaticamente.</p>

        <label htmlFor="nome" className="mt-5 block text-xs font-semibold uppercase tracking-wide text-muted">
          Nome completo
        </label>
        <input
          id="nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          required
          placeholder="Seu nome e sobrenome"
          className="mt-1.5 h-11 w-full rounded-lg border border-line bg-white px-3.5 text-sm focus:border-brand focus:outline-none"
        />

        <label htmlFor="turma" className="mt-4 block text-xs font-semibold uppercase tracking-wide text-muted">
          Turma
        </label>
        <input
          id="turma"
          value={turma}
          onChange={(e) => setTurma(e.target.value)}
          autoComplete="off"
          required
          placeholder="Ex.: 2026.2 – Turma A"
          className="mt-1.5 h-11 w-full rounded-lg border border-line bg-white px-3.5 text-sm focus:border-brand focus:outline-none"
        />

        {mode === 'supabase' && (
          <div className="mt-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={other}
                onChange={(e) => setOther(e.target.checked)}
                className="h-4 w-4 accent-[#16834A]"
              />
              Já iniciei em outro dispositivo
            </label>
            {other && (
              <div className="fade-in mt-2">
                <label htmlFor="codigo" className="block text-xs font-semibold uppercase tracking-wide text-muted">
                  Código de continuidade
                </label>
                <div className="relative mt-1.5">
                  <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                  <input
                    id="codigo"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    autoComplete="off"
                    placeholder="XXXXX-XXXXX"
                    className="h-11 w-full rounded-lg border border-line bg-white pl-9 pr-3 font-mono text-sm uppercase tracking-wider focus:border-brand focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="mt-4 flex gap-2 rounded-lg bg-danger-light px-3 py-2 text-xs font-medium text-danger sm:text-sm" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /> {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn btn-primary mt-5 h-11 w-full">
          {busy ? 'Iniciando…' : other ? 'Continuar laboratório' : 'Iniciar laboratório'}{' '}
          <ArrowRight size={16} aria-hidden />
        </button>
      </form>
    </main>
  )
}
