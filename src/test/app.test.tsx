// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { StudentProvider } from '../state/StudentContext'
import type { ModuleId } from '../content/modules'

beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn()
  HTMLElement.prototype.releasePointerCapture = vi.fn()
  window.scrollTo = vi.fn()
  window.print = vi.fn()
})

afterEach(() => {
  cleanup()
})

const nav = (hash: string) => {
  act(() => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

const cell = (c: number, r: number) => document.querySelector(`td[data-c="${c}"][data-r="${r}"]`) as HTMLElement

const tapCell = (el: HTMLElement) => {
  fireEvent.pointerDown(el, { pointerId: 1 })
  fireEvent.pointerUp(el.closest('.sheet-wrap') as HTMLElement, { pointerId: 1 })
}

const tapColumn = (c: number) => {
  const th = document.querySelector(`th[data-colhead="${c}"]`) as HTMLElement
  fireEvent.pointerDown(th, { pointerId: 1 })
}

const dragCells = (from: HTMLElement, to: HTMLElement) => {
  const wrap = from.closest('.sheet-wrap') as HTMLElement
  document.elementFromPoint = () => to
  fireEvent.pointerDown(from, { pointerId: 1 })
  fireEvent.pointerMove(wrap, { pointerId: 1, clientX: 5, clientY: 5 })
  fireEvent.pointerUp(wrap, { pointerId: 1 })
}

async function typeAndVerify(user: ReturnType<typeof userEvent.setup>, formula: string, clickTarget?: boolean) {
  if (clickTarget) tapCell(cell(2, 1))
  const input = screen.getByLabelText('Barra de fórmulas') as HTMLInputElement
  await user.clear(input)
  await user.click(input)
  await user.paste(formula)
  await user.keyboard('{Enter}')
}

async function completeModuleFree(
  user: ReturnType<typeof userEvent.setup>,
  id: ModuleId,
  demoFormula: string,
  demoExpectedText: RegExp,
  practiceFormula: string,
  practiceExpectedText: RegExp,
) {
  nav(`#/modulo/${id}/demonstracao`)
  await screen.findByLabelText('Barra de fórmulas')
  expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)

  await user.click(screen.getByRole('tab', { name: 'Digitar' }))
  await typeAndVerify(user, demoFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(demoExpectedText).length).toBeGreaterThan(0)
  // Ainda não habilita concluir sem o Desafio (prática orientada)
  expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)

  nav(`#/modulo/${id}/pratica`)
  await typeAndVerify(user, practiceFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(practiceExpectedText).length).toBeGreaterThan(0)

  const concluirBtns = screen.getAllByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement[]
  expect(concluirBtns.some((b) => !b.disabled)).toBe(true)
  await user.click(concluirBtns[0])
}

describe('fluxo completo da aplicação', () => {
  it('identificação, 6 módulos, toque/celular, conclusão, comprovante e persistência', async () => {
    localStorage.clear()
    nav('#/')
    const user = userEvent.setup()

    const { unmount } = render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )

    // 1. Identificação
    await screen.findByText('Identificação')
    await user.click(screen.getByRole('button', { name: /Iniciar laboratório/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/nome completo/i)

    await user.type(screen.getByLabelText('Nome completo'), 'Maria da Silva Santos')
    await user.type(screen.getByLabelText('Turma'), '2026.2 A')
    await user.click(screen.getByRole('button', { name: /Iniciar laboratório/ }))

    await screen.findByText('Funções do laboratório')
    expect(screen.getByText('Maria da Silva Santos')).toBeTruthy()
    expect(screen.getByText('Turma 2026.2 A')).toBeTruthy()
    expect(screen.getAllByText(/Acessar atividade/).length).toBe(6)
    expect(screen.getByRole('button', { name: /Comprovante bloqueado/ })).toBeTruthy()

    // Comprovante bloqueado redireciona ao painel
    nav('#/comprovante')
    await screen.findByText('Funções do laboratório')

    // 2. Módulo 1 – SE: abre direto no estúdio interativo + Guia rápido expansível + passos + cópia
    nav('#/modulo/se/demonstracao')
    await screen.findByLabelText('Barra de fórmulas')
    expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)

    // Abre guia rápido para verificar exemplos da Engenharia de Pesca
    await user.click(screen.getByRole('button', { name: /Guia rápido/ }))
    expect(screen.getByText(/Uso na Engenharia de Pesca/i)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Guia rápido/ }))

    const useBtn = () => screen.getByRole('button', { name: /^Usar |Selecione na planilha/ })
    tapCell(cell(0, 1))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/Escolha uma única célula/)

    tapCell(cell(2, 1))
    await user.click(useBtn())
    await user.click(screen.getByRole('button', { name: /Inserir =SE\(/ }))

    tapCell(cell(1, 2))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/B2/)
    tapCell(cell(1, 1))
    await user.click(useBtn())

    const stepInput = () => document.getElementById('step-input') as HTMLInputElement
    await user.type(stepInput(), '>4')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/não reproduz/)
    await user.clear(stepInput())
    await user.type(stepInput(), '<4')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))

    await user.type(stepInput(), 'atenção')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/Digite exatamente/)
    await user.clear(stepInput())
    await user.type(stepInput(), 'ATENÇÃO')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))

    await user.type(stepInput(), 'REGULAR')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B2<4;"ATENÇÃO";"REGULAR"')

    await user.click(screen.getByRole('button', { name: /Fechar \) e calcular/ }))
    await screen.findByText('Fórmula correta')
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B2<4;"ATENÇÃO";"REGULAR")')
    expect(cell(2, 1).textContent).toBe('REGULAR')
    await user.click(screen.getByRole('button', { name: /Copiar para as demais linhas/ }))
    expect(cell(2, 2).textContent).toBe('ATENÇÃO')
    expect(cell(2, 3).textContent).toBe('REGULAR')
    expect(cell(2, 4).textContent).toBe('ATENÇÃO')

    // Prática do SE: usa atalho de teclado de fórmula + toque na célula + erros + acerto
    await user.click(screen.getByRole('button', { name: /Ir para o Desafio/ }))
    await screen.findByText(/coluna Situação/)
    tapCell(cell(2, 1))
    await user.click(screen.getByRole('button', { name: '=SE(' }))
    tapCell(cell(1, 1))
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B2')

    await typeAndVerify(user, '=SE(B2>=6.5;"OK";"CORRIGIR")', false)
    expect(screen.getByText(/separador decimal é a vírgula/i)).toBeTruthy()
    await typeAndVerify(user, '=SE(B2>6,5;"OK";"CORRIGIR")', false)
    expect(screen.getByText('O teste lógico não reproduz a condição pedida')).toBeTruthy()
    await typeAndVerify(user, '=SE(B2>=6,5;"OK";"CORRIGIR")', false)
    await screen.findByText('Fórmula correta')

    // Concluir atividade do SE avança automaticamente para SOMASE
    await user.click(screen.getAllByRole('button', { name: /Concluir atividade/ })[0])
    await screen.findByText('=SOMASE')

    // 3. Módulo 2 – SOMASE: testa seleção por arraste (erro), 2 toques (celular!) e toque na letra da coluna
    dragCells(cell(0, 1), cell(0, 4))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/deixou linhas de fora/)

    // 2 toques no celular/tablet: toca A2, depois A6 -> seleciona A2:A6
    tapCell(cell(0, 1))
    tapCell(cell(0, 5))
    expect(useBtn().textContent).toContain('A2:A6')
    await user.click(useBtn())

    await user.type(document.getElementById('step-input') as HTMLInputElement, 'A')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))

    // 1 toque na letra B seleciona B2:B6
    tapColumn(1)
    expect(useBtn().textContent).toContain('B2:B6')
    await user.click(useBtn())

    await user.click(screen.getByRole('button', { name: /Fechar \) e calcular/ }))
    await screen.findByText('Fórmula correta')
    expect(screen.getAllByText('33 kg').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: /Ir para o Desafio/ }))
    await typeAndVerify(user, '=SOMASE(A2:A7;"B";C2:C7)')
    await screen.findByText('Fórmula correta')
    expect(screen.getAllByText('54 kg').length).toBeGreaterThan(0)
    await user.click(screen.getAllByRole('button', { name: /Concluir atividade/ })[0])

    // 4. Módulo 3 – SOMASES
    await completeModuleFree(
      user,
      'somases',
      '=SOMASES(C2:C6;A2:A6;"A";B2:B6;"Agosto")',
      /R\$ 180,00/,
      '=SOMASES(C2:C7;A2:A7;"B";B2:B7;2)',
      /68 kg/,
    )

    // 5. Módulo 4 – CONT.SE (confirma operadores no Guia rápido)
    nav('#/modulo/contse/sintaxe')
    await screen.findByText('Operadores de comparação')
    expect(screen.getByText('diferente de')).toBeTruthy()
    await completeModuleFree(
      user,
      'contse',
      '=CONT.SE(B2:B7;">=4")',
      /3 registros/,
      '=CONT.SE(B2:B7;"<26")',
      /3 registros/,
    )

    // 6. Módulo 5 – CONT.SES
    await completeModuleFree(
      user,
      'contses',
      '=CONT.SES(A2:A7;"A";B2:B7;"<4")',
      /2 registros/,
      '=CONT.SES(A2:A8;"B";B2:B8;"Setembro";C2:C8;">=5")',
      /2 registros/,
    )

    // 7. Módulo 6 – MÉDIASE -> redireciona para #/conclusao
    await completeModuleFree(
      user,
      'mediase',
      '=MÉDIASE(A2:A7;"A";B2:B7)',
      /28 °C/,
      '=MÉDIASE(A2:A7;"B";B2:B7)',
      /260 g/,
    )

    // 8. Tela de conclusão e comprovante
    await screen.findByText('Laboratório concluído')
    const verComprovante = await screen.findByRole('link', { name: /Ver comprovante/ })
    expect(verComprovante.getAttribute('href')).toBe('#/comprovante')
    nav('#/comprovante')

    await screen.findByText('COMPROVANTE DE CONCLUSÃO')
    expect(screen.getAllByText('Maria da Silva Santos').length).toBeGreaterThan(0)
    expect(screen.getByText('2026.2 A')).toBeTruthy()
    expect(screen.getByText(/2 horas de atividades práticas/)).toBeTruthy()
    expect(screen.getByText('Professor Anderson Andrade')).toBeTruthy()
    expect(screen.getByText(/Não possui validade de certificação profissional/)).toBeTruthy()
    const receiptCode = screen.getByText(/^LFC-\d{4}-[A-Z2-9]{6}$/).textContent!

    await user.click(screen.getByRole('button', { name: /Imprimir/ }))
    await user.click(screen.getByRole('button', { name: /Salvar em PDF/ }))
    expect(window.print).toHaveBeenCalledTimes(2)

    // 9. Acompanhamento
    nav('#/acompanhamento')
    await screen.findByText('Acompanhamento das atividades')
    expect(screen.getByText(/6 de 6 funções concluídas/)).toBeTruthy()
    expect(screen.getAllByText('=SE(B2<4;"ATENÇÃO";"REGULAR")').length).toBeGreaterThan(0)
    expect(screen.getAllByText('=MÉDIASE(A2:A7;"B";B2:B7)').length).toBeGreaterThan(0)

    // 10. Persistência após recarregar
    unmount()
    nav('#/comprovante')
    render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )
    await screen.findByText('COMPROVANTE DE CONCLUSÃO')
    expect(screen.getByText(receiptCode)).toBeTruthy()

    // 11. Trocar de estudante e recuperar progresso
    await user.click(screen.getByRole('button', { name: /Maria da Silva Santos/ }))
    await user.click(screen.getByRole('button', { name: /Sair e trocar de estudante/ }))
    await screen.findByText('Identificação')

    await user.type(screen.getByLabelText('Nome completo'), 'Maria da Silva Santos')
    await user.type(screen.getByLabelText('Turma'), '2026.2 A')
    await user.click(screen.getByRole('button', { name: /Iniciar laboratório/ }))
    await screen.findByText('Funções do laboratório')
    expect(screen.getByText('6 de 6 concluídas')).toBeTruthy()
  }, 30000)
})
