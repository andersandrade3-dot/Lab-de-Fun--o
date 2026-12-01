import {
  FormulaError,
  DISPLAY_NAME,
  evaluate,
  evalNode,
  makeMatcher,
  rangeOf,
  toFnId,
  normName,
  FUNCTIONS,
  type Cell,
  type CallTrace,
  type EvalCtx,
  type FnId,
  type Val,
} from './evaluate'
import { FormulaSyntaxError, collectRefs, parseFormula, type Node } from './parser'
import { addrStr, colName, parseAddr, parseRangeStr, rangeStr, sameRng, type Rng } from './refs'
import { fmtNumber, fmtVal, joinPt } from './format'

export interface SheetData {
  /** cells[linha][coluna]; a linha 0 é o cabeçalho */
  cells: Cell[][]
}

export interface Criterion {
  value: string | number
  /** Valores de teste usados para comprovar que dois critérios são equivalentes */
  probes: (string | number)[]
  /** Descrição humana, usada nas mensagens */
  human: string
}

export interface AggSpec {
  kind: 'agg'
  fn: Exclude<FnId, 'SE'>
  valueRange: string | null
  valueLabel: string
  pairs: { range: string; label: string; crit: Criterion }[]
  expected: number
}

export interface SeSpec {
  kind: 'se'
  targetCol: number
  targetRows: number[]
  testCol: number
  probes: number[]
  test: (v: number) => boolean
  trueText: string
  falseText: string
  human: string
}

export type TaskSpec = AggSpec | SeSpec

export interface Msg {
  type: 'error' | 'warn' | 'info' | 'ok'
  text: string
}

export type Status = 'ok' | 'empty' | 'syntax' | 'function' | 'args' | 'selection' | 'criteria' | 'result' | 'target'

export interface Feedback {
  status: Status
  ok: boolean
  title: string
  messages: Msg[]
  value: Val | null
  trace: CallTrace | null
  explanation: string[]
}

function fb(status: Status, title: string, messages: Msg[], extra: Partial<Feedback> = {}): Feedback {
  return { status, ok: status === 'ok', title, messages, value: null, trace: null, explanation: [], ...extra }
}

export function cellGetter(sheet: SheetData, override?: (c: number, r: number) => Cell | undefined): EvalCtx['cell'] {
  return (c, r) => {
    const o = override?.(c, r)
    if (o !== undefined) return o
    return sheet.cells[r]?.[c] ?? null
  }
}

function colTitle(sheet: SheetData, c: number): string {
  const t = sheet.cells[0]?.[c]
  return t ? `"${t}"` : `coluna ${colName(c)}`
}

/** Explica, em linguagem simples, por que o intervalo selecionado não é o esperado. */
export function rangeProblem(given: Rng, expected: Rng, sheet: SheetData, role: string): string {
  const g = rangeStr(given)
  const e = rangeStr(expected)
  if (given.c1 !== expected.c1 || given.c2 !== expected.c2) {
    return `Para ${role}, o intervalo deve estar na coluna ${colName(expected.c1)} (${colTitle(sheet, expected.c1)}), mas ${g} está na coluna ${colName(given.c1)} (${colTitle(sheet, given.c1)}). O intervalo esperado é ${e}.`
  }
  if (given.r1 === 0 && expected.r1 > 0) {
    return `O intervalo ${g} começa na linha 1, que é o cabeçalho (nome da coluna). Para ${role}, selecione apenas os dados: ${e}.`
  }
  if (given.r1 > expected.r1 || given.r2 < expected.r2) {
    return `O intervalo ${g} deixou linhas de fora. Para ${role}, os dados vão da linha ${expected.r1 + 1} à linha ${expected.r2 + 1} (${e}).`
  }
  return `O intervalo ${g} passa do fim dos dados. Para ${role}, os dados vão da linha ${expected.r1 + 1} à linha ${expected.r2 + 1} (${e}).`
}

export function describeRange(g: Rng, sheet: SheetData): string {
  const s = rangeStr(g)
  if (g.c1 === g.c2 && g.r1 === g.r2) return s
  if (g.c1 === g.c2) {
    const title = sheet.cells[0]?.[g.c1]
    return title ? `${s} (coluna ${title})` : s
  }
  return s
}

function critSameBehavior(given: Val, expected: Criterion): { same: boolean; probe?: string | number } {
  const mg = makeMatcher(given)
  const me = makeMatcher(expected.value)
  for (const p of expected.probes) {
    if (mg(p) !== me(p)) return { same: false, probe: p }
  }
  return { same: true }
}

function rowsMatching(sheet: SheetData, rng: Rng, crit: Val): number[] {
  const m = makeMatcher(crit)
  const rows: number[] = []
  for (let r = rng.r1; r <= rng.r2; r++) if (m(sheet.cells[r]?.[rng.c1] ?? null)) rows.push(r + 1)
  return rows
}

function suggestFn(name: string): string | null {
  const n = normName(name).replace(/[^A-Z.]/g, '')
  let best: string | null = null
  let bestD = 99
  for (const f of FUNCTIONS) {
    const d = lev(n.replace(/\./g, ''), f.replace(/\./g, ''))
    if (d < bestD) {
      bestD = d
      best = f
    }
  }
  return bestD <= 2 && best ? DISPLAY_NAME[best as FnId] : null
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}

/** Converte exceções de análise/cálculo em um Feedback amigável. */
function errorFeedback(e: unknown): Feedback {
  if (e instanceof FormulaSyntaxError) {
    return fb('syntax', 'Erro de sintaxe', [{ type: 'error', text: e.message }])
  }
  if (e instanceof FormulaError) {
    return fb('syntax', `A fórmula retornou ${e.code}`, [{ type: 'error', text: `${e.code} — ${e.message}` }])
  }
  throw e
}

function getRoot(formula: string): { ast: Node; call: Extract<Node, { t: 'call' }> } | Feedback {
  let ast: Node
  try {
    ast = parseFormula(formula)
  } catch (e) {
    return errorFeedback(e)
  }
  if (ast.t !== 'call') {
    return fb('function', 'A fórmula precisa começar por uma função', [
      { type: 'error', text: 'Depois do = deve vir o nome da função, seguido de parêntese: por exemplo =NOME( ... ).' },
    ])
  }
  return { ast, call: ast }
}

function isFeedback(x: unknown): x is Feedback {
  return typeof x === 'object' && x !== null && 'messages' in x
}

function checkFunctionName(call: Extract<Node, { t: 'call' }>, expected: FnId): Feedback | null {
  const id = toFnId(call.name)
  if (id === expected) return null
  if (id) {
    return fb('function', 'Função diferente da pedida', [
      {
        type: 'error',
        text: `Esta atividade usa a função ${DISPLAY_NAME[expected]}, mas a fórmula usa ${DISPLAY_NAME[id]}.`,
      },
    ])
  }
  const sug = suggestFn(call.name)
  return fb('function', '#NOME? — função não reconhecida', [
    {
      type: 'error',
      text: `O Calc não reconhece a função "${call.name.toUpperCase()}".${sug ? ` Você quis dizer ${sug}?` : ''} Nesta atividade, use ${DISPLAY_NAME[expected]}.`,
    },
  ])
}

// ---------------------------------------------------------------------------
// Função SE
// ---------------------------------------------------------------------------

function validateSe(formula: string, spec: SeSpec, sheet: SheetData, target: string | null): Feedback {
  if (!formula.trim()) return fb('empty', 'Fórmula vazia', [{ type: 'info', text: 'Escreva ou monte a fórmula primeiro.' }])
  const ta = target ? parseAddr(target) : null
  if (!ta || ta.c !== spec.targetCol || !spec.targetRows.includes(ta.r)) {
    return fb('target', 'Escolha a célula de destino', [
      {
        type: 'error',
        text: `A fórmula precisa ficar em uma célula da coluna ${colName(spec.targetCol)} (${colTitle(sheet, spec.targetCol)}). Clique em ${addrStr(spec.targetCol, spec.targetRows[0])} para começar.`,
      },
    ])
  }
  const row = ta.r
  const root = getRoot(formula)
  if (isFeedback(root)) return root
  const bad = checkFunctionName(root.call, 'SE')
  if (bad) return bad
  const args = root.call.args
  if (args.length < 3) {
    const missing = args.length === 2 ? 'valor_se_falso' : args.length === 1 ? 'valor_se_verdadeiro e valor_se_falso' : 'os três argumentos'
    return fb('args', 'Faltam argumentos', [
      { type: 'error', text: `A função SE precisa de três argumentos separados por ";". Falta: ${missing}.` },
    ])
  }
  if (args.length > 3) {
    return fb('args', 'Argumentos sobrando', [
      { type: 'error', text: 'A função SE aceita apenas três argumentos: teste_lógico; valor_se_verdadeiro; valor_se_falso.' },
    ])
  }

  let value: Val
  let calls: CallTrace[]
  try {
    ;({ value, calls } = evaluate(root.ast, cellGetter(sheet)))
  } catch (e) {
    return errorFeedback(e)
  }

  const expectedRef = addrStr(spec.testCol, row)
  const refs = collectRefs(root.ast)
  const msgs: Msg[] = []
  if (refs.some((r) => r.t === 'range')) {
    msgs.push({ type: 'error', text: 'A função SE avalia uma única célula, não um intervalo. Use a referência de uma célula (por exemplo, B2).' })
  }
  const cellRefs = refs.filter((r) => r.t === 'ref')
  if (cellRefs.length === 0) {
    msgs.push({
      type: 'error',
      text: `O teste lógico não faz referência a nenhuma célula. Use a célula do valor medido (${expectedRef}) em vez de digitar o número.`,
    })
  } else {
    const wrong = cellRefs.filter((r) => r.a.c !== spec.testCol || r.a.r !== row)
    if (wrong.length) {
      const w = addrStr(wrong[0].a.c, wrong[0].a.r)
      msgs.push({
        type: 'error',
        text: `Na célula ${addrStr(spec.targetCol, row)}, a fórmula deve testar o valor da mesma linha: ${expectedRef} (${colTitle(sheet, spec.testCol)}). Você referenciou ${w}.`,
      })
    }
  }
  const trace = calls.find((c) => c.fn === 'SE') ?? null
  const explanation = explainSe(formula, root.call, spec, sheet, row, trace, value)
  if (msgs.length) return fb('selection', 'Verifique a célula selecionada', msgs, { value, trace, explanation })

  // Prova de equivalência: avalia a fórmula com valores de teste na célula referenciada
  const testRef = { c: spec.testCol, r: row }
  for (const p of spec.probes) {
    let got: Val
    try {
      got = evaluate(root.ast, cellGetter(sheet, (c, r) => (c === testRef.c && r === testRef.r ? p : undefined))).value
    } catch (e) {
      return errorFeedback(e)
    }
    const want = spec.test(p) ? spec.trueText : spec.falseText
    if (got !== want) {
      const textOnly =
        typeof got === 'string' && typeof want === 'string' && normName(got).toLowerCase() === normName(want).toLowerCase()
      if (textOnly) {
        return fb(
          'result',
          'Texto do resultado diferente',
          [
            {
              type: 'error',
              text: `O resultado "${got}" deveria ser escrito exatamente como "${want}" (letras maiúsculas e acentos como no enunciado).`,
            },
          ],
          { value, trace, explanation },
        )
      }
      const gotTxt = typeof got === 'string' ? `"${got}"` : fmtVal(got)
      return fb(
        'criteria',
        'O teste lógico não reproduz a condição pedida',
        [
          {
            type: 'error',
            text: `O desafio pede: ${spec.human}. Para o valor ${fmtNumber(p)}, a sua fórmula retornou ${gotTxt}, mas o esperado era "${want}". Revise o operador de comparação e o valor limite.`,
          },
        ],
        { value, trace, explanation },
      )
    }
  }
  return fb(
    'ok',
    'Fórmula correta',
    [
      { type: 'ok', text: `A fórmula testa a célula ${expectedRef} e classifica corretamente os valores, inclusive no limite.` },
      { type: 'ok', text: `Resultado em ${addrStr(spec.targetCol, row)}: "${fmtVal(value)}".` },
    ],
    { value, trace, explanation },
  )
}

function explainSe(
  formula: string,
  call: Extract<Node, { t: 'call' }>,
  spec: SeSpec,
  sheet: SheetData,
  row: number,
  trace: CallTrace | null,
  value: Val,
): string[] {
  if (!trace || trace.fn !== 'SE') return []
  const [s, e] = call.spans[0]
  const testText = formula.trim().slice(s, e)
  const v = sheet.cells[row]?.[spec.testCol]
  const ref = addrStr(spec.testCol, row)
  const out = [`O valor em ${ref} é ${fmtVal(v as Val)}.`]
  out.push(`O teste ${testText} é ${trace.test ? 'VERDADEIRO' : 'FALSO'} para esse valor.`)
  out.push(
    trace.test
      ? `Como a condição foi atendida, a função retornou o valor_se_verdadeiro: ${typeof value === 'string' ? `"${value}"` : fmtVal(value)}.`
      : `Como a condição não foi atendida, a função retornou o valor_se_falso: ${typeof value === 'string' ? `"${value}"` : fmtVal(value)}.`,
  )
  return out
}

// ---------------------------------------------------------------------------
// Funções de agregação condicional
// ---------------------------------------------------------------------------

function explainAgg(spec: AggSpec, trace: CallTrace | null, sheet: SheetData): string[] {
  if (!trace || trace.fn === 'SE') return []
  const used = trace.items.filter((i) => i.matched)
  const ignored = trace.items.filter((i) => !i.matched)
  const out: string[] = []
  if (used.length === 0) {
    out.push('Nenhuma linha atendeu ao critério.')
  } else {
    out.push(`Linhas consideradas: ${joinPt(used.map((i) => String(i.r + 1)))}.`)
  }
  if (ignored.length) out.push(`Linhas ignoradas: ${joinPt(ignored.map((i) => String(i.r + 1)))}.`)
  const nums = used.map((i) => i.value).filter((v): v is number => v !== null)
  const unitTitle = trace.valueRng ? sheet.cells[0]?.[trace.valueRng.c1] : null
  switch (spec.fn) {
    case 'SOMASE':
    case 'SOMASES':
      out.push(nums.length ? `Soma: ${nums.map((n) => fmtNumber(n)).join(' + ')} = ${fmtNumber(trace.result)}.` : 'Soma: 0.')
      break
    case 'MEDIASE':
      out.push(
        nums.length
          ? `Média: (${nums.map((n) => fmtNumber(n)).join(' + ')}) ÷ ${nums.length} = ${fmtNumber(trace.result)}.`
          : 'Sem valores para calcular a média.',
      )
      break
    default:
      out.push(`${fmtNumber(trace.result)} ${trace.result === 1 ? 'linha atendeu' : 'linhas atenderam'} a todos os critérios.`)
  }
  if (unitTitle && spec.fn !== 'CONT.SE' && spec.fn !== 'CONT.SES') {
    out.push(`Os valores usados vêm da coluna "${unitTitle}".`)
  }
  return out
}

interface Role {
  kind: 'value' | 'range' | 'crit'
  pair?: number
}

function rolesFor(spec: AggSpec): Role[] {
  const pairs: Role[] = spec.pairs.flatMap((_, i) => [
    { kind: 'range', pair: i } as Role,
    { kind: 'crit', pair: i } as Role,
  ])
  switch (spec.fn) {
    case 'SOMASE':
    case 'MEDIASE':
      return [...pairs, { kind: 'value' }]
    case 'SOMASES':
      return [{ kind: 'value' }, ...pairs]
    default:
      return pairs
  }
}

function roleLabel(spec: AggSpec, r: Role): string {
  if (r.kind === 'value') return spec.valueLabel
  const p = spec.pairs[r.pair!]
  return r.kind === 'range' ? p.label : `o critério (${p.crit.human})`
}

function validateAgg(formula: string, spec: AggSpec, sheet: SheetData): Feedback {
  if (!formula.trim()) return fb('empty', 'Fórmula vazia', [{ type: 'info', text: 'Escreva ou monte a fórmula primeiro.' }])
  const root = getRoot(formula)
  if (isFeedback(root)) return root
  const bad = checkFunctionName(root.call, spec.fn)
  if (bad) return bad

  const roles = rolesFor(spec)
  const args = root.call.args
  const name = DISPLAY_NAME[spec.fn]
  if (args.length < roles.length) {
    const next = roles[args.length]
    return fb('args', 'Faltam argumentos', [
      {
        type: 'error',
        text: `A função ${name} precisa de ${roles.length} argumentos, mas a fórmula tem ${args.length}. Falta informar ${roleLabel(spec, next)}.`,
      },
    ])
  }
  if (args.length > roles.length) {
    return fb('args', 'Argumentos sobrando', [
      { type: 'error', text: `Para este desafio, a função ${name} usa ${roles.length} argumentos, mas a fórmula tem ${args.length}.` },
    ])
  }

  // Avalia (para mostrar resultado e linhas mesmo quando houver erro de seleção)
  let value: Val | null = null
  let calls: CallTrace[] = []
  let evalErr: Feedback | null = null
  try {
    ;({ value, calls } = evaluate(root.ast, cellGetter(sheet)))
  } catch (e) {
    evalErr = errorFeedback(e)
  }
  const trace = calls[calls.length - 1] ?? null

  const msgs: Msg[] = []
  const selMsgs: Msg[] = []
  const critMsgs: Msg[] = []

  // Intervalos
  const given: { role: Role; rng: Rng | null }[] = roles.map((r, i) => {
    if (r.kind === 'crit') return { role: r, rng: null }
    try {
      return { role: r, rng: rangeOf(args[i], 'O argumento') }
    } catch {
      selMsgs.push({
        type: 'error',
        text: `O argumento ${i + 1} deveria ser ${roleLabel(spec, r)}, mas não é um intervalo de células. Selecione-o na planilha.`,
      })
      return { role: r, rng: null }
    }
  })

  // Verifica a ordem das funções de soma (SOMASES: intervalo de soma primeiro)
  const expValue = spec.valueRange ? parseRangeStr(spec.valueRange) : null
  const expPairs = spec.pairs.map((p) => ({ ...p, rng: parseRangeStr(p.range) }))

  const gValue = given.find((g) => g.role.kind === 'value')?.rng ?? null
  const gPairs = spec.pairs.map((_, i) => ({
    rng: given.find((g) => g.role.kind === 'range' && g.role.pair === i)?.rng ?? null,
    critNode: args[roles.findIndex((r) => r.kind === 'crit' && r.pair === i)],
    argIndex: roles.findIndex((r) => r.kind === 'range' && r.pair === i),
  }))

  if (spec.fn === 'SOMASES' && gValue && expPairs.some((p) => sameRng(p.rng, gValue))) {
    selMsgs.push({
      type: 'error',
      text: 'Na SOMASES, o primeiro argumento é o intervalo de soma (os valores que serão somados). Diferentemente da SOMASE, os intervalos de critério vêm depois.',
    })
  } else if (spec.fn === 'SOMASES' && expValue && gValue && !sameRng(gValue, expValue)) {
    selMsgs.push({ type: 'error', text: rangeProblem(gValue, expValue, sheet, spec.valueLabel) })
  } else if (spec.fn !== 'SOMASES' && expValue && gValue && !sameRng(gValue, expValue)) {
    selMsgs.push({ type: 'error', text: rangeProblem(gValue, expValue, sheet, spec.valueLabel) })
  }

  // Pares: aceita critérios em qualquer ordem (SOMASES, CONT.SES)
  const used = new Set<number>()
  const assigned = gPairs.map((gp) => {
    if (!gp.rng) return -1
    const idx = expPairs.findIndex((e, i) => !used.has(i) && sameRng(e.rng, gp.rng!))
    if (idx >= 0) used.add(idx)
    return idx
  })
  gPairs.forEach((gp, i) => {
    if (!gp.rng || assigned[i] >= 0) return
    const leftover = expPairs.findIndex((_, k) => !used.has(k))
    if (leftover >= 0) {
      used.add(leftover)
      selMsgs.push({ type: 'error', text: rangeProblem(gp.rng, expPairs[leftover].rng, sheet, expPairs[leftover].label) })
      assigned[i] = -2
    }
  })

  // Tamanhos
  const allRanges = [gValue, ...gPairs.map((p) => p.rng)].filter((r): r is Rng => !!r)
  if (allRanges.length > 1) {
    const h = allRanges[0].r2 - allRanges[0].r1
    if (allRanges.some((r) => r.r2 - r.r1 !== h)) {
      selMsgs.push({
        type: 'error',
        text: 'Os intervalos têm quantidades de linhas diferentes. Todos devem cobrir as mesmas linhas (por exemplo, da linha 2 à linha 6).',
      })
    }
  }

  // Critérios
  gPairs.forEach((gp, i) => {
    const a = assigned[i]
    if (a < 0) return
    const exp = expPairs[a]
    let cv: Val
    try {
      cv = evalNode(gp.critNode, { cell: cellGetter(sheet), calls: [] })
    } catch (e) {
      const f = errorFeedback(e)
      critMsgs.push(...f.messages)
      return
    }
    const { same } = critSameBehavior(cv, exp.crit)
    const shown = typeof cv === 'string' ? `"${cv}"` : fmtVal(cv)
    if (!same) {
      const gotRows = rowsMatching(sheet, exp.rng, cv)
      const wantRows = rowsMatching(sheet, exp.rng, exp.crit.value)
      let text = `O critério ${shown} não corresponde ao pedido (${exp.crit.human}).`
      text += ` Ele considera ${gotRows.length ? `as linhas ${joinPt(gotRows.map(String))}` : 'nenhuma linha'}, mas o desafio pede ${wantRows.length ? `as linhas ${joinPt(wantRows.map(String))}` : 'nenhuma linha'}.`
      if (typeof cv === 'string' && /[<>=]\s*\d+\.\d+/.test(cv)) {
        text += ' Dica: use vírgula como separador decimal no critério (por exemplo, "<6,5").'
      }
      if (typeof cv === 'string' && /^\s*(=>|=<|><)/.test(cv)) {
        text += ' Dica: os operadores válidos são >, <, >=, <=, = e <>.'
      }
      critMsgs.push({ type: 'error', text })
    } else if (typeof exp.crit.value === 'string' && typeof cv === 'string' && cv.trim().toLowerCase() !== exp.crit.value.toLowerCase()) {
      critMsgs.push({ type: 'info', text: `O critério ${shown} é equivalente a "${exp.crit.value}" e foi aceito.` })
    }
  })

  const explanation = explainAgg(spec, trace, sheet)
  const extra = { value, trace, explanation }

  if (selMsgs.length) return fb('selection', 'Verifique os intervalos selecionados', [...selMsgs, ...critMsgs.filter((m) => m.type === 'error')], extra)
  if (critMsgs.some((m) => m.type === 'error')) return fb('criteria', 'Verifique o critério', critMsgs, extra)
  if (evalErr) return { ...evalErr, explanation: [] }

  if (typeof value !== 'number' || Math.abs(value - spec.expected) > 1e-9) {
    return fb(
      'result',
      'Resultado diferente do esperado',
      [{ type: 'error', text: `A fórmula retornou ${fmtVal(value)}, mas o esperado era ${fmtNumber(spec.expected)}. Confira intervalos e critério.` }],
      extra,
    )
  }
  msgs.push({ type: 'ok', text: 'Intervalos corretos: cada intervalo cobre os dados da linha 2 até a última linha.' })
  msgs.push({ type: 'ok', text: 'Critérios corretos.' })
  msgs.push(...critMsgs)
  msgs.push({ type: 'ok', text: `Resultado confere: ${fmtNumber(value)}.` })
  return fb('ok', 'Fórmula correta', msgs, extra)
}

export function validate(formula: string, spec: TaskSpec, sheet: SheetData, target: string | null): Feedback {
  return spec.kind === 'se' ? validateSe(formula, spec, sheet, target) : validateAgg(formula, spec, sheet)
}

/** Verifica a condição digitada no passo a passo do SE (por exemplo, <4) com valores de teste. */
export function checkCondition(typed: string, spec: SeSpec, sheet: SheetData, row: number): { ok: boolean; message?: string } {
  const t = typed.trim()
  if (!t) return { ok: false, message: 'Digite o operador e o valor limite, por exemplo <4.' }
  if (!/^(<>|<=|>=|<|>|=)/.test(t)) {
    return { ok: false, message: 'A condição deve começar com um operador de comparação: >, <, >=, <=, = ou <>.' }
  }
  let ast: Node
  try {
    ast = parseFormula('=' + addrStr(spec.testCol, row) + t)
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Condição inválida.' }
  }
  for (const p of spec.probes) {
    let got: Val
    try {
      got = evaluate(ast, cellGetter(sheet, (c, r) => (c === spec.testCol && r === row ? p : undefined))).value
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'Condição inválida.' }
    }
    if (got !== spec.test(p)) {
      return { ok: false, message: `A condição "${t}" não reproduz o pedido (${spec.human}). Confira o operador e o valor limite.` }
    }
  }
  return { ok: true }
}

/** Calcula uma fórmula para exibição (sem validar contra o desafio). */
export function calcOnly(formula: string, sheet: SheetData): Val | null {
  try {
    return evaluate(parseFormula(formula), cellGetter(sheet)).value
  } catch {
    return null
  }
}
