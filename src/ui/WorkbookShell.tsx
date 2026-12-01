import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Cloud,
  CloudOff,
  Copy,
  FileCheck2,
  HelpCircle,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  Table2,
  User,
} from 'lucide-react'
import { buildSheet, MODULES, MODULE_LIST, MODULE_ORDER, type ModuleId, type Step } from '../content/modules'
import { makeMatcher, parseNumberPtBR } from '../engine/evaluate'
import { fmtResult, fmtVal } from '../engine/format'
import { currentArg, formulaRanges, isPointingContext, shiftFormula } from '../engine/guide'
import { addrStr, parseAddr, parseRangeStr, rangeStr, sameRng } from '../engine/refs'
import { calcOnly, checkCondition, rangeProblem, validate, type Feedback, type SeSpec } from '../engine/validate'
import { useStudent } from '../state/StudentContext'
import { allComplete, canConclude, completedCount, type TaskProgress } from '../storage/types'
import { go, href, type Stage } from '../router'
import CalcGrid, { selRng, type Overlay, type Pt, type Sel } from './CalcGrid'
import CoachBubble, { type LabMode } from './CoachBubble'
import ProgressModal from './ProgressModal'

interface Snapshot {
  si: number
  head: string
  args: string[]
  target: string | null
}

function stripQuotes(s: string): string {
  const t = s.trim()
  return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1) : t
}

interface Props {
  id: ModuleId
  stage: Stage
  onOpenWelcome: () => void
}

export default function WorkbookShell({ id, stage, onOpenWelcome }: Props) {
  const { record, mode: storeMode, sync, syncMessage, update, logout } = useStudent()
  const mod = MODULES[id]
  const mp = record?.modules[id]
  const kind = stage === 'guiado' ? 'demo' : 'practice'
  const task = mod[kind]
  const spec = task.spec
  const isSe = spec.kind === 'se'
  const steps = task.steps
  const data = useMemo(() => buildSheet(task.sheet), [task])
  const resultAddr = !isSe ? (task.sheet.resultCell ?? 'D2') : null
  const head0 = isSe ? '' : `=${mod.name}(`
  const progress: TaskProgress = mp ? mp[kind] : { formula: '', target: null, done: false, result: null, attempts: 0 }

  // Menus / modais do chrome
  const [userOpen, setUserOpen] = useState(false)
  const [progressOpen, setProgressOpen] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  // Estado interativo da planilha atual
  const [showIntro, setShowIntro] = useState<boolean>(
    stage === 'guiado' && !progress.done && !progress.formula,
  )
  const [labMode, setLabMode] = useState<LabMode>(steps && !progress.done ? 'guided' : 'free')
  const [formula, setFormula] = useState(progress.formula)
  const [target, setTarget] = useState<string | null>(progress.target)
  const [fb, setFb] = useState<Feedback | null>(null)
  const [filledRows, setFilledRows] = useState<number[]>([])
  const [sel, setSel] = useState<Sel | null>(null)
  const [caret, setCaret] = useState(progress.formula.length)
  const [hintLevel, setHintLevel] = useState(0)

  // Controle de edição espelhada (barra de fórmulas <-> dentro da célula)
  const [editingFormula, setEditingFormula] = useState(false)
  const [cellActive, setCellActive] = useState(false)

  // Estado passo a passo
  const [si, setSi] = useState(0)
  const [head, setHead] = useState(head0)
  const [args, setArgs] = useState<string[]>([])
  const [history, setHistory] = useState<Snapshot[]>([])
  const [stepMsg, setStepMsg] = useState<string | null>(null)
  const [stepInput, setStepInput] = useState('')

  const barInputRef = useRef<HTMLInputElement>(null)
  const cellInputRef = useRef<HTMLInputElement>(null)
  const activeEditorRef = useRef<'bar' | 'cell'>('bar')
  const pendingFocusRef = useRef<{ where: 'bar' | 'cell'; caret: number } | null>(null)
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

  const editCellAddr = isSe ? target : resultAddr

  const getActiveInput = (): HTMLInputElement | null =>
    activeEditorRef.current === 'cell' && cellInputRef.current ? cellInputRef.current : barInputRef.current

  // Fecha menu de usuário ao clicar fora
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  // Marca explicação/sintaxe como visualizadas ao acessar a aba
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

  // Restaura feedback se já havia fórmula salva nessa aba/etapa
  useEffect(() => {
    if (progress.formula) {
      const res = validate(progress.formula, spec, data, isSe ? progress.target : resultAddr)
      setFb(res)
      if (res.ok && isSe && progress.target) {
        const ta = parseAddr(progress.target)
        if (ta) {
          setFilledRows([ta.r])
          setSel({ a: { c: ta.c, r: ta.r }, f: { c: ta.c, r: ta.r } })
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Devolve foco e posição do cursor ao editor ativo (célula ou barra) após inserção/ativação
  useEffect(() => {
    const p = pendingFocusRef.current
    if (!p) return
    const el = p.where === 'cell' ? cellInputRef.current : barInputRef.current
    if (!el) return
    pendingFocusRef.current = null
    el.focus()
    const pos = Math.min(p.caret, el.value.length)
    el.setSelectionRange(pos, pos)
    setCaret(pos)
  }, [formula, cellActive, labMode])

  const recordVerify = useCallback(
    (f: string, t: string | null, ok: boolean, result: string | null) => {
      update((r) => {
        const m = r.modules[id]
        const cur: TaskProgress = m[kind]
        const next: TaskProgress = ok
          ? { formula: f, target: t, done: true, result, attempts: cur.attempts + 1 }
          : cur.done
            ? { ...cur, attempts: cur.attempts + 1 }
            : { ...cur, formula: f, target: t, attempts: cur.attempts + 1 }
        return { ...r, modules: { ...r.modules, [id]: { ...m, [kind]: next } } }
      })
    },
    [id, kind, update],
  )

  const runVerify = useCallback(
    (f: string, t: string | null, save: boolean) => {
      const res = validate(f, spec, data, isSe ? t : resultAddr)
      setFb(res)
      if (res.value !== null) {
        // Fórmula calculou um valor: a célula passa a mostrar o resultado (como no Calc!)
        setEditingFormula(false)
        setCellActive(false)
        const dest = isSe ? t : resultAddr
        const da = dest ? parseAddr(dest) : null
        if (da) {
          setSel({ a: { c: da.c, r: da.r }, f: { c: da.c, r: da.r } })
          setFilledRows(isSe && res.ok ? [da.r] : [])
        } else {
          setFilledRows([])
        }
      } else {
        setFilledRows([])
      }
      if (save && res.status !== 'empty') {
        recordVerify(f, t, res.ok, res.ok && res.value !== null ? fmtResult(res.value, task.unit) : null)
      }
      return res
    },
    [spec, data, isSe, resultAddr, recordVerify, task.unit],
  )

  const reset = useCallback(() => {
    setFormula('')
    setTarget(null)
    setFb(null)
    setFilledRows([])
    setSel(null)
    setSi(0)
    setHead(head0)
    setArgs([])
    setHistory([])
    setStepMsg(null)
    setStepInput('')
    setHintLevel(0)
    setEditingFormula(false)
    setCellActive(false)
    lastPointRef.current = null
  }, [head0])

  const switchMode = (m: LabMode) => {
    if (m === labMode) return
    if (m === 'guided') {
      reset()
    } else {
      setEditingFormula(true)
    }
    setLabMode(m)
  }

  const activateCellEditor = (initialFormula?: string) => {
    if (showIntro) setShowIntro(false)
    if (labMode === 'guided') setLabMode('free')
    if (isSe && !target && spec.kind === 'se') {
      setTarget(addrStr(spec.targetCol, spec.targetRows[0]))
    }
    const nextVal = initialFormula !== undefined ? initialFormula : formula
    if (initialFormula !== undefined) setFormula(initialFormula)
    activeEditorRef.current = 'cell'
    setEditingFormula(true)
    setCellActive(true)
    pendingFocusRef.current = { where: 'cell', caret: nextVal.length }
  }

  const handleFormulaChange = (nextVal: string, nextCaret: number, from: 'bar' | 'cell') => {
    lastPointRef.current = null
    activeEditorRef.current = from
    if (showIntro) setShowIntro(false)
    setEditingFormula(true)
    if (from === 'bar') setCellActive(false)
    setFormula(nextVal)
    setCaret(nextCaret)
  }

  const insertToken = (tok: string) => {
    lastPointRef.current = null
    if (showIntro) setShowIntro(false)
    setEditingFormula(true)
    const where = cellActive ? 'cell' : activeEditorRef.current
    const input = where === 'cell' && cellInputRef.current ? cellInputRef.current : barInputRef.current
    const start = input?.selectionStart ?? formula.length
    const end = input?.selectionEnd ?? formula.length
    const next = formula.slice(0, start) + tok + formula.slice(end)
    pendingFocusRef.current = { where, caret: start + tok.length }
    setFormula(next)
    setCaret(start + tok.length)
  }

  // ---------- seleção na grade ----------
  const stepKinds = steps?.map((s) => s.kind) ?? []
  const guidedDone = steps ? si >= steps.length : false
  const curStep = steps && !guidedDone ? steps[si] : null
  const expectsMultiRange = !showIntro && labMode === 'guided' && curStep?.kind === 'range' && curStep.expected !== 'testCell'

  const onSelect = (s: Sel, commit: boolean) => {
    setSel(s)
    if (!commit || labMode === 'guided' || showIntro) return
    const g = selRng(s)
    const single = g.c1 === g.c2 && g.r1 === g.r2
    const clickedAddr = single ? addrStr(g.c1, g.r1) : null
    const input = getActiveInput()
    const start = input?.selectionStart ?? formula.length
    const end = input?.selectionEnd ?? formula.length
    const where: 'bar' | 'cell' = cellActive ? 'cell' : activeEditorRef.current

    // 2º toque na mesma coluna estende A2 -> A2:A6 no modo livre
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
      pendingFocusRef.current = { where, caret: prev.start + upgraded.length }
      lastPointRef.current = null
      setEditingFormula(true)
      setFormula(next)
      setSel({ a: prev.pt, f: { c: g.c1, r: g.r1 } })
      return
    }

    if (isPointingContext(formula, start)) {
      const ref = rangeStr(g)
      pendingFocusRef.current = { where, caret: start + ref.length }
      setEditingFormula(true)
      setFormula(formula.slice(0, start) + ref + formula.slice(end))
      lastPointRef.current = single && !isSe ? { start, len: ref.length, pt: { c: g.c1, r: g.r1 } } : null
      return
    }

    // Clicar diretamente na célula de destino (D2 nas agregações ou C2..C5 no SE)
    // Se já estiver preenchida com resultado correto no SE, apenas seleciona para inspecionar a fórmula ou arrastar a alça;
    // caso contrário, abre o editor diretamente dentro da célula!
    if (isSe && single && spec.kind === 'se' && g.c1 === spec.targetCol && spec.targetRows.includes(g.r1)) {
      if (fb?.ok && filledRows.includes(g.r1)) {
        lastPointRef.current = null
        return
      }
      const nextTarget = addrStr(g.c1, g.r1)
      setTarget(nextTarget)
      setFb(null)
      setFilledRows([])
      lastPointRef.current = null
      activeEditorRef.current = 'cell'
      setEditingFormula(true)
      setCellActive(true)
      pendingFocusRef.current = { where: 'cell', caret: formula.length }
      return
    }

    if (!isSe && single && clickedAddr === resultAddr) {
      lastPointRef.current = null
      activeEditorRef.current = 'cell'
      setEditingFormula(true)
      setCellActive(true)
      pendingFocusRef.current = { where: 'cell', caret: formula.length }
      return
    }

    lastPointRef.current = null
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
    const built = buildGuided(nh, na, si + 1)
    setFormula(built)
    // Espelha a fórmula em construção dentro da célula ao vivo!
    setEditingFormula(Boolean(built))
    setCellActive(false)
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
    const built = buildGuided(h.head, h.args, h.si)
    setFormula(built)
    setEditingFormula(Boolean(built))
    setCellActive(false)
    setStepMsg(null)
    setStepInput('')
    setFb(null)
    setFilledRows([])
  }

  const targetRow = target ? (parseAddr(target)?.r ?? null) : null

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
        runVerify(done, target, true)
      }
    }
  }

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
    runVerify(formula, target, true)
  }

  // ---------- conclusão da função ----------
  if (!record || !mp) return null

  const doneTotal = completedCount(record)
  const totalFns = MODULE_ORDER.length
  const allDone = allComplete(record)
  const readyToConclude = canConclude(mp)
  const nextModId = MODULE_ORDER[MODULE_ORDER.indexOf(id) + 1]

  const concludeModule = () => {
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
    if (willBeAll) go(href.receipt)
    else if (nextModId) go(href.sheet(nextModId, 'guiado'))
  }

  const nextAction =
    stage === 'guiado'
      ? { label: 'Ir para o Desafio', onClick: () => go(href.sheet(id, 'desafio')) }
      : mp.completed
        ? nextModId
          ? { label: `Próxima aba: ${MODULES[nextModId].name}`, onClick: () => go(href.sheet(nextModId, 'guiado')) }
          : { label: allDone ? 'Emitir comprovante' : 'Ver progresso', onClick: () => (allDone ? go(href.receipt) : setProgressOpen(true)) }
        : readyToConclude
          ? {
              label: nextModId ? `Concluir ${mod.name} e avançar` : 'Concluir e emitir comprovante',
              onClick: concludeModule,
            }
          : { label: 'Fazer o Guiado primeiro', onClick: () => go(href.sheet(id, 'guiado')) }

  // ---------- alça de preenchimento (SE) ----------
  const handleFillRange = (r1: number, r2: number) => {
    if (spec.kind !== 'se' || !fb?.ok || targetRow === null) return
    const covered = spec.targetRows.filter((r) => r >= r1 && r <= r2)
    if (covered.length === 0) return
    const merged = Array.from(new Set([...filledRows, ...covered])).sort((a, b) => a - b)
    setFilledRows(merged)
    setSel({
      a: { c: spec.targetCol, r: merged[0] },
      f: { c: spec.targetCol, r: merged[merged.length - 1] },
    })
  }

  const handleAutoFill = () => {
    if (spec.kind !== 'se' || !fb?.ok || targetRow === null) return
    const all = [...spec.targetRows]
    setFilledRows(all)
    setSel({
      a: { c: spec.targetCol, r: all[0] },
      f: { c: spec.targetCol, r: all[all.length - 1] },
    })
  }

  const allFilled = Boolean(spec.kind === 'se' && spec.targetRows.every((r) => filledRows.includes(r)))

  // ---------- sobreposições visuais na planilha ----------
  const overlay: Record<string, Overlay> = {}
  if (fb && fb.value !== null) {
    if (isSe && target && spec.kind === 'se') {
      overlay[target] = { text: fmtVal(fb.value), tone: 'result' }
      if (targetRow !== null) {
        for (const r of filledRows) {
          const v = calcOnly(shiftFormula(formula, r - targetRow), data)
          overlay[addrStr(spec.targetCol, r)] = { text: fmtVal(v), tone: 'result' }
        }
      }
    } else if (resultAddr) {
      overlay[resultAddr] = { text: fmtResult(fb.value, task.unit), tone: 'result' }
    }
  }

  const rowState: Record<number, 'used' | 'ignored'> = {}
  if (fb) {
    if (isSe && spec.kind === 'se' && fb.value !== null) {
      if (filledRows.length > 0 && targetRow !== null) {
        for (const r of filledRows) {
          const v = calcOnly(shiftFormula(formula, r - targetRow), data)
          rowState[r] = v === spec.trueText ? 'used' : 'ignored'
        }
      } else if (targetRow !== null) {
        rowState[targetRow] = fb.value === spec.trueText ? 'used' : 'ignored'
      }
    } else if (fb.trace && fb.trace.fn !== 'SE') {
      for (const it of fb.trace.items) rowState[it.r] = it.matched ? 'used' : 'ignored'
    }
  }

  const tints = formulaRanges(formula)
  const g = sel ? selRng(sel) : null
  const selText = g ? rangeStr(g) : ''
  const singleSel = Boolean(g && g.c1 === g.c2 && g.r1 === g.r2)
  const nameBox = g ? selText : target ?? resultAddr ?? 'A1'
  const guide = labMode === 'free' ? currentArg(formula, caret) : null
  const resultText = fb && fb.value !== null ? (isSe ? `"${fmtVal(fb.value)}"` : fmtResult(fb.value, task.unit)) : ''
  const testCellAddr = targetRow !== null && spec.kind === 'se' ? addrStr(spec.testCol, targetRow) : 'B2'
  const pulseTargets = Boolean(
    isSe && !showIntro && ((labMode === 'guided' && curStep?.kind === 'target') || (labMode === 'free' && !target)),
  )
  const canFill = Boolean(
    spec.kind === 'se' &&
      fb?.ok &&
      targetRow !== null &&
      !editingFormula &&
      !cellActive &&
      g &&
      g.c1 === spec.targetCol &&
      g.c2 === spec.targetCol &&
      filledRows.some((r) => r >= g.r1 && r <= g.r2),
  )

  // Ao selecionar uma linha preenchida (ex.: C3, C4, C5), a barra de fórmulas exibe a fórmula ajustada daquela linha!
  const displayBarFormula =
    !editingFormula &&
    !cellActive &&
    spec.kind === 'se' &&
    fb?.ok &&
    targetRow !== null &&
    singleSel &&
    g &&
    g.c1 === spec.targetCol &&
    filledRows.includes(g.r1)
      ? shiftFormula(formula, g.r1 - targetRow)
      : formula

  const syncLabel =
    sync === 'saving'
      ? 'Salvando…'
      : sync === 'saved'
        ? storeMode === 'supabase'
          ? 'Salvo online'
          : 'Salvo neste dispositivo'
        : 'Salvo localmente'

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white">
      {/* 1. Barra superior estilo LibreOffice Calc / Excel Web */}
      <header className="flex h-12 shrink-0 items-center gap-2 bg-brand-dark px-2.5 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/15">
            <Table2 size={16} aria-hidden />
          </span>
          <div className="min-w-0 leading-none">
            <div className="truncate text-xs font-bold tracking-tight sm:text-sm">Laboratório_Calc.ods</div>
            <div className="mt-0.5 hidden text-[10px] text-white/70 sm:block">Engenharia de Pesca · Informática</div>
          </div>
        </div>

        {/* Alternador de estágio da aba atual: Guiado | Desafio */}
        <div
          className="ml-auto flex items-center rounded-lg bg-black/20 p-0.5 text-xs sm:mx-auto"
          role="tablist"
          aria-label="Etapa da função"
        >
          <a
            role="tab"
            aria-selected={stage === 'guiado'}
            href={href.sheet(id, 'guiado')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
              stage === 'guiado' ? 'bg-white text-brand-dark' : 'text-white/80 hover:text-white'
            }`}
          >
            {mp.demo.done && <CheckCircle2 size={12} className={stage === 'guiado' ? 'text-brand' : 'text-brand-light'} aria-hidden />}
            Guiado
          </a>
          <a
            role="tab"
            aria-selected={stage === 'desafio'}
            href={href.sheet(id, 'desafio')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
              stage === 'desafio' ? 'bg-white text-brand-dark' : 'text-white/80 hover:text-white'
            }`}
          >
            {mp.practice.done && <CheckCircle2 size={12} className={stage === 'desafio' ? 'text-brand' : 'text-brand-light'} aria-hidden />}
            Desafio
          </a>
        </div>

        {/* Controles à direita */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setProgressOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 text-xs font-semibold hover:bg-white/20"
            title="Acompanhamento das 6 funções"
          >
            <ClipboardList size={14} aria-hidden />
            <span className="font-mono">
              {doneTotal}/{totalFns}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenWelcome}
            aria-label="Como usar o simulador"
            title="Como usar o simulador"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 hover:bg-white/20"
          >
            <HelpCircle size={15} aria-hidden />
          </button>

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={userOpen}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-white/12 px-2 text-left text-xs font-semibold hover:bg-white/20"
            >
              <User size={14} aria-hidden />
              <span className="hidden max-w-[140px] truncate md:inline">{record.name}</span>
              <span className="hidden text-[11px] font-normal text-white/75 lg:inline">· {record.className}</span>
              {sync === 'saving' ? (
                <Cloud size={13} className="text-white/75" aria-label={syncLabel} />
              ) : sync === 'saved' ? (
                <Check size={13} className="text-[#86efac]" aria-label={syncLabel} />
              ) : (
                <CloudOff size={13} className="text-[#fde68a]" aria-label={syncLabel} />
              )}
            </button>

            {userOpen && (
              <div
                role="menu"
                className="modal-in absolute right-0 z-50 mt-2 w-72 rounded-xl border border-line bg-white p-3.5 text-ink shadow-xl"
              >
                <div className="text-sm font-bold">{record.name}</div>
                <div className="text-xs text-muted">Turma {record.className}</div>
                <div className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-xs text-muted">
                  {syncLabel}
                  {syncMessage ? `: ${syncMessage}` : ''}
                </div>
                {storeMode === 'supabase' && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold">Código de continuidade</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <code className="flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-center font-mono text-xs font-semibold tracking-wider">
                        {record.code.slice(0, 5)}-{record.code.slice(5)}
                      </code>
                      <button
                        type="button"
                        aria-label="Copiar código"
                        onClick={() => {
                          void navigator.clipboard?.writeText(record.code)
                          setCopiedCode(true)
                          setTimeout(() => setCopiedCode(false), 1500)
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-surface"
                      >
                        {copiedCode ? <Check size={14} className="text-brand" /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setUserOpen(false)
                    logout()
                  }}
                  className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line text-xs font-semibold text-ink hover:bg-surface"
                >
                  <LogOut size={14} aria-hidden /> Sair e trocar de estudante
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Barra de fórmulas do Calc (sincronizada em tempo real com a célula) */}
      <div className="shrink-0 border-b border-line bg-[#fafbf9] px-2 py-1.5 sm:px-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="flex h-9 min-w-[58px] items-center justify-center rounded-lg border border-line bg-white px-2 font-mono text-xs font-semibold text-ink sm:min-w-[76px] sm:text-sm"
            aria-label="Caixa de nome: célula ou intervalo selecionado"
            title="Célula ou intervalo selecionado"
          >
            {nameBox}
          </div>
          <span className="font-mono text-sm font-bold italic text-brand" aria-hidden>
            fx
          </span>
          <input
            ref={barInputRef}
            value={displayBarFormula}
            readOnly={labMode === 'guided'}
            onFocus={() => {
              if (labMode === 'free') {
                activeEditorRef.current = 'bar'
                setCellActive(false)
                if (formula) setEditingFormula(true)
              }
            }}
            onChange={(e) => handleFormulaChange(e.target.value, e.target.selectionStart ?? e.target.value.length, 'bar')}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && labMode === 'free') {
                e.preventDefault()
                verifyFree()
              }
            }}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Barra de fórmulas"
            placeholder={
              labMode === 'guided'
                ? 'A fórmula aparece aqui e na célula conforme você avança'
                : `Digite aqui ou direto na célula ${editCellAddr ?? 'C2'} (ex.: =${mod.name}(...)`
            }
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 font-mono text-xs text-ink read-only:bg-surface/70 focus:border-brand focus:outline-none sm:px-3 sm:text-sm"
          />
          {labMode === 'free' && (
            <button
              type="button"
              onClick={verifyFree}
              className="flex h-9 items-center gap-1 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-dark sm:text-sm"
            >
              <Play size={13} aria-hidden />
              <span className="hidden sm:inline">Verificar</span>
              <span className="sm:hidden">OK</span>
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            title="Limpar e reiniciar"
            aria-label="Limpar e reiniciar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-muted hover:bg-surface hover:text-ink"
          >
            <RotateCcw size={15} aria-hidden />
          </button>
        </div>

        {/* Teclado rápido de símbolos no modo de digitação (celular/tablet/PC) */}
        {labMode === 'free' && (
          <div className="no-scrollbar mt-1.5 flex items-center gap-1 overflow-x-auto" aria-label="Atalhos de fórmula">
            {!formula.trim().startsWith('=') && (
              <button
                type="button"
                onClick={() => insertToken(`=${mod.name}(`)}
                className="shrink-0 rounded-md border border-brand/30 bg-brand-light px-2 py-1 font-mono text-xs font-semibold text-brand-dark hover:bg-[#d8efdf]"
              >
                ={mod.name}(
              </button>
            )}
            {[';', '"', ')', '<', '>', '>=', '<=', '<>'].map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertToken(tok)}
                className="min-w-[30px] shrink-0 rounded-md border border-line bg-white px-2 py-1 font-mono text-xs font-semibold text-ink hover:border-brand/40 hover:bg-brand-light"
              >
                {tok}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Planilha em tela cheia com editor DENTRO da célula e mensagens interativas */}
      <CalcGrid
        def={task.sheet}
        data={data}
        sel={sel}
        onSelect={onSelect}
        overlay={overlay}
        rowState={rowState}
        tints={tints}
        targets={isSe ? targetPts : undefined}
        pulseTargets={pulseTargets}
        twoTapRange={expectsMultiRange}
        canFill={canFill}
        highlightFillHandle={canFill && !allFilled}
        onFillRange={handleFillRange}
        onAutoFill={handleAutoFill}
        editor={{
          addr: editCellAddr,
          value: formula,
          showingFormula: editingFormula || (Boolean(formula) && (!fb || fb.value === null)),
          editable: labMode === 'free',
          active: labMode === 'free' && cellActive,
          inputRef: cellInputRef,
          placeholder: `=${mod.name}(`,
          onActivate: () => activateCellEditor(),
          onChange: (val, pos) => handleFormulaChange(val, pos, 'cell'),
          onCaret: (pos) => setCaret(pos),
          onCommit: verifyFree,
          onFocus: () => {
            activeEditorRef.current = 'cell'
            setEditingFormula(true)
          },
        }}
        onTypeStart={(ch) => {
          if (labMode === 'free' || (!showIntro && stage === 'guiado')) {
            activateCellEditor(ch)
          }
        }}
        bubble={
          <CoachBubble
            mod={mod}
            stage={stage}
            mode={labMode}
            showIntro={showIntro}
            onDismissIntro={() => setShowIntro(false)}
            onOpenIntro={() => setShowIntro(true)}
            onSwitchMode={switchMode}
            challenge={task.challenge}
            resultNote={task.resultNote}
            steps={steps}
            si={si}
            curStep={curStep}
            guidedDone={guidedDone}
            canUndo={history.length > 0}
            onUndo={undo}
            selText={selText}
            hasSel={Boolean(sel)}
            singleSel={singleSel}
            expectsMultiRange={expectsMultiRange}
            stepInput={stepInput}
            onStepInputChange={setStepInput}
            onApplyStep={applyStep}
            stepMsg={stepMsg}
            testCellAddr={testCellAddr}
            formula={formula}
            guide={guide}
            target={target}
            isSe={isSe}
            targetColName={targetColName}
            targetRangeLabel={targetRangeLabel}
            hints={task.hints}
            hintLevel={hintLevel}
            onNextHint={() => setHintLevel((n) => n + 1)}
            fb={fb}
            resultText={resultText}
            onFill={isSe ? handleAutoFill : undefined}
            filled={allFilled}
            nextAction={nextAction}
            canConclude={readyToConclude}
            isCompleted={mp.completed}
            onConclude={concludeModule}
          />
        }
      />

      {/* 4. Barra inferior de abas de planilhas (estilo LibreOffice Calc) */}
      <footer className="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-line bg-[#edf2ef] px-2">
        <nav
          className="no-scrollbar flex h-full items-end gap-1 overflow-x-auto"
          aria-label="Abas das seis funções"
        >
          {MODULE_LIST.map((m) => {
            const active = m.id === id
            const done = record.modules[m.id].completed
            const started = !done && (record.modules[m.id].demo.done || record.modules[m.id].practice.done)
            return (
              <a
                key={m.id}
                href={href.sheet(m.id, 'guiado')}
                aria-current={active ? 'page' : undefined}
                className={`relative -top-px inline-flex h-9 shrink-0 items-center gap-1.5 rounded-b-lg border-x border-b px-3 font-mono text-xs font-semibold transition-colors ${
                  active
                    ? 'border-line bg-white text-brand-dark shadow-[inset_0_-2px_0_0_#16834A]'
                    : 'border-transparent text-muted hover:bg-white/60 hover:text-ink'
                }`}
              >
                {done ? (
                  <CheckCircle2 size={13} className="text-brand" aria-label="concluída" />
                ) : started ? (
                  <span className="h-2 w-2 rounded-full bg-warn" aria-label="em andamento" />
                ) : (
                  <span className="text-[10px] text-muted/80">{m.step}.</span>
                )}
                {m.name}
              </a>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2 pl-1">
          {allDone ? (
            <a
              href={href.receipt}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-dark"
            >
              <FileCheck2 size={14} aria-hidden />
              <span>Comprovante</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              title="Conclua as 6 funções para liberar o comprovante"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white/60 px-2.5 text-xs font-medium text-muted opacity-75"
            >
              <Lock size={12} aria-hidden />
              <span className="hidden sm:inline">Comprovante ({doneTotal}/6)</span>
              <span className="sm:hidden">{doneTotal}/6</span>
            </button>
          )}
        </div>
      </footer>

      {progressOpen && (
        <ProgressModal
          onClose={() => setProgressOpen(false)}
          onSelectModule={(modId) => {
            setProgressOpen(false)
            go(href.sheet(modId, 'guiado'))
          }}
        />
      )}
    </div>
  )
}
