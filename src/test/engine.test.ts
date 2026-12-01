import { describe, expect, it } from 'vitest'
import { MODULES, MODULE_LIST, buildSheet } from '../content/modules'
import { validate } from '../engine/validate'
import { shiftFormula, currentArg, formulaRanges, isPointingContext } from '../engine/guide'
import { parseFormula } from '../engine/parser'
import { evaluate } from '../engine/evaluate'

const run = (id: keyof typeof MODULES, which: 'demo' | 'practice', f: string, target: string | null = 'C2') => {
  const t = MODULES[id][which]
  return validate(f, t.spec, buildSheet(t.sheet), target)
}

describe('fórmulas esperadas dos módulos (demonstração)', () => {
  it('SE', () => {
    const r = run('se', 'demo', '=SE(B2<4;"ATENÇÃO";"REGULAR")')
    expect(r.ok).toBe(true)
    expect(r.value).toBe('REGULAR')
    expect(run('se', 'demo', '=SE(B3<4;"ATENÇÃO";"REGULAR")', 'C3').value).toBe('ATENÇÃO')
  })
  it('SOMASE', () => {
    const r = run('somase', 'demo', '=SOMASE(A2:A6;"A";B2:B6)', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(33)
    expect(r.trace && r.trace.fn !== 'SE' && r.trace.items.filter((i) => i.matched).map((i) => i.r + 1)).toEqual([2, 4])
  })
  it('SOMASES', () => {
    const r = run('somases', 'demo', '=SOMASES(C2:C6;A2:A6;"A";B2:B6;"Agosto")', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(180)
  })
  it('CONT.SE', () => {
    const r = run('contse', 'demo', '=CONT.SE(B2:B7;">=4")', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(3)
  })
  it('CONT.SES', () => {
    const r = run('contses', 'demo', '=CONT.SES(A2:A7;"A";B2:B7;"<4")', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(2)
  })
  it('MÉDIASE', () => {
    const r = run('mediase', 'demo', '=MÉDIASE(A2:A7;"A";B2:B7)', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(28)
  })
})

describe('práticas', () => {
  it('SE pH', () => expect(run('se', 'practice', '=SE(B2>=6,5;"OK";"CORRIGIR")').ok).toBe(true))
  it('SOMASE', () => expect(run('somase', 'practice', '=SOMASE(A2:A7;"B";C2:C7)', 'D2').value).toBe(54))
  it('SOMASES numérico', () => {
    const r = run('somases', 'practice', '=SOMASES(C2:C7;A2:A7;"B";B2:B7;2)', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(68)
  })
  it('CONT.SE decimal', () => expect(run('contse', 'practice', '=CONT.SE(B2:B7;"<26")', 'D2').value).toBe(3))
  it('CONT.SES três critérios', () => {
    const r = run('contses', 'practice', '=CONT.SES(A2:A8;"B";B2:B8;"Setembro";C2:C8;">=5")', 'D2')
    expect(r.ok).toBe(true)
    expect(r.value).toBe(2)
  })
  it('MÉDIASE', () => expect(run('mediase', 'practice', '=MÉDIASE(A2:A7;"B";B2:B7)', 'D2').value).toBe(260))
})

describe('equivalências aceitas', () => {
  it('minúsculas, sem acento, espaços, absolutas', () => {
    expect(run('mediase', 'demo', '= mediase( $A$2:$A$7 ; "A" ; $B$2:$B$7 )', 'D2').ok).toBe(true)
    expect(run('somase', 'demo', '=somase(A2:A6;"a";B2:B6)', 'D2').ok).toBe(true)
  })
  it('critério por referência de célula e com = explícito', () => {
    expect(run('somase', 'demo', '=SOMASE(A2:A6;A2;B2:B6)', 'D2').ok).toBe(true)
    expect(run('somase', 'demo', '=SOMASE(A2:A6;"=A";B2:B6)', 'D2').ok).toBe(true)
  })
  it('pares de critérios em outra ordem', () => {
    expect(run('somases', 'demo', '=SOMASES(C2:C6;B2:B6;"Agosto";A2:A6;"A")', 'D2').ok).toBe(true)
    expect(run('contses', 'demo', '=CONT.SES(B2:B7;"<4";A2:A7;"A")', 'D2').ok).toBe(true)
  })
  it('intervalo escrito de trás para frente', () => {
    expect(run('somase', 'demo', '=SOMASE(A6:A2;"A";B6:B2)', 'D2').ok).toBe(true)
  })
  it('SE com condição equivalente', () => {
    expect(run('se', 'demo', '=SE(4>B2;"ATENÇÃO";"REGULAR")').ok).toBe(true)
    expect(run('se', 'demo', '=SE(B2>=4;"REGULAR";"ATENÇÃO")').ok).toBe(true)
    expect(run('se', 'demo', '=SE($B$2<4;"ATENÇÃO";"REGULAR")').ok).toBe(true)
  })
})

describe('erros detectados', () => {
  it('sintaxe', () => {
    expect(run('somase', 'demo', 'SOMASE(A2:A6;"A";B2:B6)', 'D2').status).toBe('syntax')
    expect(run('somase', 'demo', '=SOMASE(A2:A6;"A";B2:B6', 'D2').status).toBe('syntax')
    expect(run('somase', 'demo', '=SOMASE(A2:A6,"A",B2:B6)', 'D2').messages[0].text).toMatch(/ponto e vírgula/)
    expect(run('somase', 'demo', '=SOMASE(A2:A6;A;B2:B6)', 'D2').messages[0].text).toMatch(/aspas/)
    expect(run('somase', 'demo', '=SOMASE(A2:A6;"A;B2:B6)', 'D2').messages[0].text).toMatch(/Aspas/)
  })
  it('função errada ou desconhecida', () => {
    expect(run('somase', 'demo', '=SOMASES(C2:C6;A2:A6;"A")', 'D2').status).toBe('function')
    const r = run('somase', 'demo', '=SOMA.SE(A2:A6;"A";B2:B6)', 'D2')
    expect(r.status).toBe('function')
    expect(r.messages[0].text).toMatch(/SOMASE/)
  })
  it('argumentos faltando', () => {
    expect(run('somase', 'demo', '=SOMASE(A2:A6;"A")', 'D2').status).toBe('args')
  })
  it('seleção: cabeçalho, coluna errada, intervalo curto', () => {
    const a = run('somase', 'demo', '=SOMASE(A1:A6;"A";B1:B6)', 'D2')
    expect(a.status).toBe('selection')
    expect(a.messages[0].text).toMatch(/cabeçalho/)
    const b = run('somase', 'demo', '=SOMASE(B2:B6;"A";A2:A6)', 'D2')
    expect(b.status).toBe('selection')
    const c = run('somase', 'demo', '=SOMASE(A2:A5;"A";B2:B5)', 'D2')
    expect(c.status).toBe('selection')
    expect(c.messages[0].text).toMatch(/deixou linhas de fora/)
  })
  it('SOMASES na ordem da SOMASE', () => {
    const r = run('somases', 'demo', '=SOMASES(A2:A6;"A";C2:C6;B2:B6;"Agosto")', 'D2')
    expect(r.status).toBe('selection')
  })
  it('critério errado', () => {
    expect(run('contse', 'demo', '=CONT.SE(B2:B7;">4")', 'D2').status).toBe('criteria')
    expect(run('contse', 'demo', '=CONT.SE(B2:B7;">3")', 'D2').status).toBe('criteria')
    expect(run('somase', 'demo', '=SOMASE(A2:A6;"B";B2:B6)', 'D2').status).toBe('criteria')
  })
  it('SE: alvo, texto e limite', () => {
    expect(run('se', 'demo', '=SE(B2<4;"ATENÇÃO";"REGULAR")', null).status).toBe('target')
    expect(run('se', 'demo', '=SE(B2<4;"Atenção";"REGULAR")').status).toBe('result')
    expect(run('se', 'demo', '=SE(B2<=4;"ATENÇÃO";"REGULAR")').status).toBe('criteria')
    expect(run('se', 'demo', '=SE(B3<4;"ATENÇÃO";"REGULAR")').status).toBe('selection')
    expect(run('se', 'demo', '=SE(6,2<4;"ATENÇÃO";"REGULAR")').status).toBe('selection')
    expect(run('se', 'demo', '=SE(B2<4;"ATENÇÃO")').status).toBe('args')
    expect(run('se', 'demo', '=SE(B2<4,"ATENÇÃO";"REGULAR")').status).toBe('syntax')
  })
  it('decimal com ponto no critério', () => {
    expect(() => parseFormula('=SE(B2>=6.5;"OK";"CORRIGIR")')).toThrow(/vírgula/)
  })
})

describe('utilitários', () => {
  it('shiftFormula', () => {
    expect(shiftFormula('=SE(B2<4;"B2";"X")', 2)).toBe('=SE(B4<4;"B2";"X")')
    expect(shiftFormula('=SE($B$2<4;B2;1)', 1)).toBe('=SE($B$2<4;B3;1)')
  })
  it('currentArg e contexto de apontamento', () => {
    expect(currentArg('=SOMASE(A2:A6;"A;"', 18)).toEqual({ fn: 'SOMASE', index: 1 })
    expect(currentArg('=SOMASE(A2:A6;"A";', 18)).toEqual({ fn: 'SOMASE', index: 2 })
    expect(isPointingContext('=SOMASE(', 8)).toBe(true)
    expect(isPointingContext('=SOMASE(A2:A6', 13)).toBe(false)
  })
  it('formulaRanges', () => {
    expect(formulaRanges('=SOMASE(A2:A6;"A";B2:B6)').length).toBe(2)
  })
  it('sem execução de código arbitrário', () => {
    expect(() => parseFormula('=alert(1)')).not.toThrow()
    expect(() => evaluate(parseFormula('=alert(1)'), () => null)).toThrow()
    expect(() => parseFormula('=constructor.constructor("x")()')).toThrow()
  })
  it('todos os módulos têm conteúdo completo', () => {
    expect(MODULE_LIST.length).toBe(6)
    for (const m of MODULE_LIST) {
      expect(m.syntax.args.length).toBeGreaterThan(1)
      expect(m.practice.hints.length).toBe(3)
      expect(m.demo.steps?.length).toBeGreaterThan(2)
    }
  })
})
