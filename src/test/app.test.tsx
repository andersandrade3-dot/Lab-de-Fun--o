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
  fireEvent.pointerUp(el.closest('.calc-grid-wrap') as HTMLElement, { pointerId: 1 })
}

const tapColumn = (c: number) => {
  const th = document.querySelector(`th[data-colhead="${c}"]`) as HTMLElement
  fireEvent.pointerDown(th, { pointerId: 1 })
}

const dragCells = (from: HTMLElement, to: HTMLElement) => {
  const wrap = from.closest('.calc-grid-wrap') as HTMLElement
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

async function completeSheetFree(
  user: ReturnType<typeof userEvent.setup>,
  id: ModuleId,
  demoFormula: string,
  demoExpectedText: RegExp,
  practiceFormula: string,
  practiceExpectedText: RegExp,
) {
  nav(`#/planilha/${id}/guiado`)
  const introBtn = screen.queryByRole('button', { name: /Praticar na planilha/ })
  if (introBtn) await user.click(introBtn)

  await user.click(screen.getByRole('tab', { name: 'Digitar' }))
  await typeAndVerify(user, demoFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(demoExpectedText).length).toBeGreaterThan(0)

  await user.click(screen.getByRole('button', { name: /Ir para o Desafio/ }))
  await typeAndVerify(user, practiceFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(practiceExpectedText).length).toBeGreaterThan(0)

  await user.click(screen.getByRole('button', { name: /Concluir/ }))
}

describe('simulador de planilha em tela cheia', () => {
  it('login -> popup sobre planilha -> mensagens dentro da planilha -> 6 abas -> comprovante', async () => {
    localStorage.clear()
    nav('#/')
    const user = userEvent.setup()

    const { unmount } = render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )

    // 1. Login
    await screen.findByText('Identificação')
    await user.click(screen.getByRole('button', { name: /Iniciar laboratório/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/nome completo/i)

    await user.type(screen.getByLabelText('Nome completo'), 'Maria da Silva Santos')
    await user.type(screen.getByLabelText('Turma'), '2026.2 A')
    await user.click(screen.getByRole('button', { name: /Iniciar laboratório/ }))

    // 2. Popup explicando o simulador com a planilha JÁ renderizada por trás
    await screen.findByText(/Olá, Maria!/i)
    expect(screen.getByRole('grid')).toBeTruthy()
    expect(screen.getByLabelText('Barra de fórmulas')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: /Abas das seis funções/ })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Começar na planilha/ }))
    expect(screen.queryByText(/Olá, Maria!/i)).toBeNull()

    // Comprovante bloqueado antes das 6 funções
    nav('#/comprovante')
    await screen.findByRole('grid')

    // 3. Aba 1 – SE: mensagem introdutória dentro da planilha -> passo a passo -> cópia -> desafio
    expect(screen.getByText(/Na Engenharia de Pesca:/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Praticar na planilha/ }))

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

    await user.type(stepInput(), 'ATENÇÃO')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    await user.type(stepInput(), 'REGULAR')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    // Fórmula em construção aparece espelhada dentro da própria célula C2!
    expect(cell(2, 1).textContent).toBe('=SE(B2<4;"ATENÇÃO";"REGULAR"')
    await user.click(screen.getByRole('button', { name: /Fechar \) e calcular/ }))

    await screen.findByText('Fórmula correta')
    expect(cell(2, 1).textContent).toBe('REGULAR')

    // Arrasta a alça de preenchimento de C2 até C4 (parcial) e depois até C5!
    const dragFillHandleTo = (targetCell: HTMLElement) => {
      const handle = document.querySelector('[data-fill-handle]') as HTMLElement
      expect(handle).toBeTruthy()
      const wrap = handle.closest('.calc-grid-wrap') as HTMLElement
      document.elementFromPoint = () => targetCell
      fireEvent.pointerDown(handle, { pointerId: 1 })
      fireEvent.pointerMove(wrap, { pointerId: 1, clientX: 5, clientY: 5 })
      fireEvent.pointerUp(wrap, { pointerId: 1 })
    }
    dragFillHandleTo(cell(2, 3))
    expect(cell(2, 2).textContent).toBe('ATENÇÃO')
    expect(cell(2, 3).textContent).toBe('REGULAR')
    expect(cell(2, 4).textContent).toBe('')

    dragFillHandleTo(cell(2, 4))
    expect(cell(2, 4).textContent).toBe('ATENÇÃO')

    // Ao clicar em C3 preenchida, a barra de fórmulas mostra a referência ajustada (B3)!
    tapCell(cell(2, 2))
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B3<4;"ATENÇÃO";"REGULAR")')

    // Desafio SE: clicar em C2 abre o editor DENTRO da célula C2 e espelha na barra de fórmulas!
    await user.click(screen.getByRole('button', { name: /Ir para o Desafio/ }))
    tapCell(cell(2, 1))
    const cellEditorC2 = screen.getByLabelText('Editor da célula C2') as HTMLInputElement
    await user.click(cellEditorC2)
    await user.paste('=SE(')
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(')
    tapCell(cell(1, 1))
    expect(cellEditorC2.value).toBe('=SE(B2')
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B2')

    await typeAndVerify(user, '=SE(B2>=6.5;"OK";"CORRIGIR")', false)
    expect(screen.getByText(/separador decimal é a vírgula/i)).toBeTruthy()
    // Erro de sintaxe mantém a fórmula visível dentro da célula
    expect(cell(2, 1).textContent).toBe('=SE(B2>=6.5;"OK";"CORRIGIR")')
    await typeAndVerify(user, '=SE(B2>=6,5;"OK";"CORRIGIR")', false)
    await screen.findByText('Fórmula correta')
    expect(cell(2, 1).textContent).toBe('OK')

    // Duplo clique na alça de preenchimento autopreenche C2:C5!
    const handlePractice = document.querySelector('[data-fill-handle]') as HTMLElement
    expect(handlePractice).toBeTruthy()
    fireEvent.doubleClick(handlePractice)
    expect(cell(2, 2).textContent).toBe('CORRIGIR')
    expect(cell(2, 3).textContent).toBe('OK')
    expect(cell(2, 4).textContent).toBe('CORRIGIR')

    // Conclui SE e já avança para a aba SOMASE
    await user.click(screen.getByRole('button', { name: /Concluir SE e avançar/ }))
    await screen.findByText('=SOMASE')

    // 4. Aba 2 – SOMASE: mensagem introdutória + arraste (erro) + 2 toques (celular) + clique na coluna
    await user.click(screen.getByRole('button', { name: /Praticar na planilha/ }))
    dragCells(cell(0, 1), cell(0, 4))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/deixou linhas de fora/)

    // 2 toques no celular (A2 depois A6 -> A2:A6)
    tapCell(cell(0, 1))
    tapCell(cell(0, 5))
    expect(useBtn().textContent).toContain('A2:A6')
    await user.click(useBtn())

    await user.type(document.getElementById('step-input') as HTMLInputElement, 'A')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))

    // 1 toque na letra B -> B2:B6
    tapColumn(1)
    expect(useBtn().textContent).toContain('B2:B6')
    await user.click(useBtn())

    await user.click(screen.getByRole('button', { name: /Fechar \) e calcular/ }))
    await screen.findByText('Fórmula correta')
    expect(screen.getAllByText('33 kg').length).toBeGreaterThan(0)

    // Desafio SOMASE: digitar diretamente DENTRO da célula D2 + clicar na coluna para inserir intervalo!
    await user.click(screen.getByRole('button', { name: /Ir para o Desafio/ }))
    tapCell(cell(3, 1))
    const cellEditorD2 = screen.getByLabelText('Editor da célula D2') as HTMLInputElement
    await user.click(cellEditorD2)
    await user.paste('=SOMASE(')
    tapColumn(0)
    expect(cellEditorD2.value).toBe('=SOMASE(A2:A7')
    await user.paste(';"B";')
    tapColumn(2)
    expect(cellEditorD2.value).toBe('=SOMASE(A2:A7;"B";C2:C7')
    await user.paste(')')
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SOMASE(A2:A7;"B";C2:C7)')
    await user.keyboard('{Enter}')
    await screen.findByText('Fórmula correta')
    expect(cell(3, 1).textContent).toBe('54 kg')
    await user.click(screen.getByRole('button', { name: /Concluir SOMASE e avançar/ }))

    // 5. Aba 3 – SOMASES
    await completeSheetFree(
      user,
      'somases',
      '=SOMASES(C2:C6;A2:A6;"A";B2:B6;"Agosto")',
      /R\$ 180,00/,
      '=SOMASES(C2:C7;A2:A7;"B";B2:B7;2)',
      /68 kg/,
    )

    // 6. Aba 4 – CONT.SE (verifica operadores na mensagem de sintaxe dentro da planilha)
    nav('#/planilha/contse/guiado')
    expect(screen.getByText('Operadores de comparação')).toBeTruthy()
    expect(screen.getByText('diferente de')).toBeTruthy()
    await completeSheetFree(
      user,
      'contse',
      '=CONT.SE(B2:B7;">=4")',
      /3 registros/,
      '=CONT.SE(B2:B7;"<26")',
      /3 registros/,
    )

    // 7. Aba 5 – CONT.SES
    await completeSheetFree(
      user,
      'contses',
      '=CONT.SES(A2:A7;"A";B2:B7;"<4")',
      /2 registros/,
      '=CONT.SES(A2:A8;"B";B2:B8;"Setembro";C2:C8;">=5")',
      /2 registros/,
    )

    // 8. Aba 6 – MÉDIASE -> conclui todas as 6 e abre o Comprovante
    await completeSheetFree(
      user,
      'mediase',
      '=MÉDIASE(A2:A7;"A";B2:B7)',
      /28 °C/,
      '=MÉDIASE(A2:A7;"B";B2:B7)',
      /260 g/,
    )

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

    // 9. Volta à planilha e abre modal de Acompanhamento
    nav('#/planilha/se/guiado')
    await screen.findByRole('grid')
    await user.click(screen.getByTitle('Acompanhamento das 6 funções'))
    await screen.findByText('Acompanhamento das atividades')
    expect(screen.getByText(/6 de 6 funções concluídas/)).toBeTruthy()
    expect(screen.getByText('=SE(B2<4;"ATENÇÃO";"REGULAR")')).toBeTruthy()
    expect(screen.getByText('=MÉDIASE(A2:A7;"B";B2:B7)')).toBeTruthy()

    // 10. Persistência após recarregar no comprovante
    unmount()
    nav('#/comprovante')
    render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )
    await screen.findByText('COMPROVANTE DE CONCLUSÃO')
    expect(screen.getByText(receiptCode)).toBeTruthy()
  }, 30000)
})
