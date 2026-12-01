/** Utilitários de endereços de células (A1) e intervalos (A1:B2). Índices base 0. */

export interface Addr {
  c: number
  r: number
  absC: boolean
  absR: boolean
}

export interface Rng {
  c1: number
  r1: number
  c2: number
  r2: number
}

export function colName(c: number): string {
  let s = ''
  let n = c + 1
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

export function colIndex(letters: string): number {
  let n = 0
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export const ADDR_RE = /^(\$?)([A-Za-z]{1,2})(\$?)(\d{1,5})$/

export function parseAddr(s: string): Addr | null {
  const m = ADDR_RE.exec(s)
  if (!m) return null
  const r = parseInt(m[4], 10) - 1
  if (r < 0) return null
  return { c: colIndex(m[2]), r, absC: m[1] === '$', absR: m[3] === '$' }
}

export function addrStr(c: number, r: number): string {
  return `${colName(c)}${r + 1}`
}

export function toRng(a: Addr, b: Addr): Rng {
  return {
    c1: Math.min(a.c, b.c),
    r1: Math.min(a.r, b.r),
    c2: Math.max(a.c, b.c),
    r2: Math.max(a.r, b.r),
  }
}

export function rangeStr(g: Rng): string {
  const a = addrStr(g.c1, g.r1)
  if (g.c1 === g.c2 && g.r1 === g.r2) return a
  return `${a}:${addrStr(g.c2, g.r2)}`
}

/** "A2:A6" ou "A2" → Rng */
export function parseRangeStr(s: string): Rng {
  const [p, q] = s.split(':')
  const a = parseAddr(p)
  const b = parseAddr(q ?? p)
  if (!a || !b) throw new Error(`Intervalo inválido: ${s}`)
  return toRng(a, b)
}

export function sameRng(a: Rng, b: Rng): boolean {
  return a.c1 === b.c1 && a.r1 === b.r1 && a.c2 === b.c2 && a.r2 === b.r2
}

export function rngWidth(g: Rng): number {
  return g.c2 - g.c1 + 1
}

export function rngHeight(g: Rng): number {
  return g.r2 - g.r1 + 1
}

export function inRng(g: Rng, c: number, r: number): boolean {
  return c >= g.c1 && c <= g.c2 && r >= g.r1 && r <= g.r2
}
