import { useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  Fish,
  Info,
  Lightbulb,
  MousePointerClick,
  Undo2,
  XCircle,
} from 'lucide-react'
import type { ModuleDef, Step } from '../content/modules'
import { DISPLAY_NAME, toFnId } from '../engine/evaluate'
import type { Feedback } from '../engine/validate'
import { addrStr } from '../engine/refs'
import { TINTS } from './CalcGrid'

export type LabMode = 'guided' | 'free'

function argNameAt(mod: ModuleDef, idx: number): { name: string; desc: string } {
  const a = mod.syntax.args
  if (mod.fn === 'SOMASES' || mod.fn === 'CONT.SES') {
    if (mod.fn === 'SOMASES' && idx === 0) return { name: a[0].name, desc: a[0].desc }
    const k = mod.fn === 'SOMASES' ? idx - 1 : idx
    const pair = Math.floor(k / 2) + 1
    const isRange = k % 2 === 0
    const base = a[mod.fn === 'SOMASES' ? 1 + (k % 2) : k % 2]
    return {
      name: isRange ? `intervalo_critério${pair}` : `critério${pair}`,
      desc: base.desc.replace(/primeira|segunda/, `${pair}ª`),
    }
  }
  const x = a[Math.min(idx, a.length - 1)]
  return { name: x.name, desc: x.desc }
}

interface Props {
  mod: ModuleDef
  stage: 'guiado' | 'desafio'
  mode: LabMode
  showIntro: boolean
  onDismissIntro: () => void
  onOpenIntro: () => void
  onSwitchMode: (m: LabMode) => void
  challenge: string
  resultNote: string
  // Estado do guiado
  steps?: Step[]
  si: number
  curStep: Step | null
  guidedDone: boolean
  canUndo: boolean
  onUndo: () => void
  selText: string
  hasSel: boolean
  singleSel: boolean
  expectsMultiRange: boolean
  stepInput: string
  onStepInputChange: (v: string) => void
  onApplyStep: (s: Step) => void
  stepMsg: string | null
  testCellAddr: string
  // Estado do livre/desafio
  formula: string
  guide: { fn: string; index: number } | null
  target: string | null
  isSe: boolean
  targetColName: string
  targetRangeLabel: string
  hints: string[]
  hintLevel: number
  onNextHint: () => void
  // Feedback e ações
  fb: Feedback | null
  resultText: string
  onFill?: () => void
  filled?: boolean
  nextAction?: { label: string; onClick: () => void }
  canConclude: boolean
  isCompleted: boolean
  onConclude: () => void
}

export default function CoachBubble(p: Props) {
  const [minimized, setMinimized] = useState(false)
  const [activeArg, setActiveArg] = useState(0)

  const ok = p.fb?.ok === true
  const hasErr = Boolean(p.fb && !p.fb.ok && p.fb.status !== 'empty')
  const curArg = p.mod.syntax.args[Math.min(activeArg, p.mod.syntax.args.length - 1)]

  // Posicionamento DENTRO da planilha:
  // Desktop (lg+): flutua sobre as colunas E–H ao lado da tabela com seta apontando para os dados
  // Celular/Tablet (< lg): flutua ancorado na base da tela acima da barra de abas, sem bloquear as células
  return (
    <aside
      data-in-sheet-bubble
      aria-live="polite"
      className="bubble-in fixed inset-x-2.5 bottom-12 z-30 lg:absolute lg:inset-x-auto lg:bottom-auto lg:left-[608px] lg:right-4 lg:top-11 lg:max-w-[420px]"
    >
      <div className="relative overflow-hidden rounded-2xl border border-brand/30 bg-white shadow-[0_12px_32px_rgba(17,97,58,0.14)]">
        {/* Seta apontando para a tabela no desktop */}
        <span
          aria-hidden
          className="hidden lg:block absolute -left-2 top-6 h-4 w-4 rotate-45 border-b border-l border-brand/30 bg-white"
        />

        {/* Faixa superior do balão */}
        <div className="flex items-center justify-between gap-2 border-b border-line bg-brand-light/70 px-3.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded-md bg-brand px-1.5 py-0.5 font-mono text-xs font-bold text-white">
              ={p.mod.name}
            </span>
            <span className="truncate text-xs font-semibold text-brand-dark">
              {p.showIntro
                ? 'Como funciona'
                : p.stage === 'desafio'
                  ? 'Desafio prático'
                  : p.mode === 'guided' && p.steps
                    ? p.guidedDone
                      ? 'Fórmula concluída'
                      : `Passo ${p.si + 1} de ${p.steps.length}`
                    : 'Modo digitar'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {!p.showIntro && (
              <button
                type="button"
                onClick={p.onOpenIntro}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-brand-dark hover:bg-brand-light"
                title="Ver explicação e sintaxe da função"
              >
                <BookOpen size={13} aria-hidden />
                <span>Sintaxe</span>
              </button>
            )}
            {!p.showIntro && p.stage === 'guiado' && p.steps && (
              <button
                type="button"
                role="tab"
                aria-selected={p.mode === 'free'}
                onClick={() => p.onSwitchMode(p.mode === 'guided' ? 'free' : 'guided')}
                className="rounded-md border border-brand/25 bg-white px-2 py-1 text-[11px] font-semibold text-ink hover:bg-surface"
              >
                {p.mode === 'guided' ? 'Digitar' : 'Guiado'}
              </button>
            )}
            {!p.showIntro && p.mode === 'guided' && p.canUndo && (
              <button
                type="button"
                onClick={p.onUndo}
                aria-label="Desfazer último passo"
                title="Desfazer último passo"
                className="rounded-md p-1 text-brand-dark hover:bg-brand-light"
              >
                <Undo2 size={14} aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Expandir mensagem' : 'Recolher mensagem'}
              className="rounded-md p-1 text-brand-dark hover:bg-brand-light lg:hidden"
            >
              {minimized ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
            </button>
          </div>
        </div>

        {/* Corpo do balão */}
        {!minimized && (
          <div className="max-h-[46dvh] overflow-y-auto p-3.5 sm:p-4 lg:max-h-[calc(100dvh-185px)]">
            {/* MODO A: Mensagem explicativa da função (dentro da planilha) */}
            {p.showIntro ? (
              <div className="space-y-3">
                <p className="text-sm font-medium leading-snug text-ink">{p.mod.explain.purpose}</p>

                {/* Sintaxe interativa */}
                <div>
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Sintaxe (toque nos argumentos)
                  </div>
                  <div className="flex flex-wrap items-center gap-1 rounded-xl bg-surface p-2 font-mono text-xs">
                    <span className="font-bold text-brand-dark">={p.mod.name}(</span>
                    {p.mod.syntax.args.map((a, i) => {
                      const sel = activeArg === i
                      const col = TINTS[i % TINTS.length]
                      return (
                        <span key={a.name} className="inline-flex items-center">
                          <button
                            type="button"
                            onClick={() => setActiveArg(i)}
                            onMouseEnter={() => setActiveArg(i)}
                            className="rounded-md px-1.5 py-0.5 font-medium transition-colors"
                            style={{
                              backgroundColor: sel ? col : `${col}18`,
                              color: sel ? '#fff' : col,
                            }}
                          >
                            {a.name}
                          </button>
                          {i < p.mod.syntax.args.length - 1 && <span className="px-0.5 text-muted">;</span>}
                        </span>
                      )
                    })}
                    <span className="font-bold text-brand-dark">)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted">
                    <strong className="font-mono" style={{ color: TINTS[activeArg % TINTS.length] }}>
                      {curArg.name}:
                    </strong>{' '}
                    <span className="text-ink">{curArg.desc}</span>{' '}
                    <span className="font-mono">({curArg.example})</span>
                  </p>
                </div>

                {p.mod.syntax.callout && (
                  <p className="flex items-start gap-2 rounded-xl bg-warn-light px-3 py-2 text-xs font-medium text-warn">
                    <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
                    <span>{p.mod.syntax.callout.text}</span>
                  </p>
                )}

                {p.mod.syntax.operators && (
                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Operadores de comparação
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-xs">
                      {p.mod.syntax.operators.map((o) => (
                        <div key={o.op} className="rounded-lg bg-surface px-2 py-1 text-center">
                          <span className="font-mono font-bold text-brand-dark">{o.op}</span>
                          <span className="block text-[10px] text-muted">{o.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-xl bg-brand-light/55 px-3 py-2 text-xs text-ink">
                  <Fish size={14} className="mt-0.5 shrink-0 text-brand" aria-hidden />
                  <span>
                    <strong className="text-brand-dark">Na Engenharia de Pesca:</strong> {p.mod.explain.fishery[0]}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={p.onDismissIntro}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
                >
                  Praticar na planilha <ArrowRight size={15} aria-hidden />
                </button>
              </div>
            ) : (
              /* MODO B/C/D: Mensagens interativas durante o uso na planilha */
              <div className="space-y-3">
                {/* Enunciado compacto */}
                <div className="rounded-xl bg-surface px-3 py-2 text-xs leading-relaxed text-ink">
                  <span className="font-bold text-brand-dark">Objetivo: </span>
                  {p.challenge}
                </div>

                {/* Passo guiado ativo */}
                {p.mode === 'guided' && p.steps && p.curStep && (
                  <div className="space-y-2.5">
                    <div className="flex gap-1" aria-hidden>
                      {p.steps.map((_, i) => (
                        <span
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            i < p.si ? 'bg-brand' : i === p.si ? 'bg-brand-dark' : 'bg-line'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="text-sm font-semibold leading-snug text-ink">{p.curStep.prompt}</p>

                    {p.expectsMultiRange && (
                      <p className="text-xs text-muted">
                        {p.singleSel && p.hasSel
                          ? `${p.selText} marcado — toque na última célula ou na letra da coluna.`
                          : 'Arraste, toque no início e no fim, ou clique na letra da coluna.'}
                      </p>
                    )}

                    {(p.curStep.kind === 'range' || p.curStep.kind === 'target') && (
                      <button
                        type="button"
                        disabled={!p.hasSel}
                        onClick={() => p.onApplyStep(p.curStep!)}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark disabled:opacity-45"
                      >
                        <MousePointerClick size={15} aria-hidden />
                        {p.hasSel ? `Usar ${p.selText}` : 'Selecione na planilha'}
                      </button>
                    )}

                    {p.curStep.kind === 'start' && (
                      <button
                        type="button"
                        onClick={() => p.onApplyStep(p.curStep!)}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
                      >
                        Inserir <span className="font-mono">={p.mod.name}(</span>
                      </button>
                    )}

                    {p.curStep.kind === 'close' && (
                      <button
                        type="button"
                        onClick={() => p.onApplyStep(p.curStep!)}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
                      >
                        Fechar <span className="font-mono">)</span> e calcular
                      </button>
                    )}

                    {(p.curStep.kind === 'condition' || p.curStep.kind === 'literal' || p.curStep.kind === 'criterion') && (
                      <div className="space-y-1.5">
                        {p.curStep.kind === 'criterion' && p.curStep.ops && (
                          <div className="flex flex-wrap gap-1">
                            {['>', '<', '>=', '<=', '=', '<>'].map((op) => (
                              <button
                                key={op}
                                type="button"
                                className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-ink hover:border-brand hover:bg-brand-light"
                                onClick={() =>
                                  p.onStepInputChange(op + p.stepInput.replace(/^(<>|<=|>=|<|>|=)/, ''))
                                }
                              >
                                {op}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5">
                          {p.curStep.kind === 'condition' && (
                            <span className="inline-flex h-10 items-center rounded-lg border border-line bg-surface px-2.5 font-mono text-sm font-bold text-brand-dark">
                              {p.testCellAddr}
                            </span>
                          )}
                          <input
                            id="step-input"
                            aria-label={p.curStep.kind === 'condition' ? 'Condição' : p.curStep.label}
                            value={p.stepInput}
                            onChange={(e) => p.onStepInputChange(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && p.onApplyStep(p.curStep!)}
                            placeholder={p.curStep.kind === 'literal' ? p.curStep.literal : p.curStep.placeholder}
                            spellCheck={false}
                            autoComplete="off"
                            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 font-mono text-sm focus:border-brand focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => p.onApplyStep(p.curStep!)}
                            className="flex h-10 items-center gap-1 rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-dark"
                          >
                            Inserir <ArrowRight size={14} aria-hidden />
                          </button>
                        </div>
                      </div>
                    )}

                    {p.stepMsg && (
                      <p className="rounded-xl border border-[#efd29a] bg-warn-light px-3 py-2 text-xs font-medium text-ink" role="alert">
                        {p.stepMsg}
                      </p>
                    )}
                  </div>
                )}

                {/* Guia vivo no modo Livre / Desafio */}
                {p.mode === 'free' && !ok && (
                  <div className="space-y-2">
                    <FreeGuide
                      mod={p.mod}
                      formula={p.formula}
                      guide={p.guide}
                      target={p.target}
                      isSe={p.isSe}
                      targetColName={p.targetColName}
                      targetRangeLabel={p.targetRangeLabel}
                    />

                    {p.stage === 'desafio' && p.hints.length > 0 && (
                      <div className="space-y-1.5">
                        {p.hints.slice(0, p.hintLevel).map((h, i) => (
                          <p key={i} className="flex items-start gap-2 rounded-lg bg-warn-light/70 px-2.5 py-1.5 text-xs text-ink">
                            <Lightbulb size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
                            <span>{h}</span>
                          </p>
                        ))}
                        {p.hintLevel < p.hints.length && (
                          <button
                            type="button"
                            onClick={p.onNextHint}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-dark hover:underline"
                          >
                            <Lightbulb size={13} className="text-warn" aria-hidden />
                            Pedir dica ({p.hintLevel}/{p.hints.length})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Erro após verificar */}
                {hasErr && p.fb && (
                  <div className="rounded-xl border border-[#f2c9c4] bg-danger-light px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-danger">
                      {p.fb.status === 'syntax' || p.fb.status === 'function' ? (
                        <XCircle size={14} aria-hidden />
                      ) : (
                        <AlertTriangle size={14} className="text-warn" aria-hidden />
                      )}
                      {p.fb.title}
                    </div>
                    <ul className="mt-1 space-y-0.5 text-xs text-ink">
                      {p.fb.messages.map((m, i) => (
                        <li key={i}>{m.text}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Sucesso e explicação do resultado */}
                {ok && p.fb && (
                  <div className="space-y-2.5 rounded-xl border border-brand/30 bg-brand-light/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-dark">
                        <CheckCircle2 size={16} className="text-brand" aria-hidden />
                        {p.fb.title}
                      </span>
                      <span className="rounded-lg bg-white px-2.5 py-0.5 font-mono text-sm font-bold text-brand-dark">
                        {p.resultText}
                      </span>
                    </div>

                    {p.fb.explanation.length > 0 && (
                      <p className="text-xs leading-relaxed text-ink">{p.fb.explanation.slice(0, 3).join(' ')}</p>
                    )}

                    <div className="flex flex-col gap-1.5 pt-1">
                      {p.onFill && (
                        <>
                          {!p.filled && (
                            <p className="text-[11px] font-medium text-brand-dark">
                              Dica: arraste a <strong>alça verde</strong> no canto inferior direito de{' '}
                              <span className="font-mono">{p.target ?? 'C2'}</span> (ou dê duplo clique nela) para preencher as demais linhas.
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={p.filled}
                            onClick={p.onFill}
                            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-brand/30 bg-white px-3 text-xs font-semibold text-brand-dark hover:bg-surface disabled:opacity-60"
                          >
                            <CopyCheck size={14} aria-hidden />
                            {p.filled ? 'Copiada para as demais linhas' : 'Copiar para as demais linhas'}
                          </button>
                        </>
                      )}
                      {p.nextAction && (
                        <button
                          type="button"
                          onClick={p.nextAction.onClick}
                          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark"
                        >
                          {p.nextAction.label} <ArrowRight size={15} aria-hidden />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Botão de conclusão da função quando já está pronta mas não clicou ainda */}
                {p.canConclude && !p.isCompleted && !ok && (
                  <button
                    type="button"
                    onClick={p.onConclude}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-dark"
                  >
                    <Check size={14} aria-hidden /> Concluir atividade
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}

function FreeGuide({
  mod,
  formula,
  guide,
  target,
  isSe,
  targetColName,
  targetRangeLabel,
}: {
  mod: ModuleDef
  formula: string
  guide: { fn: string; index: number } | null
  target: string | null
  isSe: boolean
  targetColName: string
  targetRangeLabel: string
}) {
  const name = mod.name
  if (isSe && !target) {
    return (
      <p className="text-xs leading-relaxed text-ink sm:text-sm">
        <strong className="text-brand-dark">1º passo:</strong> toque na célula da coluna{' '}
        <strong>{targetColName}</strong> ({targetRangeLabel}) onde aparecerá o resultado.
      </p>
    )
  }
  if (!formula.trim().startsWith('=')) {
    return (
      <p className="text-xs leading-relaxed text-ink sm:text-sm">
        Clique na célula <strong>{target ?? 'D2'}</strong> ou na barra de fórmulas para digitar{' '}
        <span className="font-mono font-bold text-brand-dark">={name}(</span>.
      </p>
    )
  }
  if (!guide) {
    return (
      <p className="text-xs leading-relaxed text-ink sm:text-sm">
        {formula.trim().endsWith(')')
          ? 'Tudo pronto — pressione Enter ou toque no botão Verificar acima.'
          : <>Abra o parêntese: <span className="font-mono font-bold">={name}(</span></>}
      </p>
    )
  }
  const id = toFnId(guide.fn)
  if (id !== mod.fn) {
    return (
      <p className="text-xs font-medium text-warn">
        Esta aba pratica a função <strong className="font-mono">{name}</strong>.
      </p>
    )
  }
  const count = Math.max(mod.syntax.args.length, guide.index + 1)
  const names = Array.from({ length: count }, (_, i) => argNameAt(mod, i).name)
  const cur = argNameAt(mod, guide.index)
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-0.5 rounded-lg bg-surface px-2 py-1.5 font-mono text-[11px]">
        <span className="font-bold text-brand-dark">={DISPLAY_NAME[mod.fn]}(</span>
        {names.map((n, i) => (
          <span key={i} className="inline-flex items-center">
            <span
              className={`rounded px-1 py-0.5 ${i === guide.index ? 'font-bold text-white' : 'text-muted'}`}
              style={i === guide.index ? { background: TINTS[i % TINTS.length] } : undefined}
            >
              {n}
            </span>
            {i < names.length - 1 && <span className="text-muted">;</span>}
          </span>
        ))}
        <span className="font-bold text-brand-dark">)</span>
      </div>
      <p className="text-xs text-ink">
        <strong className="text-brand-dark">Informe {cur.name}:</strong> {cur.desc}
      </p>
    </div>
  )
}

export { addrStr }
