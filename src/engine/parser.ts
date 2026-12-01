import { ADDR_RE, parseAddr, type Addr } from './refs'

/**
 * Analisador de fórmulas no padrão do Calc em português:
 * separador de argumentos ";" e decimal ",". Nenhum código é executado:
 * o texto vira uma árvore (AST) que só o avaliador interno interpreta.
 */

export class FormulaSyntaxError extends Error {
  pos: number
  constructor(message: string, pos: number) {
    super(message)
    this.pos = pos
  }
}

export type Node =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'ref'; a: Addr; start: number; end: number }
  | { t: 'range'; a: Addr; b: Addr; start: number; end: number }
  | { t: 'name'; v: string }
  | { t: 'call'; name: string; args: Node[]; spans: [number, number][]; start: number; end: number }
  | { t: 'bin'; op: string; l: Node; r: Node }
  | { t: 'neg'; e: Node }

type TokKind = 'num' | 'str' | 'id' | 'op' | 'lp' | 'rp' | 'semi' | 'colon' | 'comma' | 'eof'

export interface Tok {
  k: TokKind
  v: string
  pos: number
  end: number
}

const ID_START = /[$A-Za-zÀ-ÿ_]/
const ID_PART = /[$A-Za-zÀ-ÿ0-9_.]/

export function tokenize(text: string): Tok[] {
  const toks: Tok[] = []
  let i = text.startsWith('=') ? 1 : 0
  while (i < text.length) {
    const ch = text[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const pos = i
    if (ch === '"') {
      let s = ''
      i++
      let closed = false
      while (i < text.length) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            s += '"'
            i += 2
            continue
          }
          closed = true
          i++
          break
        }
        s += text[i++]
      }
      if (!closed) {
        throw new FormulaSyntaxError(
          'Aspas não fechadas: todo texto entre aspas precisa de aspas de abertura e de fechamento ("assim").',
          pos,
        )
      }
      toks.push({ k: 'str', v: s, pos, end: i })
      continue
    }
    if (/\d/.test(ch)) {
      const m = /^\d+(,\d+)?/.exec(text.slice(i))!
      i += m[0].length
      if (text[i] === '.' && /\d/.test(text[i + 1] ?? '')) {
        throw new FormulaSyntaxError(
          'Número com ponto decimal: no Calc em português o separador decimal é a vírgula (por exemplo, 6,5).',
          pos,
        )
      }
      toks.push({ k: 'num', v: m[0], pos, end: i })
      continue
    }
    if (ID_START.test(ch)) {
      let j = i + 1
      while (j < text.length && ID_PART.test(text[j])) j++
      let v = text.slice(i, j)
      // Um ponto final solto não faz parte do nome
      while (v.endsWith('.')) {
        v = v.slice(0, -1)
        j--
      }
      i = j
      toks.push({ k: 'id', v, pos, end: i })
      continue
    }
    const two = text.slice(i, i + 2)
    if (two === '<>' || two === '<=' || two === '>=') {
      toks.push({ k: 'op', v: two, pos, end: i + 2 })
      i += 2
      continue
    }
    if ('<>=+-*/^&'.includes(ch)) {
      toks.push({ k: 'op', v: ch, pos, end: i + 1 })
      i++
      continue
    }
    if (ch === '(') toks.push({ k: 'lp', v: ch, pos, end: i + 1 })
    else if (ch === ')') toks.push({ k: 'rp', v: ch, pos, end: i + 1 })
    else if (ch === ';') toks.push({ k: 'semi', v: ch, pos, end: i + 1 })
    else if (ch === ':') toks.push({ k: 'colon', v: ch, pos, end: i + 1 })
    else if (ch === ',') toks.push({ k: 'comma', v: ch, pos, end: i + 1 })
    else if (ch === '“' || ch === '”') {
      throw new FormulaSyntaxError(
        'Aspas curvas (“ ”) não funcionam em fórmulas. Use as aspas retas comuns (").',
        pos,
      )
    } else {
      throw new FormulaSyntaxError(`Caractere "${ch}" não é permitido em fórmulas deste laboratório.`, pos)
    }
    i++
  }
  toks.push({ k: 'eof', v: '', pos: text.length, end: text.length })
  return toks
}

class Parser {
  private p = 0
  constructor(private toks: Tok[]) {}

  private get cur(): Tok {
    return this.toks[this.p]
  }
  private kind(): TokKind {
    return this.toks[this.p].k
  }
  private next(): Tok {
    return this.toks[this.p++]
  }

  parseAll(): Node {
    if (this.kind() === 'eof') {
      throw new FormulaSyntaxError('A fórmula está vazia: escreva algo depois do sinal =.', this.cur.pos)
    }
    const n = this.expr()
    if (this.kind() !== 'eof') {
      if (this.kind() === 'rp') {
        throw new FormulaSyntaxError('Há um parêntese ")" sobrando: ele não fecha nenhuma função.', this.cur.pos)
      }
      if (this.kind() === 'comma') this.commaError()
      throw new FormulaSyntaxError(
        `Conteúdo inesperado "${this.cur.v}" depois do fim da fórmula.`,
        this.cur.pos,
      )
    }
    return n
  }

  private commaError(): never {
    throw new FormulaSyntaxError(
      'Encontrei uma vírgula onde deveria haver ponto e vírgula (;). No Calc em português, os argumentos são separados por ";" e a vírgula é só o separador decimal.',
      this.cur.pos,
    )
  }

  private expr(): Node {
    return this.comparison()
  }

  private comparison(): Node {
    let l = this.concat()
    while (this.kind() === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(this.cur.v)) {
      const op = this.next().v
      const r = this.concat()
      l = { t: 'bin', op, l, r }
    }
    return l
  }

  private concat(): Node {
    let l = this.additive()
    while (this.kind() === 'op' && this.cur.v === '&') {
      this.next()
      l = { t: 'bin', op: '&', l, r: this.additive() }
    }
    return l
  }

  private additive(): Node {
    let l = this.term()
    while (this.kind() === 'op' && (this.cur.v === '+' || this.cur.v === '-')) {
      const op = this.next().v
      l = { t: 'bin', op, l, r: this.term() }
    }
    return l
  }

  private term(): Node {
    let l = this.unary()
    while (this.kind() === 'op' && (this.cur.v === '*' || this.cur.v === '/')) {
      const op = this.next().v
      l = { t: 'bin', op, l, r: this.unary() }
    }
    return l
  }

  private unary(): Node {
    if (this.kind() === 'op' && (this.cur.v === '-' || this.cur.v === '+')) {
      const op = this.next().v
      const e = this.unary()
      return op === '-' ? { t: 'neg', e } : e
    }
    return this.primary()
  }

  private primary(): Node {
    const t = this.cur
    switch (t.k) {
      case 'num':
        this.next()
        return { t: 'num', v: parseFloat(t.v.replace(',', '.')) }
      case 'str':
        this.next()
        return { t: 'str', v: t.v }
      case 'lp': {
        this.next()
        const e = this.expr()
        if (this.kind() !== 'rp') {
          throw new FormulaSyntaxError('Falta fechar um parêntese: ")".', this.cur.pos)
        }
        this.next()
        return e
      }
      case 'id':
        return this.identifier()
      case 'eof':
        throw new FormulaSyntaxError('A fórmula terminou antes do esperado: falta um valor ou um parêntese ")".', t.pos)
      case 'comma':
        return this.commaError()
      case 'semi':
        throw new FormulaSyntaxError('Há um ";" sem argumento antes dele.', t.pos)
      case 'rp':
        throw new FormulaSyntaxError('Parêntese ")" inesperado: falta um valor antes dele.', t.pos)
      default:
        throw new FormulaSyntaxError(`Símbolo inesperado "${t.v}".`, t.pos)
    }
  }

  private identifier(): Node {
    const t = this.next()
    if (this.kind() === 'lp') return this.call(t)
    if (ADDR_RE.test(t.v)) {
      const a = parseAddr(t.v)!
      if (this.kind() === 'colon') {
        this.next()
        const t2 = this.cur
        if (t2.k !== 'id' || !ADDR_RE.test(t2.v)) {
          throw new FormulaSyntaxError('Depois de ":" deve vir uma célula (por exemplo, A2:A6).', t2.pos)
        }
        this.next()
        return { t: 'range', a, b: parseAddr(t2.v)!, start: t.pos, end: t2.end }
      }
      return { t: 'ref', a, start: t.pos, end: t.end }
    }
    const up = t.v.toUpperCase()
    if (up === 'VERDADEIRO' || up === 'TRUE') return { t: 'bool', v: true }
    if (up === 'FALSO' || up === 'FALSE') return { t: 'bool', v: false }
    return { t: 'name', v: t.v }
  }

  private call(nameTok: Tok): Node {
    this.next() // (
    const args: Node[] = []
    const spans: [number, number][] = []
    if (this.kind() === 'rp') {
      const end = this.next().end
      return { t: 'call', name: nameTok.v, args, spans, start: nameTok.pos, end }
    }
    for (;;) {
      if (this.kind() === 'semi' || this.kind() === 'rp') {
        throw new FormulaSyntaxError(
          `Há um argumento vazio na função ${nameTok.v.toUpperCase()}. Preencha todos os argumentos entre os ";".`,
          this.cur.pos,
        )
      }
      const s = this.cur.pos
      args.push(this.expr())
      spans.push([s, this.toks[this.p - 1].end])
      if (this.kind() === 'semi') {
        this.next()
        continue
      }
      if (this.kind() === 'rp') {
        const end = this.next().end
        return { t: 'call', name: nameTok.v, args, spans, start: nameTok.pos, end }
      }
      if (this.kind() === 'comma') this.commaError()
      if (this.kind() === 'eof') {
        throw new FormulaSyntaxError(
          `Falta fechar o parêntese da função ${nameTok.v.toUpperCase()}: termine a fórmula com ")".`,
          this.cur.pos,
        )
      }
      throw new FormulaSyntaxError(
        `Depois de um argumento deve vir ";" ou ")", mas encontrei "${this.cur.v}". Se for um texto, coloque entre aspas.`,
        this.cur.pos,
      )
    }
  }
}

export function parseFormula(text: string): Node {
  const t = text.trim()
  if (!t.startsWith('=')) {
    throw new FormulaSyntaxError('Toda fórmula começa com o sinal de igual (=).', 0)
  }
  return new Parser(tokenize(t)).parseAll()
}

/** Percorre a árvore e devolve todas as referências na ordem em que aparecem. */
export function collectRefs(n: Node, out: (Node & { t: 'ref' | 'range' })[] = []) {
  switch (n.t) {
    case 'ref':
    case 'range':
      out.push(n)
      break
    case 'call':
      n.args.forEach((a) => collectRefs(a, out))
      break
    case 'bin':
      collectRefs(n.l, out)
      collectRefs(n.r, out)
      break
    case 'neg':
      collectRefs(n.e, out)
      break
  }
  return out
}
