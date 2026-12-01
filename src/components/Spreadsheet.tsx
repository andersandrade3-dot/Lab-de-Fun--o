import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { Check } from 'lucide-react'
import type { SheetDef } from '../content/modules'
import type { SheetData } from '../engine/validate'
import { colName, inRng, type Rng } from '../engine/refs'
import { fmtNumber } from '../engine/format'

export interface Pt {
  c: number
  r: number
}
export interface Sel {
  a: Pt
  f: Pt
}

export const selRng = (s: Sel): Rng => ({
  c1: Math.min(s.a.c, s.f.c),
  r1: Math.min(s.a.r, s.f.r),
  c2: Math.max(s.a.c, s.f.c),
  r2: Math.max(s.a.r, s.f.r),
})

export interface Overlay {
  text: string
  tone?: 'result' | 'error'
}

export const TINTS = ['#1D6FE0', '#C2560A', '#7C3AED', '#0E7C6B', '#B91C68', '#9A6700']

interface Props {
  def: SheetDef
  data: SheetData
  sel: Sel | null
  onSelect: (s: Sel, commit: boolean) => void
  overlay: Record<string, Overlay>
  rowState: Record<number, 'used' | 'ignored'>
  tints: Rng[]
  /** Células de destino (ex.: C2:C5 na função SE) */
  targets?: Pt[]
  /** Permite selecionar intervalo com 2 toques (início e fim), ideal para celular/tablet */
  twoTapRange?: boolean
  disabled?: boolean
}

const EXTRA_ROWS = 1
const COLS = 4

export default function Spreadsheet({
  def,
  data,
  sel,
  onSelect,
  overlay,
  rowState,
  tints,
  targets,
  twoTapRange,
  disabled,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ anchor: Pt; last: Pt; moved: boolean } | null>(null)
  const totalRows = data.cells.length + EXTRA_ROWS
  const dataRows = def.rows.length

  const cellAt = (el: Element | null): Pt | null => {
    const td = el?.closest('[data-c]') as HTMLElement | null
    if (!td) return null
    return { c: Number(td.dataset.c), r: Number(td.dataset.r) }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    const colHead = (e.target as Element).closest('[data-colhead]') as HTMLElement | null
    if (colHead) {
      e.preventDefault()
      const c = Number(colHead.dataset.colhead)
      onSelect({ a: { c, r: 1 }, f: { c, r: dataRows } }, true)
      return
    }
    const p = cellAt(e.target as Element)
    if (!p) return
    e.preventDefault()
    wrap.current?.focus({ preventScroll: true })

    // Dois toques no modo intervalo (celular/tablet): 1º toque marca início, 2º toque na mesma coluna fecha o intervalo
    const singlePrev = sel && sel.a.c === sel.f.c && sel.a.r === sel.f.r
    const extendTwoTap = Boolean(twoTapRange && singlePrev && sel && p.c === sel.a.c && p.r !== sel.a.r && p.r > 0 && sel.a.r > 0)
    const anchor = (e.shiftKey && sel) || extendTwoTap ? sel!.a : p

    drag.current = { anchor, last: p, moved: extendTwoTap }
    wrap.current?.setPointerCapture(e.pointerId)
    onSelect({ a: anchor, f: p }, false)
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const p = cellAt(document.elementFromPoint(e.clientX, e.clientY))
    if (!p || (p.c === d.last.c && p.r === d.last.r)) return
    d.last = p
    d.moved = true
    onSelect({ a: d.anchor, f: p }, false)
  }

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    try {
      wrap.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* já liberado */
    }
    onSelect({ a: d.anchor, f: d.last }, true)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    const cur = sel ?? { a: { c: 0, r: 1 }, f: { c: 0, r: 1 } }
    const d: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }
    if (e.key === 'Enter' && sel) {
      e.preventDefault()
      onSelect(sel, true)
      return
    }
    const mv = d[e.key]
    if (!mv) return
    e.preventDefault()
    const base = cur.f
    const f = {
      c: Math.min(COLS - 1, Math.max(0, base.c + mv[0])),
      r: Math.min(totalRows - 1, Math.max(0, base.r + mv[1])),
    }
    onSelect(e.shiftKey ? { a: cur.a, f } : { a: f, f }, false)
  }

  const rng = sel ? selRng(sel) : null

  return (
    <div
      ref={wrap}
      className="sheet-wrap overflow-x-auto bg-white focus:outline-none"
      tabIndex={0}
      role="grid"
      aria-label="Planilha interativa. Toque, arraste ou toque na letra da coluna para selecionar."
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
        <colgroup>
          <col className="w-9 sm:w-11" />
          {Array.from({ length: COLS }, (_, c) => (
            <col key={c} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="h-8 bg-[#F2F6F3]" />
            {Array.from({ length: COLS }, (_, c) => {
              const activeCol = !!rng && c >= rng.c1 && c <= rng.c2
              return (
                <th
                  key={c}
                  data-colhead={c}
                  title={`Toque para selecionar os dados da coluna ${colName(c)}`}
                  className={`h-8 cursor-pointer font-mono text-xs font-semibold transition-colors ${
                    activeCol
                      ? 'bg-brand-light text-brand-dark'
                      : 'bg-[#F2F6F3] text-muted hover:bg-brand-light/70 hover:text-brand-dark'
                  }`}
                >
                  {colName(c)}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: totalRows }, (_, r) => {
            const state = rowState[r]
            const activeRow = !!rng && r >= rng.r1 && r <= rng.r2
            return (
              <tr key={r}>
                <th
                  className={`h-10 sm:h-9 font-mono text-xs font-medium transition-colors ${
                    state === 'used'
                      ? 'bg-brand text-white'
                      : activeRow
                        ? 'bg-brand-light text-brand-dark'
                        : 'bg-[#F2F6F3] text-muted'
                  }`}
                >
                  {state === 'used' ? (
                    <span className="inline-flex items-center justify-center gap-0.5">
                      <Check size={11} aria-label="linha considerada" />
                      {r + 1}
                    </span>
                  ) : (
                    r + 1
                  )}
                </th>
                {Array.from({ length: COLS }, (_, c) => {
                  const raw = data.cells[r]?.[c] ?? null
                  const key = `${colName(c)}${r + 1}`
                  const ov = overlay[key]
                  const isSel = !!rng && inRng(rng, c, r)
                  const topEdge = isSel && r === rng!.r1
                  const botEdge = isSel && r === rng!.r2
                  const leftEdge = isSel && c === rng!.c1
                  const rightEdge = isSel && c === rng!.c2
                  const isCorner = botEdge && rightEdge

                  const tintIdx = tints.findIndex((t) => inRng(t, c, r))
                  const tint = tintIdx >= 0 ? TINTS[tintIdx % TINTS.length] : null
                  const isTarget = !!targets?.some((t) => t.c === c && t.r === r)
                  const isHeader = r === 0

                  let text = ''
                  let num = false
                  if (ov) {
                    text = ov.text
                    num = ov.tone === 'result' && /^[\d.,\sR$-]/.test(ov.text)
                  } else if (typeof raw === 'number') {
                    text = fmtNumber(raw, def.decimals[c])
                    num = true
                  } else if (raw !== null) {
                    text = raw
                  }

                  const edges: string[] = []
                  if (topEdge) edges.push('inset 0 2px 0 0 #16834A')
                  if (botEdge) edges.push('inset 0 -2px 0 0 #16834A')
                  if (leftEdge) edges.push('inset 2px 0 0 0 #16834A')
                  if (rightEdge) edges.push('inset -2px 0 0 0 #16834A')
                  if (!isSel && tint) edges.push(`inset 0 0 0 1px ${tint}77`)

                  const bg = isSel
                    ? '#E8F5EC'
                    : tint
                      ? `${tint}14`
                      : state === 'used' && !isHeader
                        ? '#E8F5EC'
                        : undefined

                  return (
                    <td
                      key={c}
                      data-c={c}
                      data-r={r}
                      role="gridcell"
                      aria-selected={isSel}
                      className={`relative h-10 sm:h-9 truncate px-2 sm:px-2.5 transition-colors ${
                        num ? 'text-right font-mono tabular-nums' : 'text-left'
                      } ${isHeader ? 'bg-[#F8FAF9] font-semibold text-ink' : ''} ${
                        state === 'ignored' && !ov && !isHeader ? 'text-muted/60' : ''
                      } ${ov?.tone === 'result' ? 'font-semibold text-brand-dark' : ''} ${
                        ov?.tone === 'error' ? 'font-semibold text-danger' : ''
                      }`}
                      style={{
                        backgroundColor: bg,
                        boxShadow: edges.length ? edges.join(', ') : undefined,
                      }}
                    >
                      {text}
                      {isTarget && !text && !isSel && (
                        <span className="pointer-events-none absolute inset-1.5 rounded border border-dashed border-brand/40 bg-brand-light/30" />
                      )}
                      {isCorner && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute -bottom-[3px] -right-[3px] z-10 h-2 w-2 rounded-[1px] border border-white bg-brand"
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
