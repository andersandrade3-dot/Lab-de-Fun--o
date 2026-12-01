import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, CircleDot, Eraser, Lightbulb, MousePointerClick, Play, Undo2 } from 'lucide-react'
import { buildSheet, type ModuleDef, type Step } from '../content/modules'
import { DISPLAY_NAME, makeMatcher, parseNumberPtBR, toFnId } from '../engine/evaluate'
import { fmtResult, fmtVal } from '../engine/format'
import { calcOnly, checkCondition, rangeProblem, validate, type Feedback, type SeSpec } from '../engine/validate'
import { currentArg, formulaRanges, isPointingContext, shiftFormula } from '../engine/guide'
import { addrStr, parseAddr, parseRangeStr, rangeStr, sameRng } from '../engine/refs'
import type { TaskProgress } from '../storage/types'
import Spreadsheet, { selRng, TINTS, type Overlay, type Sel } from './Spreadsheet'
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

export default function Lab({ mod, kind, progress, onVerified }: Props) {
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
  const [caret, setCaret] = useState(0)
  const [hintLevel, setHintLevel] = useState(0)

  // estado do modo guiado
  const [si, setSi] = useState(0)
  const [head, setHead] = useState(head0)
  const [args, setArgs] = useState<string[]>([])
  const [history, setHistory] = useState<Snapshot[]>([])
  const [stepMsg, setStepMsg] = useState<string | null>(null)
  const [stepInput, setStepInput] = useState('')

  const inputRef = useRef<HTMLInputElement>(null)
  const pendingCaret = useRef<number | null>(null)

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
  }, [head0])

  const switchMode = (m: Mode) => {
    if (m === mode) return
    if (m === 'guided') reset()
    setMode(m)
  }

  // ---------- seleção ----------
  const onSelect = (s: Sel, commit: boolean) => {
    setSel(s)
    if (!commit || mode === 'guided') return
    const g = selRng(s)
    const single = g.c1 === g.c2 && g.r1 === g.r2
    const input = inputRef.current
    const start = input?.selectionStart ?? formula.length
    const end = input?.selectionEnd ?? formula.length
    if (isPointingContext(formula, start)) {
      const ref = rangeStr(g)
      pendingCaret.current = start + ref.length
      setFormula(formula.slice(0, start) + ref + formula.slice(end))
      setStepMsg(null)
    } else if (isSe && single && spec.kind === 'se' && g.c1 === spec.targetCol && spec.targetRows.includes(g.r1)) {
      setTarget(addrStr(g.c1, g.r1))
      setFb(null)
    }
  }

  // ---------- modo guiado ----------
  const stepKinds = steps?.map((s) => s.kind) ?? []
  const guidedDone = steps ? si >= steps.length : false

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
        if (!sel || spec.kind !== 'se') return setStepMsg(`Clique em uma célula da coluna ${targetColName} na planilha.`)
        const g = selRng(sel)
        const ok = g.c1 === g.c2 && g.r1 === g.r2 && g.c1 === spec.targetCol && spec.targetRows.includes(g.r1)
        if (!ok) return setStepMsg(`Escolha uma única célula da coluna ${targetColName} (${targetRangeLabel}).`)
        return advance({ target: addrStr(g.c1, g.r1) })
      }
      case 'start':
        return advance({ head: `=${mod.name}(` })
      case 'range': {
        if (!sel) return setStepMsg('Selecione primeiro as células na planilha (clique ou arraste).')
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
            `Para ${step.role}, selecione uma única célula: ${rangeStr(expected)}, na mesma linha da célula de destino. Você selecionou ${rangeStr(g)}.`,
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
              ? `Digite exatamente ${step.literal}, com as letras maiúsculas e os acentos do enunciado.`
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
            `O critério ${isNum ? raw : `"${raw}"`} não corresponde ao pedido (${step.crit.human}).${step.ops ? ' Confira o operador (>, <, >=, <=, =, <>) e o número.' : ''}`,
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
      setFb({ status: 'empty', ok: false, title: 'Fórmula vazia', messages: [{ type: 'info', text: 'Digite uma fórmula na barra de fórmulas. Ela começa com =.' }], value: null, trace: null, explanation: [] })
      return
    }
    run(formula, target, true)
  }

  // ---------- renderização ----------
  const g = sel ? selRng(sel) : null
  const nameBox = g ? rangeStr(g) : target ?? resultAddr ?? ''
  const curStep = steps && !guidedDone ? steps[si] : null
  const selText = g ? rangeStr(g) : ''
  const guide = mode === 'free' ? currentArg(formula, caret) : null
  const ok = fb?.ok === true

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,410px)]">
      <div className="min-w-0 space-y-3">
        <div className="card p-4">
          <h3 className="text-base font-semibold">{task.title}</h3>
          <p className="mt-1 text-sm text-muted">{task.scenario}</p>
          <p className="mt-2 rounded-md bg-brand-light px-3 py-2 text-sm font-medium text-brand-dark">
            Desafio: {task.challenge}
          </p>
        </div>

        {/* Barra de fórmulas */}
        <div className="card flex flex-wrap items-center gap-2 p-2">
          <div
            className="min-w-[72px] rounded-md border border-line bg-surface px-2 py-1.5 text-center font-mono text-sm font-medium"
            aria-label="Caixa de nome: célula ou intervalo selecionado"
            title="Caixa de nome: célula ou intervalo selecionado"
          >
            {nameBox || '—'}
          </div>
          <span className="font-mono text-sm italic text-muted" aria-hidden>
            fx
          </span>
          <input
            ref={inputRef}
            value={formula}
            readOnly={mode === 'guided'}
            onChange={(e) => {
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
            placeholder={mode === 'guided' ? 'A fórmula será montada pelos passos ao lado' : `Digite a fórmula, por exemplo =${mod.name}(`}
            className="min-w-[160px] flex-1 rounded-md border border-line bg-white px-3 py-1.5 font-mono text-sm read-only:bg-surface focus:border-brand focus:outline-none"
          />
          {mode === 'free' && (
            <button type="button" className="btn btn-primary" onClick={verifyFree}>
              <Play size={15} aria-hidden /> Verificar
            </button>
          )}
          <button type="button" className="btn" onClick={reset} title="Limpar a fórmula e reiniciar esta atividade">
            <Eraser size={15} aria-hidden /> Limpar e reiniciar
          </button>
        </div>

        {isSe && (
          <p className="text-xs text-muted">
            Célula de destino:{' '}
            <span className="font-mono font-medium text-ink">{target ?? 'nenhuma escolhida'}</span>
            {mode === 'free' && !target ? ` — clique em uma célula da coluna ${targetColName} (${targetRangeLabel}).` : ''}
          </p>
        )}

        <Spreadsheet
          def={task.sheet}
          data={data}
          sel={sel}
          onSelect={onSelect}
          overlay={overlay}
          rowState={rowState}
          tints={tints}
          targets={isSe ? targetPts : undefined}
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm border border-brand/40 bg-brand-light" /> linha considerada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm border border-line bg-white" /> linha ignorada (texto esmaecido)
          </span>
          <span>Clique ou arraste para selecionar. Clique na letra da coluna para selecionar os dados dela.</span>
        </div>

        {/* Resultado */}
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4" aria-live="polite">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Resultado</div>
            <div className={`mt-0.5 text-2xl font-semibold tabular-nums ${ok ? 'text-brand-dark' : 'text-ink'}`}>
              {fb && fb.value !== null ? (isSe ? `"${fmtVal(fb.value)}"` : fmtResult(fb.value, task.unit)) : '—'}
            </div>
          </div>
          <div className="min-w-0 max-w-md text-right font-mono text-xs text-muted [overflow-wrap:anywhere]">
            {formula || 'Nenhuma fórmula ainda'}
          </div>
        </div>
      </div>

      <aside className="min-w-0 space-y-3">
        <section className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{kind === 'demo' ? 'Orientação' : 'Prática orientada'}</h3>
            {steps && (
              <div className="inline-flex rounded-md border border-line p-0.5 text-xs" role="tablist" aria-label="Modo de construção">
                {(['guided', 'free'] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => switchMode(m)}
                    className={`rounded px-2.5 py-1 font-medium ${mode === m ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
                  >
                    {m === 'guided' ? 'Por etapas' : 'Digitar fórmula'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {mode === 'guided' && steps && (
            <div className="mt-3">
              <ol className="space-y-1.5">
                {steps.map((s, i) => {
                  const state = i < si ? 'done' : i === si ? 'current' : 'todo'
                  return (
                    <li
                      key={i}
                      className={`flex gap-2 rounded-md px-2 py-1.5 text-sm ${state === 'current' ? 'bg-brand-light font-medium' : ''} ${state === 'todo' ? 'text-muted' : ''}`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {state === 'done' ? (
                          <Check size={15} className="text-brand" aria-label="concluído" />
                        ) : state === 'current' ? (
                          <CircleDot size={15} className="text-brand" aria-label="passo atual" />
                        ) : (
                          <span className="inline-block h-[15px] w-[15px] rounded-full border border-line" aria-hidden />
                        )}
                      </span>
                      <span>{s.prompt}</span>
                    </li>
                  )
                })}
              </ol>

              {curStep && (
                <div className="pop mt-3 space-y-2 border-t border-line pt-3">
                  {(curStep.kind === 'range' || curStep.kind === 'target') && (
                    <button type="button" className="btn btn-primary w-full" disabled={!sel} onClick={() => applyStep(curStep)}>
                      <MousePointerClick size={15} aria-hidden />
                      {sel ? `Usar a seleção ${selText}` : 'Selecione células na planilha'}
                    </button>
                  )}
                  {curStep.kind === 'start' && (
                    <button type="button" className="btn btn-primary w-full" onClick={() => applyStep(curStep)}>
                      Inserir <span className="font-mono">={mod.name}(</span>
                    </button>
                  )}
                  {curStep.kind === 'close' && (
                    <button type="button" className="btn btn-primary w-full" onClick={() => applyStep(curStep)}>
                      Fechar a fórmula com <span className="font-mono">)</span> e verificar
                    </button>
                  )}
                  {(curStep.kind === 'condition' || curStep.kind === 'literal' || curStep.kind === 'criterion') && (
                    <div>
                      {curStep.kind !== 'condition' && (
                        <label className="mb-1 block text-xs font-medium text-muted" htmlFor="step-input">
                          {curStep.label}
                        </label>
                      )}
                      {curStep.kind === 'criterion' && curStep.ops && (
                        <div className="mb-1.5 flex flex-wrap gap-1">
                          {['>', '<', '>=', '<=', '=', '<>'].map((op) => (
                            <button
                              key={op}
                              type="button"
                              className="rounded border border-line bg-white px-2 py-0.5 font-mono text-xs hover:bg-brand-light"
                              onClick={() => setStepInput((v) => op + v.replace(/^(<>|<=|>=|<|>|=)/, ''))}
                            >
                              {op}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        {curStep.kind === 'condition' && (
                          <span className="inline-flex items-center rounded-md border border-line bg-surface px-2 font-mono text-sm">
                            {targetRow !== null && spec.kind === 'se' ? addrStr(spec.testCol, targetRow) : 'B2'}
                          </span>
                        )}
                        <input
                          id="step-input"
                          value={stepInput}
                          onChange={(e) => setStepInput(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && applyStep(curStep)}
                          placeholder={curStep.kind === 'literal' ? curStep.literal : curStep.placeholder}
                          spellCheck={false}
                          autoComplete="off"
                          className="min-w-0 flex-1 rounded-md border border-line bg-white px-3 py-1.5 font-mono text-sm focus:border-brand focus:outline-none"
                        />
                        <button type="button" className="btn btn-primary" onClick={() => applyStep(curStep)}>
                          <ArrowRight size={15} aria-hidden /> Inserir
                        </button>
                      </div>
                      {curStep.kind !== 'condition' && (
                        <p className="mt-1 text-xs text-muted">
                          Textos e condições ficam entre aspas na fórmula. Se você não digitar as aspas, o laboratório as acrescenta.
                        </p>
                      )}
                    </div>
                  )}
                  {stepMsg && (
                    <p className="rounded-md border border-[#f0d9a8] bg-warn-light px-3 py-2 text-sm" role="alert">
                      {stepMsg}
                    </p>
                  )}
                </div>
              )}

              {guidedDone && !ok && (
                <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
                  Fórmula montada. Veja o feedback abaixo; se precisar, use “Desfazer” ou “Limpar e reiniciar”.
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn" onClick={undo} disabled={history.length === 0}>
                  <Undo2 size={15} aria-hidden /> Desfazer último passo
                </button>
              </div>
            </div>
          )}

          {mode === 'free' && (
            <div className="mt-3 space-y-3 text-sm">
              <LiveGuide mod={mod} formula={formula} guide={guide} target={target} isSe={isSe} targetColName={targetColName} />
              {steps === undefined && (
                <p className="text-xs text-muted">
                  Dica: clique em uma célula ou arraste sobre um intervalo para inserir a referência na fórmula, como no Calc.
                </p>
              )}
              {kind === 'practice' && (
                <div>
                  {task.hints.slice(0, hintLevel).map((h, i) => (
                    <p key={i} className="fade-in mb-1.5 flex gap-2 rounded-md bg-surface px-3 py-2">
                      <Lightbulb size={15} className="mt-0.5 shrink-0 text-warn" aria-hidden />
                      <span>{h}</span>
                    </p>
                  ))}
                  {hintLevel < task.hints.length && (
                    <button type="button" className="btn" onClick={() => setHintLevel((n) => n + 1)}>
                      <Lightbulb size={15} aria-hidden /> {hintLevel === 0 ? 'Pedir uma dica' : 'Pedir outra dica'} ({hintLevel}/{task.hints.length})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <FeedbackPanel
          fb={fb}
          resultNote={task.resultNote}
          onFill={isSe ? () => setFilled(true) : undefined}
          filled={filled}
        />
      </aside>
    </div>
  )
}

function LiveGuide({
  mod,
  formula,
  guide,
  target,
  isSe,
  targetColName,
}: {
  mod: ModuleDef
  formula: string
  guide: { fn: string; index: number } | null
  target: string | null
  isSe: boolean
  targetColName: string
}) {
  const name = mod.name
  if (isSe && !target) {
    return (
      <p className="rounded-md bg-surface px-3 py-2">
        <strong>Passo 1.</strong> Clique na célula onde o resultado deve aparecer (primeira linha de dados da coluna {targetColName}).
      </p>
    )
  }
  if (!formula.trim().startsWith('=')) {
    return (
      <p className="rounded-md bg-surface px-3 py-2">
        Clique na barra de fórmulas e digite <span className="font-mono font-medium">={name}(</span> para começar. Toda fórmula começa com =.
      </p>
    )
  }
  if (!guide) {
    return (
      <p className="rounded-md bg-surface px-3 py-2">
        {formula.trim().endsWith(')')
          ? 'Fórmula escrita. Pressione Enter ou clique em Verificar.'
          : <>Digite o nome da função e abra o parêntese: <span className="font-mono font-medium">={name}(</span></>}
      </p>
    )
  }
  const id = toFnId(guide.fn)
  if (id !== mod.fn) {
    return (
      <p className="rounded-md bg-warn-light px-3 py-2">
        Esta atividade usa a função <strong>{name}</strong>. Confira o nome digitado.
      </p>
    )
  }
  const count = Math.max(mod.syntax.args.length, guide.index + 1)
  const names = Array.from({ length: count }, (_, i) => argNameAt(mod, i).name)
  const cur = argNameAt(mod, guide.index)
  return (
    <div className="space-y-2">
      <div className="rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
        ={DISPLAY_NAME[mod.fn]}(
        {names.map((n, i) => (
          <span key={i}>
            <span
              className={i === guide.index ? 'rounded px-1 font-semibold text-white' : 'text-muted'}
              style={i === guide.index ? { background: TINTS[i % TINTS.length] } : undefined}
            >
              {n}
            </span>
            {i < names.length - 1 ? '; ' : ''}
          </span>
        ))}
        )
      </div>
      <p>
        <strong>
          Argumento {guide.index + 1}: {cur.name}.
        </strong>{' '}
        {cur.desc}
      </p>
    </div>
  )
}
