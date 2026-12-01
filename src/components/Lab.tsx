import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Lightbulb, MousePointerClick, Play, RotateCcw, Undo2 } from 'lucide-react'
import { buildSheet, type ModuleDef, type Step } from '../content/modules'
import { DISPLAY_NAME, makeMatcher, parseNumberPtBR, toFnId } from '../engine/evaluate'
import { fmtResult, fmtVal } from '../engine/format'
import { calcOnly, checkCondition, rangeProblem, validate, type Feedback, type SeSpec } from '../engine/validate'
import { currentArg, formulaRanges, isPointingContext, shiftFormula } from '../engine/guide'
import { addrStr, parseAddr, parseRangeStr, rangeStr, sameRng } from '../engine/refs'
import type { TaskProgress } from '../storage/types'
import Spreadsheet, { selRng, TINTS, type Overlay, type Pt, type Sel } from './Spreadsheet'
import FeedbackPanel from './FeedbackPanel'

type Mode = 'guided' | 'free'

export interface VerifyEvent {
  formula: string
  target: string | null
  ok: boolean
  result: string | null
}

interface Props {
  mod: ModuleDef
  kind: 'demo' | 'practice'
  progress: TaskProgress
  onVerified: (e: VerifyEvent) => void
  nextAction?: { label: string; onClick: () => void }
}

interface Snapshot {
  si: number
  head: string
  args: string[]
  target: string | null
}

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

function stripQuotes(s: string): string {
  const t = s.trim()
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t
}

export default function Lab({ mod, kind, progress, onVerified, nextAction }: Props) {
  const task = mod[kind]
  const spec = task.spec
  const isSe = spec.kind === 'se'
  const steps = task.steps
  const data = useMemo(() => buildSheet(task.sheet), [task])
  const resultAddr = !isSe ? (task.sheet.resultCell ?? 'D2') : null
  const head0 = isSe ? '' : `=${mod.name}(`

  const [mode, setMode] = useState<Mode>(steps && !progress.done ? 'guided' : 'free')
  const [formula, setFormula] = useState(progress.formula)
  const [target, setTarget] = useState<string | null>(progress.target)
  const [fb, setFb] = useState<Feedback | null>(null)
  const [filled, setFilled] = useState(false)
  const [sel, setSel] = useState<Sel | null>(null)
  const [caret, setCaret] = useState(progress.formula.length)
  const [hintLevel, setHintLevel] = useState(0)

  // Estado do modo guiado
  const [si, setSi] = useState(0)
  const [head, setHead] = useState(head0)
  const [args, setArgs] = useState<string[]>([])
  const [history, setHistory] = useState<Snapshot[]>([])
  const [stepMsg, setStepMsg] = useState<string | null>(null)
  const [stepInput, setStepInput] = useState('')

  const inputRef = useRef<HTMLInputElement>(null)
  const pendingCaret = useRef<number | null>(null)
  // Permite 2 toques no modo livre para montar intervalo (ex.: toca A2, depois toca A6 -> A2:A6)
  const lastPointRef = useRef<{ start: number; len: number; pt: Pt } | null>(null)

  const targetColName = spec.kind === 'se' ? task.sheet.headers[spec.targetCol] || 'Classificação' : ''
  const targetRangeLabel =
    spec.kind === 'se'
      ? `${addrStr(spec.targetCol, spec.targetRows[0])} a ${addrStr(spec.targetCol, spec.targetRows[spec.targetRows.length - 1])}`
      : ''

  const targetPts = useMemo(
    () => (spec.kind === 'se' ? spec.targetRows.map((r) => ({ c: spec.targetCol, r })) : []),
    [spec],
  )

  // ---------- verificação ----------
  const run = useCallback(
    (f: string, t: string | null, record: boolean) => {
      const res = validate(f, spec, data, isSe ? t : resultAddr)
      setFb(res)
      setFilled(false)
      if (record && res.status !== 'empty') {
        onVerified({
          formula: f,
          target: t,
          ok: res.ok,
          result: res.ok && res.value !== null ? fmtResult(res.value, task.unit) : null,
        })
      }
      return res
    },
    [spec, data, isSe, resultAddr, onVerified, task.unit],
  )

  useEffect(() => {
    if (progress.formula) run(progress.formula, progress.target, false)
    // restaura somente ao montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (pendingCaret.current !== null && inputRef.current) {
      const p = pendingCaret.current
      pendingCaret.current = null
      inputRef.current.focus()
      inputRef.current.setSelectionRange(p, p)
      setCaret(p)
    }
  }, [formula])

  // ---------- saídas visuais ----------
  const targetRow = target ? (parseAddr(target)?.r ?? null) : null

  const overlay = useMemo(() => {
    const o: Record<string, Overlay> = {}
    if (!fb || fb.value === null) return o
    if (isSe && target && spec.kind === 'se') {
      o[target] = { text: fmtVal(fb.value), tone: 'result' }
      if (filled && targetRow !== null) {
        for (const r of spec.targetRows) {
          const v = calcOnly(shiftFormula(formula, r - targetRow), data)
          o[addrStr(spec.targetCol, r)] = { text: fmtVal(v), tone: 'result' }
        }
      }
    } else if (resultAddr) {
      o[resultAddr] = { text: fmtResult(fb.value, task.unit), tone: 'result' }
    }
    return o
  }, [fb, isSe, target, spec, filled, targetRow, formula, data, resultAddr, task.unit])

  const rowState = useMemo(() => {
    const rs: Record<number, 'used' | 'ignored'> = {}
    if (!fb) return rs
    if (isSe && spec.kind === 'se') {
      if (fb.value === null) return rs
      if (filled && targetRow !== null) {
        for (const r of spec.targetRows) {
          const v = calcOnly(shiftFormula(formula, r - targetRow), data)
          rs[r] = v === spec.trueText ? 'used' : 'ignored'
        }
      } else if (targetRow !== null) {
        rs[targetRow] = fb.value === spec.trueText ? 'used' : 'ignored'
      }
      return rs
    }
    if (fb.trace && fb.trace.fn !== 'SE') {
      for (const it of fb.trace.items) rs[it.r] = it.matched ? 'used' : 'ignored'
    }
    return rs
  }, [fb, isSe, spec, filled, targetRow, formula, data])

  const tints = useMemo(() => formulaRanges(formula), [formula])

  // ---------- ações gerais ----------
  const reset = useCallback(() => {
    setFormula('')
    setTarget(null)
    setFb(null)
    setFilled(false)
    setSel(null)
    setSi(0)
    setHead(head0)
    setArgs([])
    setHistory([])
    setStepMsg(null)
    setStepInput('')
    setHintLevel(0)
    lastPointRef.current = null
  }, [head0])

  const switchMode = (m: Mode) => {
    if (m === mode) return
    if (m === 'guided') reset()
    setMode(m)
  }

  const insertToken = (tok: string) => {
    lastPointRef.current = null
    const input = inputRef.current
    const start = input?.selectionStart ?? formula.length
    const end = input?.selectionEnd ?? formula.length
    const next = formula.slice(0, start) + tok + formula.slice(end)
    pendingCaret.current = start + tok.length
    setFormula(next)
    setCaret(start + tok.length)
  }

  // ---------- seleção ----------
  const stepKinds = steps?.map((s) => s.kind) ?? []
  const guidedDone = steps ? si >= steps.length : false
  const curStep = steps && !guidedDone ? steps[si] : null

  const expectsMultiRange =
    mode === 'guided' && curStep?.kind === 'range' && curStep.expected !== 'testCell'

  const onSelect = (s: Sel, commit: boolean) => {
    setSel(s)
    if (!commit || mode === 'guided') return
    const g = selRng(s)
    const single = g.c1 === g.c2 && g.r1 === g.r2
    const input = inputRef.current
    const start = input?.selectionStart ?? formula.length
    const end = input?.selectionEnd ?? formula.length

    // 2º toque na mesma coluna no modo livre: estende A2 -> A2:A6 automaticamente (ótimo no celular!)
    const prev = lastPointRef.current
    if (
      !isSe &&
      single &&
      prev &&
      start === prev.start + prev.len &&
      g.c1 === prev.pt.c &&
      g.r1 !== prev.pt.r &&
      g.r1 > 0 &&
      prev.pt.r > 0
    ) {
      const upgraded = rangeStr({
        c1: prev.pt.c,
        r1: Math.min(prev.pt.r, g.r1),
        c2: g.c1,
        r2: Math.max(prev.pt.r, g.r1),
      })
      const next = formula.slice(0, prev.start) + upgraded + formula.slice(start)
      pendingCaret.current = prev.start + upgraded.length
      lastPointRef.current = null
      setFormula(next)
      setSel({ a: prev.pt, f: { c: g.c1, r: g.r1 } })
      return
    }

    if (isPointingContext(formula, start)) {
      const ref = rangeStr(g)
      pendingCaret.current = start + ref.length
      setFormula(formula.slice(0, start) + ref + formula.slice(end))
      lastPointRef.current = single && !isSe ? { start, len: ref.length, pt: { c: g.c1, r: g.r1 } } : null
      setStepMsg(null)
    } else if (isSe && single && spec.kind === 'se' && g.c1 === spec.targetCol && spec.targetRows.includes(g.r1)) {
      setTarget(addrStr(g.c1, g.r1))
      setFb(null)
      lastPointRef.current = null
    } else {
      lastPointRef.current = null
    }
  }

  // ---------- modo guiado ----------
  const buildGuided = (h: string, a: string[], nextIdx: number): string => {
    if (!h) return ''
    const nextKind = stepKinds[nextIdx]
    const sep = a.length > 0 && (nextKind === 'range' || nextKind === 'literal' || nextKind === 'criterion') ? ';' : ''
    return h + a.join(';') + sep
  }

  const advance = (next: { head?: string; args?: string[]; target?: string | null }) => {
    setHistory((h) => [...h, { si, head, args, target }])
    const nh = next.head ?? head
    const na = next.args ?? args
    const nt = next.target === undefined ? target : next.target
    setHead(nh)
    setArgs(na)
    setTarget(nt)
    setSi(si + 1)
    setStepMsg(null)
    setStepInput('')
    setSel(null)
    setFormula(buildGuided(nh, na, si + 1))
    setFb(null)
  }

  const undo = () => {
    const h = history[history.length - 1]
    if (!h) return
    setHistory(history.slice(0, -1))
    setSi(h.si)
    setHead(h.head)
    setArgs(h.args)
    setTarget(h.target)
    setFormula(buildGuided(h.head, h.args, h.si))
    setStepMsg(null)
    setStepInput('')
    setFb(null)
    setFilled(false)
  }

  const applyStep = (step: Step) => {
    setStepMsg(null)
    switch (step.kind) {
      case 'target': {
        if (!sel || spec.kind !== 'se') return setStepMsg(`Toque em uma célula da coluna ${targetColName}.`)
        const g = selRng(sel)
        const ok = g.c1 === g.c2 && g.r1 === g.r2 && g.c1 === spec.targetCol && spec.targetRows.includes(g.r1)
        if (!ok) return setStepMsg(`Escolha uma única célula da coluna ${targetColName} (${targetRangeLabel}).`)
        return advance({ target: addrStr(g.c1, g.r1) })
      }
      case 'start':
        return advance({ head: `=${mod.name}(` })
      case 'range': {
        if (!sel) return setStepMsg('Selecione primeiro as células na planilha.')
        const g = selRng(sel)
        let expected
        if (step.expected === 'testCell') {
          const row = parseAddr(target ?? '')?.r
          if (row === undefined || spec.kind !== 'se') return
          expected = { c1: spec.testCol, r1: row, c2: spec.testCol, r2: row }
        } else expected = parseRangeStr(step.expected)
        if (sameRng(g, expected)) return advance({ args: [...args, rangeStr(g)] })
        const expSingle = expected.c1 === expected.c2 && expected.r1 === expected.r2
        if (expSingle) {
          return setStepMsg(
            `Para ${step.role}, selecione a célula ${rangeStr(expected)} (mesma linha de ${target}). Você selecionou ${rangeStr(g)}.`,
          )
        }
        return setStepMsg(rangeProblem(g, expected, data, step.role))
      }
      case 'condition': {
        if (spec.kind !== 'se' || targetRow === null) return
        const r = checkCondition(stepInput, spec as SeSpec, data, targetRow)
        if (!r.ok) return setStepMsg(r.message ?? 'Condição inválida.')
        const a = [...args]
        a[a.length - 1] += stepInput.trim().replace(/\s+/g, '')
        return advance({ args: a })
      }
      case 'literal': {
        const v = stripQuotes(stepInput)
        if (!v) return setStepMsg('Digite o texto do resultado.')
        if (v !== step.literal) {
          return setStepMsg(
            v.toLowerCase() === step.literal.toLowerCase()
              ? `Digite exatamente ${step.literal} (maiúsculas e acentos).`
              : `Para este desafio, o resultado deve ser ${step.literal}.`,
          )
        }
        return advance({ args: [...args, `"${v}"`] })
      }
      case 'criterion': {
        const raw = stripQuotes(stepInput)
        if (!raw) return setStepMsg('Digite o critério.')
        const isNum = parseNumberPtBR(raw) !== null
        const value = isNum ? (parseNumberPtBR(raw) as number) : raw
        const m = makeMatcher(value)
        const me = makeMatcher(step.crit.value)
        if (!step.crit.probes.every((p) => m(p) === me(p))) {
          return setStepMsg(
            `O critério ${isNum ? raw : `"${raw}"`} não corresponde ao pedido (${step.crit.human}).${step.ops ? ' Confira o operador e o número.' : ''}`,
          )
        }
        return advance({ args: [...args, isNum ? raw : `"${raw}"`] })
      }
      case 'close': {
        const f = buildGuided(head, args, si + 1) + ')'
        const done = f.replace(/;\)$/, ')')
        setFormula(done)
        setSi(si + 1)
        setHistory((h) => [...h, { si, head, args, target }])
        run(done, target, true)
      }
    }
  }

  // ---------- modo livre ----------
  const verifyFree = () => {
    if (!formula.trim()) {
      setFb({
        status: 'empty',
        ok: false,
        title: 'Fórmula vazia',
        messages: [{ type: 'info', text: 'Digite uma fórmula começando com =.' }],
        value: null,
        trace: null,
        explanation: [],
      })
      return
    }
    run(formula, target, true)
  }

  // ---------- renderização ----------
  const g = sel ? selRng(sel) : null
  const singleSel = Boolean(g && g.c1 === g.c2 && g.r1 === g.r2)
  const nameBox = g ? rangeStr(g) : target ?? resultAddr ?? ''
  const selText = g ? rangeStr(g) : ''
  const guide = mode === 'free' ? currentArg(formula, caret) : null
  const resultText = fb && fb.value !== null ? (isSe ? `"${fmtVal(fb.value)}"` : fmtResult(fb.value, task.unit)) : ''

  return (
    <div className="calc-window overflow-hidden">
      {/* 1. Faixa do desafio */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-[#FAFBF9] px-3.5 py-2.5 sm:px-4">
        <div className="min-w-0 flex-1 text-xs sm:text-sm">
          <span className="font-semibold text-brand-dark">Desafio: </span>
          <span className="text-ink">{task.challenge}</span>
        </div>
        {steps && (
          <div
            className="inline-flex shrink-0 rounded-lg border border-line bg-white p-0.5 text-xs"
            role="tablist"
            aria-label="Modo de construção"
          >
            {(['guided', 'free'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  mode === m ? 'bg-brand text-white' : 'text-muted hover:text-ink'
                }`}
              >
                {m === 'guided' ? 'Guiado' : 'Digitar'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Assistente contextual ao vivo (informa na hora da interação o que fazer) */}
      <div className="border-b border-brand/20 bg-brand-light/65 px-3.5 py-3 sm:px-4">
        {mode === 'guided' && steps && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">
                  {guidedDone ? 'Concluído' : `Passo ${si + 1} de ${steps.length}`}
                </span>
                <div className="flex items-center gap-1" aria-hidden>
                  {steps.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all ${
                        i < si ? 'w-4 bg-brand' : i === si ? 'w-6 bg-brand-dark' : 'w-2 bg-brand/25'
                      }`}
                    />
                  ))}
                </div>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={undo}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-dark hover:bg-brand-light"
                >
                  <Undo2 size={13} aria-hidden /> Desfazer
                </button>
              )}
            </div>

            {curStep ? (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{curStep.prompt}</p>
                  {expectsMultiRange && (
                    <p className="mt-0.5 text-xs text-muted">
                      {singleSel && g
                        ? `${selText} marcado — toque na última célula ou toque na letra da coluna.`
                        : 'Arraste, toque no início e no fim, ou toque na letra da coluna.'}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {(curStep.kind === 'range' || curStep.kind === 'target') && (
                    <button
                      type="button"
                      className="btn btn-primary w-full sm:w-auto"
                      disabled={!sel}
                      onClick={() => applyStep(curStep)}
                    >
                      <MousePointerClick size={15} aria-hidden />
                      {sel ? `Usar ${selText}` : 'Selecione na planilha'}
                    </button>
                  )}

                  {curStep.kind === 'start' && (
                    <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => applyStep(curStep)}>
                      Inserir <span className="font-mono">={mod.name}(</span>
                    </button>
                  )}

                  {curStep.kind === 'close' && (
                    <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => applyStep(curStep)}>
                      Fechar <span className="font-mono">)</span> e calcular
                    </button>
                  )}

                  {(curStep.kind === 'condition' || curStep.kind === 'literal' || curStep.kind === 'criterion') && (
                    <div className="flex w-full flex-col gap-1.5 sm:w-auto">
                      {curStep.kind === 'criterion' && curStep.ops && (
                        <div className="flex flex-wrap gap-1">
                          {['>', '<', '>=', '<=', '=', '<>'].map((op) => (
                            <button
                              key={op}
                              type="button"
                              className="rounded-md border border-line bg-white px-2 py-1 font-mono text-xs font-semibold text-ink hover:border-brand hover:bg-brand-light"
                              onClick={() => setStepInput((v) => op + v.replace(/^(<>|<=|>=|<|>|=)/, ''))}
                            >
                              {op}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        {curStep.kind === 'condition' && (
                          <span className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-2.5 font-mono text-sm font-semibold text-brand-dark">
                            {targetRow !== null && spec.kind === 'se' ? addrStr(spec.testCol, targetRow) : 'B2'}
                          </span>
                        )}
                        <input
                          id="step-input"
                          aria-label={curStep.kind === 'condition' ? 'Condição' : curStep.label}
                          value={stepInput}
                          onChange={(e) => setStepInput(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && applyStep(curStep)}
                          placeholder={curStep.kind === 'literal' ? curStep.literal : curStep.placeholder}
                          spellCheck={false}
                          autoComplete="off"
                          className="h-9 min-w-[110px] flex-1 rounded-lg border border-line bg-white px-3 font-mono text-sm focus:border-brand focus:outline-none sm:w-40"
                        />
                        <button type="button" className="btn btn-primary h-9" onClick={() => applyStep(curStep)}>
                          Inserir <ArrowRight size={14} aria-hidden />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm font-medium text-brand-dark">
                <Check size={16} aria-hidden />
                Fórmula montada. Veja o resultado e a explicação abaixo.
              </div>
            )}

            {stepMsg && (
              <p className="pop rounded-lg border border-[#efd29a] bg-warn-light px-3 py-2 text-xs font-medium text-ink sm:text-sm" role="alert">
                {stepMsg}
              </p>
            )}
          </div>
        )}

        {mode === 'free' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <LiveCoach
                  mod={mod}
                  formula={formula}
                  guide={guide}
                  target={target}
                  isSe={isSe}
                  targetColName={targetColName}
                  targetRangeLabel={targetRangeLabel}
                />
              </div>
              {kind === 'practice' && hintLevel < task.hints.length && (
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
                  onClick={() => setHintLevel((n) => n + 1)}
                >
                  <Lightbulb size={14} className="text-warn" aria-hidden />
                  Dica {hintLevel > 0 ? `(${hintLevel}/${task.hints.length})` : ''}
                </button>
              )}
            </div>

            {kind === 'practice' && hintLevel > 0 && (
              <div className="space-y-1">
                {task.hints.slice(0, hintLevel).map((h, i) => (
                  <p key={i} className="fade-in flex items-start gap-2 rounded-lg bg-white/90 px-3 py-1.5 text-xs text-ink sm:text-sm">
                    <Lightbulb size={14} className="mt-0.5 shrink-0 text-warn" aria-hidden />
                    <span>{h}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Barra de fórmulas integrada */}
      <div className="border-b border-line bg-white px-3 py-2 sm:px-3.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="flex h-9 min-w-[60px] items-center justify-center rounded-lg border border-line bg-surface px-2 font-mono text-xs font-semibold text-ink sm:min-w-[74px] sm:text-sm"
            aria-label="Caixa de nome: célula ou intervalo selecionado"
            title="Célula ou intervalo selecionado"
          >
            {nameBox || '—'}
          </div>
          <span className="font-mono text-sm font-semibold italic text-muted" aria-hidden>
            fx
          </span>
          <input
            ref={inputRef}
            value={formula}
            readOnly={mode === 'guided'}
            onChange={(e) => {
              lastPointRef.current = null
              setFormula(e.target.value)
              setCaret(e.target.selectionStart ?? e.target.value.length)
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && mode === 'free') {
                e.preventDefault()
                verifyFree()
              }
            }}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Barra de fórmulas"
            placeholder={mode === 'guided' ? 'A fórmula aparece aqui conforme você avança' : `=${mod.name}(...`}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 font-mono text-xs read-only:bg-surface/70 focus:border-brand focus:outline-none sm:px-3 sm:text-sm"
          />
          {mode === 'free' && (
            <button type="button" className="btn btn-primary h-9 px-3 text-xs sm:text-sm" onClick={verifyFree}>
              <Play size={14} aria-hidden />
              <span className="hidden sm:inline">Verificar</span>
              <span className="sm:hidden">OK</span>
            </button>
          )}
          <button
            type="button"
            className="btn h-9 px-2.5 text-muted hover:text-ink"
            onClick={reset}
            title="Limpar e reiniciar"
            aria-label="Limpar e reiniciar"
          >
            <RotateCcw size={15} aria-hidden />
          </button>
        </div>

        {/* Atalhos rápidos de digitação (essencial no celular/tablet) */}
        {mode === 'free' && (
          <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Atalhos de fórmula">
            {!formula.trim().startsWith('=') && (
              <button
                type="button"
                onClick={() => insertToken(`=${mod.name}(`)}
                className="rounded-md border border-brand/30 bg-brand-light px-2 py-1 font-mono text-xs font-semibold text-brand-dark hover:bg-[#d8efdf]"
              >
                ={mod.name}(
              </button>
            )}
            {[';', '"', ')', '<', '>', '>=', '<=', '<>'].map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertToken(tok)}
                className="min-w-[30px] rounded-md border border-line bg-surface px-2 py-1 font-mono text-xs font-semibold text-ink hover:border-brand/40 hover:bg-brand-light"
              >
                {tok}
              </button>
            ))}
            <span className="ml-auto hidden text-[11px] text-muted sm:inline">
              Toque em células ou na letra da coluna para inserir intervalos
            </span>
          </div>
        )}
      </div>

      {/* 4. Planilha interativa */}
      <Spreadsheet
        def={task.sheet}
        data={data}
        sel={sel}
        onSelect={onSelect}
        overlay={overlay}
        rowState={rowState}
        tints={tints}
        targets={isSe ? targetPts : undefined}
        twoTapRange={expectsMultiRange}
      />

      {/* 5. Resultado + Feedback + Próxima ação */}
      <FeedbackPanel
        fb={fb}
        resultText={resultText}
        resultNote={task.resultNote}
        formula={formula}
        onFill={isSe ? () => setFilled(true) : undefined}
        filled={filled}
        nextAction={nextAction}
      />
    </div>
  )
}

function LiveCoach({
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
      <p className="text-sm font-medium text-ink">
        <span className="font-semibold text-brand-dark">1º passo:</span> toque na célula da coluna{' '}
        <strong>{targetColName}</strong> ({targetRangeLabel}) onde o resultado ficará.
      </p>
    )
  }
  if (!formula.trim().startsWith('=')) {
    return (
      <p className="text-sm font-medium text-ink">
        Comece tocando em <span className="font-mono font-semibold text-brand-dark">={name}(</span> ou digitando na barra de fórmulas.
      </p>
    )
  }
  if (!guide) {
    return (
      <p className="text-sm font-medium text-ink">
        {formula.trim().endsWith(')')
          ? 'Fórmula pronta — pressione Enter ou clique em Verificar.'
          : <>Abra o parêntese após o nome da função: <span className="font-mono font-semibold">={name}(</span></>}
      </p>
    )
  }
  const id = toFnId(guide.fn)
  if (id !== mod.fn) {
    return (
      <p className="text-sm font-medium text-warn">
        Esta etapa usa a função <strong className="font-mono">{name}</strong>.
      </p>
    )
  }
  const count = Math.max(mod.syntax.args.length, guide.index + 1)
  const names = Array.from({ length: count }, (_, i) => argNameAt(mod, i).name)
  const cur = argNameAt(mod, guide.index)
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 font-mono text-xs">
        <span className="font-semibold text-brand-dark">={DISPLAY_NAME[mod.fn]}(</span>
        {names.map((n, i) => (
          <span key={i} className="inline-flex items-center">
            <span
              className={`rounded px-1.5 py-0.5 ${i === guide.index ? 'font-semibold text-white' : 'text-muted'}`}
              style={i === guide.index ? { background: TINTS[i % TINTS.length] } : undefined}
            >
              {n}
            </span>
            {i < names.length - 1 && <span className="text-muted">;</span>}
          </span>
        ))}
        <span className="font-semibold text-brand-dark">)</span>
      </div>
      <p className="text-xs text-ink sm:text-sm">
        <strong className="text-brand-dark">Agora informe {cur.name}:</strong> {cur.desc}
      </p>
    </div>
  )
}
