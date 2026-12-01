import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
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

export interface CellEditorProps {
  /** Endereço da célula onde a fórmula vive (ex.: "C2" ou "D2") */
  addr: string | null
  /** Valor atual da fórmula */
  value: string
  /** Mostra a fórmula dentro da célula (em edição ou em construção) em vez do resultado */
  showingFormula: boolean
  /** Permite digitar diretamente dentro da célula (input ativo) */
  editable: boolean
  /** Se o input interno da célula está montado e focado/editável */
  active: boolean
  inputRef: RefObject<HTMLInputElement>
  placeholder?: string
  onActivate: () => void
  onChange: (value: string, caret: number) => void
  onCaret: (caret: number) => void
  onCommit: () => void
  onFocus: () => void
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
  targets?: Pt[]
  pulseTargets?: boolean
  twoTapRange?: boolean
  editor: CellEditorProps
  /** Ativa a alça de preenchimento arrastável na seleção atual */
  canFill?: boolean
  /** Destaca suavemente a alça quando há linhas restantes para preencher */
  highlightFillHandle?: boolean
  /** Chamado ao soltar a alça de preenchimento cobrindo de r1 até r2 (base 0) */
  onFillRange?: (r1: number, r2: number) => void
  /** Chamado ao dar duplo clique na alça de preenchimento (autopreenchimento) */
  onAutoFill?: () => void
  /** Chamado ao digitar "=" com a célula selecionada no teclado */
  onTypeStart?: (ch: string) => void
  /** Balão flutuante de mensagens renderizado DENTRO da área da planilha */
  bubble?: ReactNode
}

const DESKTOP_COLS = 8
const MIN_ROWS = 16

export default function CalcGrid({
  def,
  data,
  sel,
  onSelect,
  overlay,
  rowState,
  tints,
  targets,
  pulseTargets,
  twoTapRange,
  editor,
  canFill,
  highlightFillHandle,
  onFillRange,
  onAutoFill,
  onTypeStart,
  bubble,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<{ anchor: Pt; last: Pt } | null>(null)
  const fillDrag = useRef<{ col: number; startR1: number; startR2: number; curRow: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [fillPreview, setFillPreview] = useState<{ col: number; r1: number; r2: number } | null>(null)

  const totalRows = Math.max(MIN_ROWS, data.cells.length + 6)
  const dataRows = def.rows.length
  const rng = sel ? selRng(sel) : null

  const cellAt = (el: Element | null): Pt | null => {
    const td = el?.closest('[data-c]') as HTMLElement | null
    if (!td) return null
    return { c: Number(td.dataset.c), r: Number(td.dataset.r) }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    // Não intercepta cliques dentro do balão flutuante nem dentro do editor da célula
    if ((e.target as Element).closest('[data-in-sheet-bubble]')) return
    if ((e.target as Element).closest('[data-cell-editor]')) return

    // Arraste da alça de preenchimento (canto inferior direito da seleção)
    if ((e.target as Element).closest('[data-fill-handle]') && canFill && rng) {
      e.preventDefault()
      e.stopPropagation()
      fillDrag.current = { col: rng.c2, startR1: rng.r1, startR2: rng.r2, curRow: rng.r2 }
      setFillPreview({ col: rng.c2, r1: rng.r1, r2: rng.r2 })
      setDragging(true)
      wrap.current?.setPointerCapture(e.pointerId)
      return
    }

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

    // 2 toques para intervalo (celular/tablet)
    const singlePrev = sel && sel.a.c === sel.f.c && sel.a.r === sel.f.r
    const extendTwoTap = Boolean(
      twoTapRange && singlePrev && sel && p.c === sel.a.c && p.r !== sel.a.r && p.r > 0 && sel.a.r > 0,
    )
    const anchor = (e.shiftKey && sel) || extendTwoTap ? sel!.a : p

    drag.current = { anchor, last: p }
    setDragging(true)
    wrap.current?.setPointerCapture(e.pointerId)
    onSelect({ a: anchor, f: p }, false)
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const fd = fillDrag.current
    if (fd) {
      const p = cellAt(document.elementFromPoint(e.clientX, e.clientY))
      if (!p || p.r < 1 || p.r === fd.curRow) return
      fd.curRow = p.r
      setFillPreview({
        col: fd.col,
        r1: Math.min(fd.startR1, p.r),
        r2: Math.max(fd.startR2, p.r),
      })
      return
    }

    const d = drag.current
    if (!d) return
    const p = cellAt(document.elementFromPoint(e.clientX, e.clientY))
    if (!p || (p.c === d.last.c && p.r === d.last.r)) return
    d.last = p
    onSelect({ a: d.anchor, f: p }, false)
  }

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const fd = fillDrag.current
    if (fd) {
      fillDrag.current = null
      setFillPreview(null)
      setDragging(false)
      try {
        wrap.current?.releasePointerCapture(e.pointerId)
      } catch {
        /* já liberado */
      }
      const r1 = Math.min(fd.startR1, fd.curRow)
      const r2 = Math.max(fd.startR2, fd.curRow)
      if (r1 !== fd.startR1 || r2 !== fd.startR2) {
        onFillRange?.(r1, r2)
      }
      return
    }

    const d = drag.current
    if (!d) return
    drag.current = null
    setDragging(false)
    try {
      wrap.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* já liberado */
    }
    onSelect({ a: d.anchor, f: d.last }, true)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('[data-in-sheet-bubble]')) return
    if ((e.target as Element).closest('[data-cell-editor]')) return
    if (e.key === '=' && onTypeStart) {
      e.preventDefault()
      onTypeStart('=')
      return
    }
    if (e.key === 'F2' && editor.editable) {
      e.preventDefault()
      editor.onActivate()
      return
    }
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
    const f = {
      c: Math.min(3, Math.max(0, cur.f.c + mv[0])),
      r: Math.min(totalRows - 1, Math.max(0, cur.f.r + mv[1])),
    }
    onSelect(e.shiftKey ? { a: cur.a, f } : { a: f, f }, false)
  }

  const colVis = (c: number) => {
    if (c < 4) return ''
    if (c < 6) return 'hidden sm:table-cell'
    return 'hidden lg:table-cell'
  }

  return (
    <div
      ref={wrap}
      className={`calc-grid-wrap relative flex-1 overflow-auto bg-white focus:outline-none ${dragging ? 'dragging' : ''} ${fillPreview ? 'cursor-crosshair' : ''}`}
      tabIndex={0}
      role="grid"
      aria-label="Planilha interativa do Calc. Selecione células, digite fórmulas na célula ou arraste a alça de preenchimento."
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
    >
      <div className="relative min-h-full pb-64 lg:pb-0">
        <table className="calc-grid-table w-full table-fixed text-xs sm:text-sm">
          <colgroup>
            <col className="w-9 sm:w-11" />
            <col className="lg:w-[132px]" />
            <col className="lg:w-[154px]" />
            <col className="lg:w-[138px]" />
            <col className="lg:w-[126px]" />
            <col className="hidden sm:table-column" />
            <col className="hidden sm:table-column" />
            <col className="hidden lg:table-column" />
            <col className="hidden lg:table-column" />
          </colgroup>
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 h-8 bg-[#eef3ef]" />
              {Array.from({ length: DESKTOP_COLS }, (_, c) => {
                const activeCol = !!rng && c >= rng.c1 && c <= rng.c2
                const isDataCol = c < 4
                return (
                  <th
                    key={c}
                    data-colhead={isDataCol ? c : undefined}
                    title={isDataCol ? `Clique para selecionar os dados da coluna ${colName(c)}` : undefined}
                    className={`sticky top-0 z-10 h-8 font-mono text-xs font-semibold transition-colors ${colVis(c)} ${
                      isDataCol ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      activeCol
                        ? 'bg-brand-light text-brand-dark'
                        : 'bg-[#eef3ef] text-muted hover:bg-brand-light/70 hover:text-brand-dark'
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
                    className={`sticky left-0 z-10 h-10 sm:h-9 font-mono text-xs font-medium transition-colors ${
                      state === 'used'
                        ? 'bg-brand text-white'
                        : activeRow
                          ? 'bg-brand-light text-brand-dark'
                          : 'bg-[#eef3ef] text-muted'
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
                  {Array.from({ length: DESKTOP_COLS }, (_, c) => {
                    const raw = c < 4 ? (data.cells[r]?.[c] ?? null) : null
                    const key = `${colName(c)}${r + 1}`
                    const ov = overlay[key]
                    const isEditorCell = editor.addr === key
                    const showLiveInput = isEditorCell && editor.editable && editor.active
                    const showLiveMirror = isEditorCell && editor.showingFormula && !showLiveInput && editor.value.length > 0

                    const isSel = !!rng && inRng(rng, c, r)
                    const topEdge = isSel && r === rng!.r1
                    const botEdge = isSel && r === rng!.r2
                    const leftEdge = isSel && c === rng!.c1
                    const rightEdge = isSel && c === rng!.c2
                    const isCorner = botEdge && rightEdge && !showLiveInput && !showLiveMirror

                    const inFillPrev = Boolean(
                      fillPreview && c === fillPreview.col && r >= fillPreview.r1 && r <= fillPreview.r2,
                    )

                    const tintIdx = tints.findIndex((t) => inRng(t, c, r))
                    const tint = tintIdx >= 0 ? TINTS[tintIdx % TINTS.length] : null
                    const isTarget = !!targets?.some((t) => t.c === c && t.r === r)
                    const isHeader = r === 0 && raw !== null

                    let text = ''
                    let num = false
                    if (ov && !showLiveInput && !showLiveMirror) {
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
                    if (!isSel && tint) edges.push(`inset 0 0 0 1px ${tint}80`)

                    const bg = inFillPrev
                      ? '#d9f0e1'
                      : isSel
                        ? '#E8F5EC'
                        : tint
                          ? `${tint}14`
                          : state === 'used' && c < 4 && r > 0
                            ? '#E8F5EC'
                            : isHeader
                              ? '#F6FAF7'
                              : undefined

                    const expandAlign = c === 3 ? 'right-0 lg:left-0 lg:right-auto' : 'left-0'

                    return (
                      <td
                        key={c}
                        data-c={c}
                        data-r={r}
                        role="gridcell"
                        aria-selected={isSel}
                        onDoubleClick={() => {
                          if (isEditorCell) editor.onActivate()
                        }}
                        className={`relative h-10 sm:h-9 px-2 sm:px-2.5 transition-colors ${
                          showLiveInput || showLiveMirror || isCorner ? 'overflow-visible' : 'truncate'
                        } ${showLiveInput || showLiveMirror ? 'z-20' : isCorner ? 'z-15' : ''} ${colVis(c)} ${
                          num ? 'text-right font-mono tabular-nums' : 'text-left'
                        } ${isHeader ? 'font-semibold text-ink' : ''} ${
                          state === 'ignored' && !ov && !isHeader && c < 4 ? 'text-muted/55' : ''
                        } ${ov?.tone === 'result' ? 'font-bold text-brand-dark' : ''} ${
                          ov?.tone === 'error' ? 'font-semibold text-danger' : ''
                        } ${pulseTargets && isTarget && !isSel && !ov && !showLiveInput ? 'cell-target-pulse' : ''}`}
                        style={{
                          backgroundColor: bg,
                          boxShadow: edges.length ? edges.join(', ') : undefined,
                          outline: inFillPrev ? '2px dashed #16834A' : undefined,
                          outlineOffset: inFillPrev ? -2 : undefined,
                        }}
                      >
                        {showLiveInput ? (
                          <div
                            data-cell-editor
                            className={`absolute top-0 bottom-0 z-30 flex items-center bg-white shadow-md ring-2 ring-brand ${expandAlign}`}
                            style={{
                              minWidth: '100%',
                              width: `${Math.max(12, editor.value.length + 3)}ch`,
                              maxWidth: 'min(420px, calc(100vw - 44px))',
                            }}
                          >
                            <input
                              ref={editor.inputRef}
                              value={editor.value}
                              onFocus={editor.onFocus}
                              onChange={(e) =>
                                editor.onChange(e.target.value, e.target.selectionStart ?? e.target.value.length)
                              }
                              onSelect={(e) => editor.onCaret(e.currentTarget.selectionStart ?? 0)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  editor.onCommit()
                                }
                              }}
                              spellCheck={false}
                              autoComplete="off"
                              autoCapitalize="off"
                              aria-label={`Editor da célula ${key}`}
                              placeholder={editor.placeholder}
                              className="h-full w-full bg-transparent px-2 font-mono text-xs font-medium text-ink focus:outline-none sm:text-sm"
                            />
                          </div>
                        ) : showLiveMirror ? (
                          <div
                            data-cell-editor
                            onClick={() => {
                              if (editor.editable) editor.onActivate()
                            }}
                            title="Clique para editar nesta célula"
                            className={`absolute top-0 bottom-0 z-25 flex items-center whitespace-nowrap bg-white px-2 font-mono text-xs font-medium text-brand-dark shadow-sm ring-2 ring-brand sm:text-sm ${expandAlign} ${
                              editor.editable ? 'cursor-text' : ''
                            }`}
                            style={{
                              minWidth: '100%',
                              maxWidth: 'min(420px, calc(100vw - 44px))',
                            }}
                          >
                            <span className="truncate">{editor.value}</span>
                          </div>
                        ) : (
                          <>
                            <span className="block truncate">{text}</span>
                            {isTarget && !text && !isSel && (
                              <span className="pointer-events-none absolute inset-1.5 rounded border border-dashed border-brand/45 bg-brand-light/25" />
                            )}
                            {isEditorCell && !text && !isTarget && editor.editable && (
                              <span className="pointer-events-none text-[11px] font-mono text-muted/60">=...</span>
                            )}
                          </>
                        )}

                        {/* Alça de preenchimento (arrastável e com duplo clique, igual ao Calc!) */}
                        {isCorner &&
                          (canFill ? (
                            <span
                              data-fill-handle
                              role="button"
                              tabIndex={0}
                              aria-label="Alça de preenchimento: arraste ou dê duplo clique para copiar a fórmula para as demais linhas"
                              title="Arraste a alça de preenchimento (ou dê duplo clique) para copiar a fórmula"
                              onDoubleClick={(e) => {
                                e.stopPropagation()
                                onAutoFill?.()
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  onAutoFill?.()
                                }
                              }}
                              className="absolute -bottom-3 -right-3 z-30 flex h-6 w-6 cursor-crosshair items-center justify-center"
                            >
                              <span
                                className={`h-2.5 w-2.5 rounded-[1px] border-[1.5px] border-white bg-brand shadow-sm transition-transform hover:scale-125 ${
                                  highlightFillHandle ? 'ring-4 ring-brand/30' : ''
                                }`}
                              />
                            </span>
                          ) : (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute -bottom-[3px] -right-[3px] z-10 h-2 w-2 rounded-[1px] border border-white bg-brand"
                            />
                          ))}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>

        {/* Mensagem flutuante DENTRO da planilha */}
        {bubble}
      </div>
    </div>
  )
}
