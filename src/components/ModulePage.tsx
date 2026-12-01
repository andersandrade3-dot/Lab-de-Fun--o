import { useEffect } from 'react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronRight, Circle, FlaskConical, Lightbulb, ListChecks, Pencil, BookOpen, Code2, Fish } from 'lucide-react'
import { MODULES, MODULE_ORDER, type ModuleDef, type ModuleId } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, canConclude, type TaskProgress } from '../storage/types'
import { go, href, TABS, type Tab } from '../router'
import { TINTS } from './Spreadsheet'
import Lab, { type VerifyEvent } from './Lab'

const TAB_META: Record<Tab, { label: string; icon: typeof BookOpen }> = {
  explicacao: { label: 'Explicação', icon: BookOpen },
  sintaxe: { label: 'Sintaxe', icon: Code2 },
  demonstracao: { label: 'Demonstração', icon: FlaskConical },
  pratica: { label: 'Prática orientada', icon: Pencil },
}

export default function ModulePage({ id, tab }: { id: ModuleId; tab: Tab }) {
  const { record, update } = useStudent()
  const mod = MODULES[id]
  const mp = record?.modules[id]

  useEffect(() => {
    if (!mp) return
    if (tab === 'explicacao' && !mp.viewedExplanation) {
      update((r) => ({ ...r, modules: { ...r.modules, [id]: { ...r.modules[id], viewedExplanation: true } } }))
    }
    if (tab === 'sintaxe' && !mp.viewedSyntax) {
      update((r) => ({ ...r, modules: { ...r.modules, [id]: { ...r.modules[id], viewedSyntax: true } } }))
    }
  }, [tab, id, mp, update])

  if (!record || !mp) return null

  const done: Record<Tab, boolean> = {
    explicacao: mp.viewedExplanation,
    sintaxe: mp.viewedSyntax,
    demonstracao: mp.demo.done,
    pratica: mp.practice.done,
  }
  const tabIdx = TABS.indexOf(tab)
  const prevTab = TABS[tabIdx - 1]
  const nextTab = TABS[tabIdx + 1]
  const nextModId = MODULE_ORDER[MODULE_ORDER.indexOf(id) + 1]

  const handleVerified = (kind: 'demo' | 'practice') => (e: VerifyEvent) => {
    update((r) => {
      const m = r.modules[id]
      const t: TaskProgress = m[kind]
      const next: TaskProgress = e.ok
        ? { formula: e.formula, target: e.target, done: true, result: e.result, attempts: t.attempts + 1 }
        : t.done
          ? { ...t, attempts: t.attempts + 1 }
          : { ...t, formula: e.formula, target: e.target, attempts: t.attempts + 1 }
      return { ...r, modules: { ...r.modules, [id]: { ...m, [kind]: next } } }
    })
  }

  const conclude = () => {
    update((r) => {
      const now = new Date().toISOString()
      const next = { ...r, modules: { ...r.modules, [id]: { ...r.modules[id], completed: true, completedAt: r.modules[id].completedAt ?? now } } }
      return allComplete(next) ? { ...next, completedAt: next.completedAt ?? now } : next
    })
    const willBeAll = MODULE_ORDER.every((m) => m === id || record.modules[m].completed)
    if (willBeAll) go(href.done)
  }

  const checklist = [
    { ok: mp.viewedExplanation && mp.viewedSyntax, label: 'Ler a explicação e a sintaxe' },
    { ok: mp.demo.done, label: 'Construir a fórmula da demonstração' },
    { ok: mp.demo.done && !!mp.demo.result, label: 'Obter o resultado correto' },
    { ok: mp.practice.done, label: 'Concluir a prática orientada' },
  ]
  const ready = canConclude(mp)

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <nav className="flex items-center gap-1 text-sm text-muted" aria-label="Você está em">
        <a href={href.home} className="hover:text-ink hover:underline">Painel</a>
        <ChevronRight size={14} aria-hidden />
        <span className="font-medium text-ink">Etapa {mod.step}: {mod.name}</span>
        {mp.completed && (
          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-light px-2 py-0.5 text-xs font-medium text-brand-dark">
            <Check size={12} aria-hidden /> Concluída
          </span>
        )}
      </nav>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-mono text-2xl font-semibold text-brand-dark">{mod.name}</h1>
        <p className="max-w-xl text-sm text-muted">{mod.description}</p>
      </div>

      <div className="mt-4 overflow-x-auto border-b border-line" role="tablist" aria-label="Áreas da atividade">
        <div className="flex min-w-max">
          {TABS.map((t, i) => {
            const M = TAB_META[t]
            const active = t === tab
            return (
              <a
                key={t}
                role="tab"
                aria-selected={active}
                href={href.module(id, t)}
                className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
                  active ? 'border-brand text-brand-dark' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className="text-xs text-muted">{String.fromCharCode(65 + i)}</span>
                <M.icon size={15} aria-hidden />
                {M.label}
                {done[t] ? <CheckCircle2 size={14} className="text-brand" aria-label="concluído" /> : <Circle size={14} className="text-line" aria-hidden />}
              </a>
            )
          })}
        </div>
      </div>

      <div className="fade-in mt-5" key={tab}>
        {tab === 'explicacao' && <Explanation mod={mod} />}
        {tab === 'sintaxe' && <Syntax mod={mod} />}
        {tab === 'demonstracao' && <Lab key={id + '-demo'} mod={mod} kind="demo" progress={mp.demo} onVerified={handleVerified('demo')} />}
        {tab === 'pratica' && <Lab key={id + '-practice'} mod={mod} kind="practice" progress={mp.practice} onVerified={handleVerified('practice')} />}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <a href={href.home} className="btn">
            <ArrowLeft size={15} aria-hidden /> Voltar ao painel
          </a>
          {prevTab && (
            <a href={href.module(id, prevTab)} className="btn">
              {TAB_META[prevTab].label}
            </a>
          )}
        </div>
        {nextTab && (
          <a href={href.module(id, nextTab)} className="btn btn-primary">
            {TAB_META[nextTab].label} <ArrowRight size={15} aria-hidden />
          </a>
        )}
      </div>

      <section className="card mt-6 p-4" aria-label="Conclusão da atividade">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ListChecks size={16} aria-hidden /> Para concluir esta atividade
            </h2>
            <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {checklist.map((c) => (
                <li key={c.label} className={`flex items-center gap-2 text-sm ${c.ok ? '' : 'text-muted'}`}>
                  {c.ok ? <CheckCircle2 size={15} className="text-brand" aria-hidden /> : <Circle size={15} aria-hidden />}
                  {c.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            {mp.completed ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-dark">
                  <CheckCircle2 size={16} aria-hidden /> Atividade concluída
                </span>
                {nextModId ? (
                  <a href={href.module(nextModId)} className="btn btn-primary">
                    Próxima função: {MODULES[nextModId].name} <ArrowRight size={15} aria-hidden />
                  </a>
                ) : (
                  <a href={allComplete(record) ? href.done : href.home} className="btn btn-primary">
                    {allComplete(record) ? 'Ver conclusão' : 'Voltar ao painel'} <ArrowRight size={15} aria-hidden />
                  </a>
                )}
              </>
            ) : (
              <button type="button" className="btn btn-primary" disabled={!ready} onClick={conclude}>
                <Check size={15} aria-hidden /> Concluir atividade
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}

function Explanation({ mod }: { mod: ModuleDef }) {
  const e = mod.explain
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="card p-5 lg:col-span-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Para que serve</h2>
        <p className="mt-1.5 text-lg leading-relaxed">{e.purpose}</p>
        <p className="mt-3 flex gap-2 rounded-md bg-brand-light px-3 py-2 text-sm text-brand-dark">
          <Lightbulb size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            <strong>Objetivo de aprendizagem:</strong> {mod.objective}
          </span>
        </p>
      </section>
      <section className="card p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Quando utilizar</h2>
        <ul className="mt-2 space-y-2 text-sm leading-relaxed">
          {e.when.map((w) => (
            <li key={w} className="flex gap-2">
              <Check size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden /> {w}
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-5">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          <Fish size={14} aria-hidden /> Na Engenharia de Pesca
        </h2>
        <ul className="mt-2 space-y-2 text-sm leading-relaxed">
          {e.fishery.map((w) => (
            <li key={w} className="flex gap-2">
              <Check size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden /> {w}
            </li>
          ))}
        </ul>
      </section>
      <section className="card p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Como interpretar o resultado</h2>
        <p className="mt-2 text-sm leading-relaxed">{e.interpret}</p>
      </section>
    </div>
  )
}

function Syntax({ mod }: { mod: ModuleDef }) {
  const s = mod.syntax
  const fnName = mod.name
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <section className="card p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Estrutura da fórmula</h2>
          <p className="mt-3 overflow-x-auto rounded-md bg-ink px-4 py-4 font-mono text-sm leading-loose text-white">
            <span className="text-white/70">={fnName}(</span>
            {s.args.map((a, i) => (
              <span key={a.name}>
                <span className="rounded px-1.5 py-0.5 font-medium" style={{ background: TINTS[i % TINTS.length] }}>
                  {a.name}
                </span>
                {i < s.args.length - 1 && <span className="text-white/70">; </span>}
              </span>
            ))}
            <span className="text-white/70">)</span>
          </p>
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Exemplo preenchido</h3>
          <p className="mt-2 overflow-x-auto rounded-md border border-line bg-surface px-4 py-3 font-mono text-sm leading-loose">
            <span className="text-muted">={fnName}(</span>
            {s.args.map((a, i) => (
              <span key={a.name}>
                <span className="rounded px-1.5 py-0.5 font-medium" style={{ background: `${TINTS[i % TINTS.length]}22`, color: TINTS[i % TINTS.length] }}>
                  {a.example}
                </span>
                {i < s.args.length - 1 && <span className="text-muted">; </span>}
              </span>
            ))}
            <span className="text-muted">)</span>
          </p>
          {s.callout && (
            <div className="mt-4 rounded-md border border-[#f0d9a8] bg-warn-light px-4 py-3 text-sm">
              <strong>{s.callout.title}.</strong> {s.callout.text}
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Argumentos</h2>
          <dl className="mt-3 space-y-3">
            {s.args.map((a, i) => (
              <div key={a.name} className="flex gap-3">
                <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: TINTS[i % TINTS.length] }} aria-hidden />
                <div>
                  <dt className="font-mono text-sm font-semibold">{a.name}</dt>
                  <dd className="text-sm text-muted">{a.desc}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <div className="space-y-4">
        <section className="card p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Regras importantes</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed">
            {s.notes.map((n) => (
              <li key={n} className="flex gap-2">
                <Check size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden /> {n}
              </li>
            ))}
          </ul>
        </section>
        {s.operators && (
          <section className="card p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Operadores de comparação</h2>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-1.5 font-medium">Operador</th>
                  <th className="py-1.5 font-medium">Significado</th>
                  <th className="py-1.5 font-medium">Exemplo</th>
                </tr>
              </thead>
              <tbody>
                {s.operators.map((o) => (
                  <tr key={o.op} className="border-b border-line last:border-0">
                    <td className="py-1.5 font-mono font-semibold">{o.op}</td>
                    <td className="py-1.5">{o.meaning}</td>
                    <td className="py-1.5 font-mono text-xs">{o.example}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </div>
  )
}
