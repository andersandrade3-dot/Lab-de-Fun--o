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

export const TINTS = ['#2563EB', '#C2410C', '#7C3AED', '#0F766E', '#BE185D', '#A16207']

interface Props {
  def: SheetDef
  data: SheetData
  sel: Sel | null
  onSelect: (s: Sel, commit: boolean) => void
  overlay: Record<string, Overlay>
  rowState: Record<number, 'used' | 'ignored'>
  tints: Rng[]
  /** Células de destino sugeridas (ex.: C2:C5), destacadas discretamente */
  targets?: Pt[]
  disabled?: boolean
}

const EXTRA_ROWS = 2
const COLS = 4

export default function Spreadsheet({ def, data, sel, onSelect, overlay, rowState, tints, targets, disabled }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ anchor: Pt; last: Pt } | null>(null)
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
    const anchor = e.shiftKey && sel ? sel.a : p
    drag.current = { anchor, last: p }
    wrap.current?.setPointerCapture(e.pointerId)
    onSelect({ a: anchor, f: p }, false)
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const p = cellAt(document.elementFromPoint(e.clientX, e.clientY))
    if (!p || (p.c === d.last.c && p.r === d.last.r)) return
    d.last = p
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
  const single = rng && rng.c1 === rng.c2 && rng.r1 === rng.r2

  return (
    <div
      ref={wrap}
      className="sheet-wrap overflow-x-auto rounded-md border border-line bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      tabIndex={0}
      role="grid"
      aria-label="Planilha de demonstração. Use as setas para mover a seleção e Enter para usar o intervalo."
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <table className="w-full min-w-[340px] table-fixed border-collapse text-sm">
        <colgroup>
          <col style={{ width: 44 }} />
          {Array.from({ length: COLS }, (_, c) => (
            <col key={c} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="h-7 bg-[#EEF3EF]" />
            {Array.from({ length: COLS }, (_, c) => (
              <th
                key={c}
                data-colhead={c}
                title={`Selecionar os dados da coluna ${colName(c)}`}
                className={`h-7 cursor-pointer bg-[#EEF3EF] text-xs font-semibold text-muted hover:bg-brand-light ${
                  rng && c >= rng.c1 && c <= rng.c2 ? 'bg-brand-light text-brand-dark' : ''
                }`}
              >
                {colName(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: totalRows }, (_, r) => {
            const state = rowState[r]
            return (
              <tr key={r}>
                <th
                  className={`h-8 text-xs font-medium ${
                    state === 'used'
                      ? 'bg-brand text-white'
                      : rng && r >= rng.r1 && r <= rng.r2
                        ? 'bg-brand-light text-brand-dark'
                        : 'bg-[#EEF3EF] text-muted'
                  }`}
                >
                  {state === 'used' ? (
                    <span className="inline-flex items-center gap-0.5">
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
                  const isAnchor = !!sel && sel.a.c === c && sel.a.r === r
                  const tintIdx = tints.findIndex((t) => inRng(t, c, r))
                  const tint = tintIdx >= 0 ? TINTS[tintIdx % TINTS.length] : null
                  const isTarget = !!targets?.some((t) => t.c === c && t.r === r)
                  const isHeader = r === 0
                  let text = ''
                  let num = false
                  if (ov) {
                    text = ov.text
                    num = ov.tone === 'result' && /^[\d.,\sR$]/.test(ov.text)
                  } else if (typeof raw === 'number') {
                    text = fmtNumber(raw, def.decimals[c])
                    num = true
                  } else if (raw !== null) {
                    text = raw
                  }
                  const bg = isSel && !single ? '#E8F5EC' : tint ? `${tint}1A` : undefined
                  return (
                    <td
                      key={c}
                      data-c={c}
                      data-r={r}
                      role="gridcell"
                      aria-selected={isSel}
                      className={`relative h-8 truncate px-2 ${num ? 'text-right tabular-nums' : 'text-left'} ${
                        isHeader ? 'bg-[#F7FAF8] font-semibold' : ''
                      } ${state === 'ignored' && !ov ? 'text-muted/70' : ''} ${state === 'used' && !ov && !isHeader ? 'bg-brand-light' : ''} ${
                        ov?.tone === 'result' ? 'font-semibold text-brand-dark' : ''
                      } ${ov?.tone === 'error' ? 'font-semibold text-danger' : ''} ${isTarget && !ov && !isSel ? 'bg-[#FBFDFB]' : ''}`}
                      style={{
                        backgroundColor: bg,
                        boxShadow: isAnchor
                          ? 'inset 0 0 0 2px #16834A'
                          : isSel && !single
                            ? 'inset 0 0 0 1px #16834A55'
                            : tint
                              ? `inset 0 0 0 1px ${tint}88`
                              : undefined,
                        outline: isAnchor && single ? '2px solid #16834A' : undefined,
                        outlineOffset: -2,
                      }}
                    >
                      {text}
                      {isTarget && !text && (
                        <span className="pointer-events-none absolute inset-1 rounded-sm border border-dashed border-line" />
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
