import type { Val } from './evaluate'

export interface Unit {
  kind: 'plain' | 'currency' | 'count'
  suffix?: string
  decimals?: number
}

export function fmtNumber(n: number, decimals?: number): string {
  if (decimals !== undefined) {
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
  }
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 10 }).format(n)
}

export function fmtVal(v: Val | null | undefined): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return fmtNumber(v)
  if (typeof v === 'boolean') return v ? 'VERDADEIRO' : 'FALSO'
  return v
}

export function fmtResult(v: Val, u?: Unit): string {
  if (typeof v !== 'number' || !u) return fmtVal(v)
  switch (u.kind) {
    case 'currency':
      return `R$ ${fmtNumber(v, 2)}`
    case 'count':
      return `${fmtNumber(v)} ${v === 1 ? 'registro' : 'registros'}`
    default:
      return u.suffix ? `${fmtNumber(v, u.decimals)} ${u.suffix}` : fmtNumber(v, u.decimals)
  }
}

export function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
}
