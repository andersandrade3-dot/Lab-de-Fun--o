import { tokenize, type Tok } from './parser'
import { ADDR_RE, addrStr, parseAddr, toRng, type Rng } from './refs'

/** Descobre em qual função e em qual argumento o cursor está (como a dica de argumentos do Calc). */
export function currentArg(text: string, caret: number): { fn: string; index: number } | null {
  const stack: { fn: string; index: number }[] = []
  let inStr = false
  const upto = text.slice(0, caret)
  for (let i = 0; i < upto.length; i++) {
    const ch = upto[i]
    if (ch === '"') {
      inStr = !inStr
      continue
    }
    if (inStr) continue
    if (ch === '(') {
      let j = i - 1
      while (j >= 0 && /[A-Za-zÀ-ÿ0-9_.]/.test(upto[j])) j--
      stack.push({ fn: upto.slice(j + 1, i).toUpperCase(), index: 0 })
    } else if (ch === ';') {
      if (stack.length) stack[stack.length - 1].index++
    } else if (ch === ')') {
      stack.pop()
    }
  }
  return stack.length ? stack[stack.length - 1] : null
}

/** O cursor está num ponto em que clicar em uma célula deve inserir a referência (como no Calc)? */
export function isPointingContext(text: string, caret: number): boolean {
  if (!text.trim().startsWith('=')) return false
  const before = text.slice(0, caret).trimEnd()
  if (!before) return false
  return '(;<>=+-*/&'.includes(before[before.length - 1])
}

/** Copia a fórmula para outra linha, ajustando as referências relativas (como arrastar a alça de preenchimento). */
export function shiftFormula(formula: string, dRow: number): string {
  let toks: Tok[]
  try {
    toks = tokenize(formula)
  } catch {
    return formula
  }
  let out = ''
  let last = 0
  for (const t of toks) {
    if (t.k !== 'id') continue
    const a = ADDR_RE.exec(t.v)
    if (!a) continue
    const row = a[3] === '$' ? a[4] : String(parseInt(a[4], 10) + dRow)
    out += formula.slice(last, t.pos) + `${a[1]}${a[2].toUpperCase()}${a[3]}${row}`
    last = t.end
  }
  return out + formula.slice(last)
}

/** Intervalos citados na fórmula, na ordem em que aparecem (para colorir a planilha). */
export function formulaRanges(formula: string): Rng[] {
  let toks: Tok[]
  try {
    toks = tokenize(formula)
  } catch {
    return []
  }
  const out: Rng[] = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.k !== 'id' || !ADDR_RE.test(t.v)) continue
    if (toks[i + 1]?.k === 'lp') continue
    const a = parseAddr(t.v)!
    const nx = toks[i + 1]
    const n2 = toks[i + 2]
    if (nx?.k === 'colon' && n2?.k === 'id' && ADDR_RE.test(n2.v)) {
      out.push(toRng(a, parseAddr(n2.v)!))
      i += 2
    } else {
      out.push(toRng(a, a))
    }
  }
  return out
}

export function nameOf(c: number, r: number): string {
  return addrStr(c, r)
}
