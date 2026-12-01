import type { Node } from './parser'
import { toRng, rngHeight, rngWidth, type Rng } from './refs'

export type Cell = string | number | null
export type Val = number | string | boolean

export type ErrCode = '#NOME?' | '#VALOR!' | '#DIV/0!' | '#REF!'

export class FormulaError extends Error {
  code: ErrCode
  constructor(code: ErrCode, message: string) {
    super(message)
    this.code = code
  }
}

export const FUNCTIONS = ['SE', 'SOMASE', 'SOMASES', 'CONT.SE', 'CONT.SES', 'MEDIASE'] as const
export type FnId = (typeof FUNCTIONS)[number]

export const DISPLAY_NAME: Record<FnId, string> = {
  SE: 'SE',
  SOMASE: 'SOMASE',
  SOMASES: 'SOMASES',
  'CONT.SE': 'CONT.SE',
  'CONT.SES': 'CONT.SES',
  MEDIASE: 'MÉDIASE',
}

export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
}

export function toFnId(name: string): FnId | null {
  const n = normName(name)
  return (FUNCTIONS as readonly string[]).includes(n) ? (n as FnId) : null
}

export interface CondItem {
  r: number
  matched: boolean
  value: number | null
}

export type CallTrace =
  | { fn: 'SE'; test: boolean; branch: 'verdadeiro' | 'falso'; value: Val }
  | {
      fn: Exclude<FnId, 'SE'>
      items: CondItem[]
      result: number
      base: Rng
      valueRng: Rng | null
    }

export interface EvalCtx {
  cell: (c: number, r: number) => Cell
  calls: CallTrace[]
}

// ---------- critérios ----------

const OPS = ['<>', '<=', '>=', '<', '>', '='] as const

export function parseNumberPtBR(s: string): number | null {
  const t = s.trim()
  if (/^-?\d+(,\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'))
  return null
}

function cmpNum(a: number, b: number, op: string): boolean {
  switch (op) {
    case '=':
      return a === b
    case '<>':
      return a !== b
    case '<':
      return a < b
    case '>':
      return a > b
    case '<=':
      return a <= b
    default:
      return a >= b
  }
}

export function splitCriterion(s: string): { op: string; operand: string } {
  for (const op of OPS) {
    if (s.startsWith(op)) return { op, operand: s.slice(op.length) }
  }
  return { op: '=', operand: s }
}

export function makeMatcher(crit: Val): (cell: Cell) => boolean {
  if (typeof crit === 'number') return (cell) => typeof cell === 'number' && cell === crit
  if (typeof crit === 'boolean') return () => false
  const { op, operand } = splitCriterion(crit)
  const num = parseNumberPtBR(operand)
  if (num !== null) {
    return (cell) => {
      if (typeof cell === 'number') return cmpNum(cell, num, op)
      return op === '<>'
    }
  }
  const lower = operand.toLowerCase()
  if (op === '=' || op === '<>') {
    const hasWild = /[*?]/.test(operand)
    const re = hasWild
      ? new RegExp(
          '^' +
            operand
              .replace(/[.+^${}()|[\]\\]/g, '\\$&')
              .replace(/\*/g, '.*')
              .replace(/\?/g, '.') +
            '$',
          'i',
        )
      : null
    return (cell) => {
      let eq: boolean
      if (operand === '') eq = cell === null || cell === ''
      else if (typeof cell === 'string') eq = re ? re.test(cell) : cell.toLowerCase() === lower
      else eq = false
      return op === '=' ? eq : !eq
    }
  }
  return (cell) => {
    if (typeof cell !== 'string') return false
    const c = cell.toLowerCase()
    return op === '<' ? c < lower : op === '>' ? c > lower : op === '<=' ? c <= lower : c >= lower
  }
}

// ---------- avaliação ----------

function rank(v: Val): number {
  return typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2
}

function compare(a: Val, b: Val, op: string): boolean {
  let d: number
  if (rank(a) !== rank(b)) d = rank(a) - rank(b)
  else if (typeof a === 'number') d = a - (b as number)
  else if (typeof a === 'string') {
    const x = a.toLowerCase()
    const y = (b as string).toLowerCase()
    d = x < y ? -1 : x > y ? 1 : 0
  } else d = Number(a) - Number(b as boolean)
  switch (op) {
    case '=':
      return d === 0
    case '<>':
      return d !== 0
    case '<':
      return d < 0
    case '>':
      return d > 0
    case '<=':
      return d <= 0
    default:
      return d >= 0
  }
}

function num(v: Val): number {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const n = parseNumberPtBR(v)
  if (n === null) throw new FormulaError('#VALOR!', `O texto "${v}" não pode ser usado em um cálculo numérico.`)
  return n
}

export function rangeOf(n: Node, what: string): Rng {
  if (n.t === 'ref') return toRng(n.a, n.a)
  if (n.t === 'range') return toRng(n.a, n.b)
  throw new FormulaError('#VALOR!', `${what} precisa ser um intervalo de células (por exemplo, A2:A6).`)
}

function cellsIn(ctx: EvalCtx, g: Rng): Cell[] {
  const out: Cell[] = []
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) out.push(ctx.cell(c, r))
  return out
}

export function evalNode(n: Node, ctx: EvalCtx): Val {
  switch (n.t) {
    case 'num':
    case 'str':
    case 'bool':
      return n.v
    case 'ref': {
      const v = ctx.cell(n.a.c, n.a.r)
      return v === null ? 0 : v
    }
    case 'range':
      throw new FormulaError('#VALOR!', 'Um intervalo foi usado onde se esperava um único valor.')
    case 'name':
      throw new FormulaError(
        '#NOME?',
        `O Calc não reconheceu "${n.v}". Se for um texto ou uma condição, coloque entre aspas (por exemplo, "${n.v}").`,
      )
    case 'neg':
      return -num(evalNode(n.e, ctx))
    case 'bin': {
      const a = evalNode(n.l, ctx)
      const b = evalNode(n.r, ctx)
      switch (n.op) {
        case '&':
          return String(typeof a === 'number' ? String(a).replace('.', ',') : a) +
            String(typeof b === 'number' ? String(b).replace('.', ',') : b)
        case '+':
          return num(a) + num(b)
        case '-':
          return num(a) - num(b)
        case '*':
          return num(a) * num(b)
        case '/': {
          const d = num(b)
          if (d === 0) throw new FormulaError('#DIV/0!', 'Divisão por zero.')
          return num(a) / d
        }
        default:
          return compare(a, b, n.op)
      }
    }
    case 'call':
      return callFn(n, ctx)
  }
}

function arity(name: string, n: number, ok: boolean, expected: string) {
  if (!ok) {
    throw new FormulaError('#VALOR!', `A função ${name} recebeu ${n} argumento(s), mas espera ${expected}.`)
  }
}

function callFn(n: Extract<Node, { t: 'call' }>, ctx: EvalCtx): Val {
  const id = toFnId(n.name)
  const shown = n.name.toUpperCase()
  if (!id) {
    throw new FormulaError('#NOME?', `A função "${shown}" não existe ou não faz parte deste laboratório.`)
  }
  const a = n.args
  if (id === 'SE') {
    arity(shown, a.length, a.length >= 2 && a.length <= 3, '2 ou 3 argumentos')
    const t = evalNode(a[0], ctx)
    let test: boolean
    if (typeof t === 'boolean') test = t
    else if (typeof t === 'number') test = t !== 0
    else throw new FormulaError('#VALOR!', 'O teste lógico da função SE deve resultar em VERDADEIRO ou FALSO.')
    const branchNode = test ? a[1] : a[2]
    const value: Val = branchNode ? evalNode(branchNode, ctx) : false
    ctx.calls.push({ fn: 'SE', test, branch: test ? 'verdadeiro' : 'falso', value })
    return value
  }

  const evalCrit = (node: Node): Val => evalNode(node, ctx)

  if (id === 'SOMASE' || id === 'MEDIASE') {
    arity(shown, a.length, a.length === 2 || a.length === 3, '2 ou 3 argumentos')
    const base = rangeOf(a[0], 'O intervalo')
    const crit = evalCrit(a[1])
    const valueRng = a[2] ? rangeOf(a[2], 'O intervalo de soma/média') : null
    return conditional(id, ctx, [{ rng: base, crit }], valueRng, 'resize')
  }
  if (id === 'CONT.SE') {
    arity(shown, a.length, a.length === 2, '2 argumentos (intervalo; critério)')
    return conditional(id, ctx, [{ rng: rangeOf(a[0], 'O intervalo'), crit: evalCrit(a[1]) }], null, 'resize')
  }
  if (id === 'CONT.SES') {
    arity(shown, a.length, a.length >= 2 && a.length % 2 === 0, 'pares de (intervalo; critério)')
    const pairs = []
    for (let i = 0; i < a.length; i += 2) {
      pairs.push({ rng: rangeOf(a[i], `O intervalo do critério ${i / 2 + 1}`), crit: evalCrit(a[i + 1]) })
    }
    return conditional(id, ctx, pairs, null, 'strict')
  }
  // SOMASES
  arity(shown, a.length, a.length >= 3 && a.length % 2 === 1, 'intervalo_soma seguido de pares (intervalo; critério)')
  const valueRng = rangeOf(a[0], 'O intervalo de soma')
  const pairs = []
  for (let i = 1; i < a.length; i += 2) {
    pairs.push({ rng: rangeOf(a[i], `O intervalo do critério ${(i + 1) / 2}`), crit: evalCrit(a[i + 1]) })
  }
  return conditional(id, ctx, pairs, valueRng, 'strict')
}

function conditional(
  id: Exclude<FnId, 'SE'>,
  ctx: EvalCtx,
  pairs: { rng: Rng; crit: Val }[],
  valueRng: Rng | null,
  sizeMode: 'resize' | 'strict',
): number {
  const base = pairs[0].rng
  const w = rngWidth(base)
  const h = rngHeight(base)
  for (const p of pairs) {
    if (rngWidth(p.rng) !== w || rngHeight(p.rng) !== h) {
      throw new FormulaError('#VALOR!', 'Os intervalos precisam ter exatamente o mesmo tamanho (mesmo número de linhas).')
    }
  }
  let vr: Rng | null = valueRng
  if (vr) {
    if (sizeMode === 'strict' && (rngWidth(vr) !== w || rngHeight(vr) !== h)) {
      throw new FormulaError('#VALOR!', 'O intervalo de soma precisa ter o mesmo tamanho dos intervalos de critério.')
    }
    vr = { c1: vr.c1, r1: vr.r1, c2: vr.c1 + w - 1, r2: vr.r1 + h - 1 }
  } else if (id === 'SOMASE' || id === 'MEDIASE') {
    vr = base
  }
  const matchers = pairs.map((p) => makeMatcher(p.crit))
  const cols = pairs.map((p) => cellsIn(ctx, p.rng))
  const vals = vr ? cellsIn(ctx, vr) : null
  const items: CondItem[] = []
  let sum = 0
  let count = 0
  let numCount = 0
  for (let k = 0; k < w * h; k++) {
    const matched = matchers.every((m, i) => m(cols[i][k]))
    const v = vals ? vals[k] : null
    const nv = typeof v === 'number' ? v : null
    items.push({ r: base.r1 + Math.floor(k / w), matched, value: nv })
    if (matched) {
      count++
      if (nv !== null) {
        sum += nv
        numCount++
      }
    }
  }
  let result: number
  if (id === 'CONT.SE' || id === 'CONT.SES') result = count
  else if (id === 'MEDIASE') {
    if (numCount === 0) {
      throw new FormulaError('#DIV/0!', 'Nenhuma linha atendeu ao critério, então não há valores para calcular a média.')
    }
    result = sum / numCount
  } else result = sum
  ctx.calls.push({ fn: id, items, result, base, valueRng: vr })
  return result
}

/** Calcula a fórmula já analisada. Lança FormulaError em caso de erro de cálculo. */
export function evaluate(ast: Node, cell: EvalCtx['cell']): { value: Val; calls: CallTrace[] } {
  const ctx: EvalCtx = { cell, calls: [] }
  const value = evalNode(ast, ctx)
  return { value, calls: ctx.calls }
}
