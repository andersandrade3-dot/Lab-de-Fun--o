import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronUp, Fish, Info, Sparkles } from 'lucide-react'
import { MODULES, MODULE_ORDER, type ModuleId } from '../content/modules'
import { useStudent } from '../state/StudentContext'
import { allComplete, canConclude, type TaskProgress } from '../storage/types'
import { go, href, type Stage } from '../router'
import { TINTS } from './Spreadsheet'
import Lab, { type VerifyEvent } from './Lab'

export default function ModulePage({
  id,
  stage,
  openGuide,
}: {
  id: ModuleId
  stage: Stage
  openGuide?: boolean
}) {
  const { record, update } = useStudent()
  const mod = MODULES[id]
  const mp = record?.modules[id]
  const [guideOpen, setGuideOpen] = useState(Boolean(openGuide))
  const [activeArg, setActiveArg] = useState<number>(0)

  // Explicação concisa e sintaxe interativa já ficam visíveis na entrada do módulo
  useEffect(() => {
    if (!mp) return
    if (!mp.viewedExplanation || !mp.viewedSyntax) {
      update((r) => ({
        ...r,
        modules: {
          ...r.modules,
          [id]: { ...r.modules[id], viewedExplanation: true, viewedSyntax: true },
        },
      }))
    }
  }, [id, mp, update])

  useEffect(() => {
    if (openGuide) setGuideOpen(true)
  }, [openGuide])

  if (!record || !mp) return null

  const nextModId = MODULE_ORDER[MODULE_ORDER.indexOf(id) + 1]
  const ready = canConclude(mp)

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
      const next = {
        ...r,
        modules: {
          ...r.modules,
          [id]: { ...r.modules[id], completed: true, completedAt: r.modules[id].completedAt ?? now },
        },
      }
      return allComplete(next) ? { ...next, completedAt: next.completedAt ?? now } : next
    })
    const willBeAll = MODULE_ORDER.every((m) => m === id || record.modules[m].completed)
    if (willBeAll) go(href.done)
    else if (nextModId) go(href.module(nextModId))
  }

  const curArg = mod.syntax.args[Math.min(activeArg, mod.syntax.args.length - 1)]

  const nextAction =
    stage === 'demonstracao'
      ? { label: 'Ir para o Desafio', onClick: () => go(href.module(id, 'pratica')) }
      : mp.completed
        ? nextModId
          ? { label: `Próxima: ${MODULES[nextModId].name}`, onClick: () => go(href.module(nextModId)) }
          : { label: allComplete(record) ? 'Ver conclusão' : 'Voltar ao painel', onClick: () => go(allComplete(record) ? href.done : href.home) }
        : ready
          ? { label: 'Concluir atividade', onClick: conclude }
          : { label: 'Fazer o Guiado antes', onClick: () => go(href.module(id, 'demonstracao')) }

  return (
    <main className="mx-auto max-w-5xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Barra superior compacta do módulo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <a href={href.home} className="btn h-9 px-2.5 text-xs sm:text-sm">
            <ArrowLeft size={15} aria-hidden />
            <span className="hidden sm:inline">Painel</span>
          </a>
          <span className="font-mono text-xs font-semibold text-muted">
            {String(mod.step).padStart(2, '0')}/06
          </span>
          <h1 className="font-mono text-xl font-bold tracking-tight text-brand-dark sm:text-2xl">
            ={mod.name}
          </h1>
          {mp.completed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-light px-2.5 py-0.5 text-xs font-semibold text-brand-dark">
              <Check size={12} aria-hidden /> Concluída
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Troca entre 1. Guiado e 2. Desafio */}
          <div className="inline-flex rounded-lg border border-line bg-white p-0.5 text-xs sm:text-sm" role="tablist" aria-label="Etapas da prática">
            <a
              role="tab"
              aria-selected={stage === 'demonstracao'}
              href={href.module(id, 'demonstracao')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                stage === 'demonstracao' ? 'bg-brand text-white' : 'text-muted hover:text-ink'
              }`}
            >
              {mp.demo.done ? <CheckCircle2 size={14} aria-hidden /> : <span className="font-mono text-xs">1</span>}
              Guiado
            </a>
            <a
              role="tab"
              aria-selected={stage === 'pratica'}
              href={href.module(id, 'pratica')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                stage === 'pratica' ? 'bg-brand text-white' : 'text-muted hover:text-ink'
              }`}
            >
              {mp.practice.done ? <CheckCircle2 size={14} aria-hidden /> : <span className="font-mono text-xs">2</span>}
              Desafio
            </a>
          </div>

          <button
            type="button"
            className={`btn h-9 px-2.5 text-xs sm:text-sm ${guideOpen ? 'btn-soft' : ''}`}
            aria-expanded={guideOpen}
            onClick={() => setGuideOpen((o) => !o)}
          >
            <BookOpen size={15} aria-hidden />
            <span className="hidden sm:inline">Guia rápido</span>
            {guideOpen ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
          </button>
        </div>
      </div>

      {/* Resumo compacto + Sintaxe interativa clicável */}
      <section className="panel mt-3 px-3.5 py-3 sm:px-4" aria-label="Resumo e sintaxe">
        <p className="text-sm text-ink">{mod.explain.purpose}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-muted">Sintaxe:</span>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs sm:text-sm">
            <span className="font-semibold text-brand-dark">={mod.name}(</span>
            {mod.syntax.args.map((a, i) => {
              const selected = activeArg === i
              const color = TINTS[i % TINTS.length]
              return (
                <span key={a.name} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setActiveArg(i)}
                    onMouseEnter={() => setActiveArg(i)}
                    className="rounded-md px-1.5 py-0.5 font-medium transition-all"
                    style={{
                      backgroundColor: selected ? color : `${color}18`,
                      color: selected ? '#fff' : color,
                    }}
                  >
                    {a.name}
                  </button>
                  {i < mod.syntax.args.length - 1 && <span className="px-0.5 text-muted">;</span>}
                </span>
              )
            })}
            <span className="font-semibold text-brand-dark">)</span>
          </div>
          {mod.syntax.callout && (
            <span className="inline-flex items-center gap-1 rounded-md bg-warn-light px-2 py-1 text-xs font-medium text-warn">
              <Info size={13} aria-hidden /> {mod.syntax.callout.text}
            </span>
          )}
        </div>

        {/* Explicação de 1 linha do argumento tocado/selecionado */}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted">
          <span
            className="font-mono font-semibold"
            style={{ color: TINTS[activeArg % TINTS.length] }}
          >
            {curArg.name}
          </span>
          <span className="text-ink">{curArg.desc}</span>
          <span className="font-mono text-muted">ex.: {curArg.example}</span>
        </div>

        {/* Gaveta expansível: Engenharia de Pesca, quando usar e operadores (sem poluir a tela!) */}
        {guideOpen && (
          <div className="fade-in mt-3 grid gap-3 border-t border-line pt-3 text-xs sm:grid-cols-2 sm:text-sm">
            <div>
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-dark">
                <Fish size={14} aria-hidden /> Uso na Engenharia de Pesca
              </h2>
              <ul className="mt-1.5 space-y-1 text-ink/90">
                {mod.explain.fishery.map((item) => (
                  <li key={item} className="flex gap-1.5">
                    <Check size={14} className="mt-0.5 shrink-0 text-brand" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {mod.syntax.operators ? (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-brand-dark">Operadores de comparação</h2>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {mod.syntax.operators.map((o) => (
                    <div key={o.op} className="flex items-center justify-between rounded-md bg-surface px-2.5 py-1.5">
                      <span className="font-mono font-bold text-brand-dark">{o.op}</span>
                      <span className="text-xs text-muted">{o.meaning}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-dark">
                  <Sparkles size={14} aria-hidden /> Regras rápidas
                </h2>
                <ul className="mt-1.5 space-y-1 text-ink/90">
                  {mod.syntax.notes.slice(0, 3).map((n) => (
                    <li key={n} className="flex gap-1.5">
                      <Check size={14} className="mt-0.5 shrink-0 text-brand" aria-hidden />
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Estúdio interativo da planilha */}
      <div className="fade-in mt-3" key={`${id}-${stage}`}>
        {stage === 'demonstracao' ? (
          <Lab
            key={`${id}-demo`}
            mod={mod}
            kind="demo"
            progress={mp.demo}
            onVerified={handleVerified('demo')}
            nextAction={nextAction}
          />
        ) : (
          <Lab
            key={`${id}-practice`}
            mod={mod}
            kind="practice"
            progress={mp.practice}
            onVerified={handleVerified('practice')}
            nextAction={nextAction}
          />
        )}
      </div>

      {/* Rodapé enxuto de conclusão da etapa */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <span className={`inline-flex items-center gap-1.5 font-medium ${mp.demo.done ? 'text-brand-dark' : 'text-muted'}`}>
            <CheckCircle2 size={15} className={mp.demo.done ? 'text-brand' : 'text-line'} aria-hidden />
            1. Guiado
          </span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${mp.practice.done ? 'text-brand-dark' : 'text-muted'}`}>
            <CheckCircle2 size={15} className={mp.practice.done ? 'text-brand' : 'text-line'} aria-hidden />
            2. Desafio
          </span>
        </div>

        <div className="flex items-center gap-2">
          {mp.completed ? (
            nextModId ? (
              <a href={href.module(nextModId)} className="btn btn-primary text-xs sm:text-sm">
                Próxima função: {MODULES[nextModId].name} <ArrowRight size={15} aria-hidden />
              </a>
            ) : (
              <a href={allComplete(record) ? href.done : href.home} className="btn btn-primary text-xs sm:text-sm">
                {allComplete(record) ? 'Ver conclusão' : 'Voltar ao painel'} <ArrowRight size={15} aria-hidden />
              </a>
            )
          ) : (
            <button type="button" className="btn btn-primary text-xs sm:text-sm" disabled={!ready} onClick={conclude}>
              <Check size={15} aria-hidden /> Concluir atividade
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
