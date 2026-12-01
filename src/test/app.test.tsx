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

const clickCell = (el: HTMLElement) => {
  fireEvent.pointerDown(el, { pointerId: 1 })
  fireEvent.pointerUp(el.closest('.sheet-wrap') as HTMLElement, { pointerId: 1 })
}

const dragCells = (from: HTMLElement, to: HTMLElement) => {
  const wrap = from.closest('.sheet-wrap') as HTMLElement
  document.elementFromPoint = () => to
  fireEvent.pointerDown(from, { pointerId: 1 })
  fireEvent.pointerMove(wrap, { pointerId: 1, clientX: 5, clientY: 5 })
  fireEvent.pointerUp(wrap, { pointerId: 1 })
}

async function typeAndVerify(user: ReturnType<typeof userEvent.setup>, formula: string, clickTarget?: boolean) {
  if (clickTarget) clickCell(cell(2, 1))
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
  nav(`#/modulo/${id}/explicacao`)
  await screen.findByText('Para que serve')
  expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)

  nav(`#/modulo/${id}/sintaxe`)
  await screen.findByText('Estrutura da fórmula')

  nav(`#/modulo/${id}/demonstracao`)
  await user.click(screen.getByRole('tab', { name: 'Digitar fórmula' }))
  await typeAndVerify(user, demoFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(demoExpectedText).length).toBeGreaterThan(0)
  // Ainda não habilita concluir sem a prática orientada
  expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)

  nav(`#/modulo/${id}/pratica`)
  await typeAndVerify(user, practiceFormula)
  await screen.findByText('Fórmula correta')
  expect(screen.getAllByText(practiceExpectedText).length).toBeGreaterThan(0)

  const concluir = screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement
  expect(concluir.disabled).toBe(false)
  await user.click(concluir)
}

describe('fluxo completo da aplicação', () => {
  it('identificação, 6 módulos, bloqueio/emissão do comprovante, acompanhamento e persistência', async () => {
    localStorage.clear()
    nav('#/')
    const user = userEvent.setup()

    const { unmount } = render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )

    // 1. Identificação do estudante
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

    // Tentar acessar comprovante diretamente antes de concluir redireciona ao painel
    nav('#/comprovante')
    await screen.findByText('Funções do laboratório')

    // 2. Módulo 1 – SE (modo por etapas + erros + copiar linhas + prática + clique inserindo referência)
    nav('#/modulo/se/explicacao')
    await screen.findByText('Para que serve')
    expect((screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement).disabled).toBe(true)
    nav('#/modulo/se/sintaxe')
    await screen.findByText('Estrutura da fórmula')
    nav('#/modulo/se/demonstracao')
    await screen.findByText('Classificar o oxigênio dissolvido')

    const useBtn = () => screen.getByRole('button', { name: /Usar a seleção|Selecione células/ })
    clickCell(cell(0, 1))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/Escolha uma única célula/)

    clickCell(cell(2, 1))
    await user.click(useBtn())
    await user.click(screen.getByRole('button', { name: /Inserir =SE\(/ }))

    clickCell(cell(1, 2))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/B2/)
    clickCell(cell(1, 1))
    await user.click(useBtn())

    const stepInput = () => screen.getByPlaceholderText(/<4|ATENÇÃO|REGULAR/) as HTMLInputElement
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

    await user.click(screen.getByRole('button', { name: /Fechar a fórmula/ }))
    await screen.findByText('Fórmula correta')
    expect((screen.getByLabelText('Barra de fórmulas') as HTMLInputElement).value).toBe('=SE(B2<4;"ATENÇÃO";"REGULAR")')
    expect(cell(2, 1).textContent).toBe('REGULAR')
    await user.click(screen.getByRole('button', { name: /Copiar a fórmula/ }))
    expect(cell(2, 2).textContent).toBe('ATENÇÃO')
    expect(cell(2, 3).textContent).toBe('REGULAR')
    expect(cell(2, 4).textContent).toBe('ATENÇÃO')

    // Prática do SE: inserção por clique na célula, erros e acerto
    nav('#/modulo/se/pratica')
    await screen.findByText('Classificar o pH da água')
    expect(screen.getAllByText(/coluna Situação/).length).toBeGreaterThan(1)
    clickCell(cell(2, 1))
    const bar = screen.getByLabelText('Barra de fórmulas') as HTMLInputElement
    await user.click(bar)
    await user.paste('=SE(')
    clickCell(cell(1, 1))
    expect(bar.value).toBe('=SE(B2')

    await typeAndVerify(user, '=SE(B2>=6.5;"OK";"CORRIGIR")', false)
    expect(screen.getByText(/separador decimal é a vírgula/i)).toBeTruthy()
    await typeAndVerify(user, '=SE(B2>6,5;"OK";"CORRIGIR")', false)
    expect(screen.getByText('O teste lógico não reproduz a condição pedida')).toBeTruthy()
    await typeAndVerify(user, '=SE(B2>=6,5;"OK";"CORRIGIR")', false)
    await screen.findByText('Fórmula correta')

    const concluirSe = screen.getByRole('button', { name: /Concluir atividade/ }) as HTMLButtonElement
    expect(concluirSe.disabled).toBe(false)
    await user.click(concluirSe)
    expect(screen.getByRole('link', { name: /Próxima função: SOMASE/ })).toBeTruthy()

    // 3. Módulo 2 – SOMASE (demonstração guiada com arrasto + prática)
    nav('#/modulo/somase/explicacao')
    await screen.findByText('Para que serve')
    nav('#/modulo/somase/sintaxe')
    await screen.findByText('Estrutura da fórmula')
    nav('#/modulo/somase/demonstracao')
    await screen.findByText('Total de ração do Viveiro A')

    // Arrasto incompleto A2:A5 (rows 1..4) -> erro
    dragCells(cell(0, 1), cell(0, 4))
    await user.click(useBtn())
    expect(screen.getByRole('alert').textContent).toMatch(/deixou linhas de fora/)

    // Arrasto correto A2:A6 (rows 1..5)
    dragCells(cell(0, 1), cell(0, 5))
    await user.click(useBtn())
    await user.type(screen.getByLabelText('critério'), 'A')
    await user.click(screen.getByRole('button', { name: /^Inserir$/ }))
    dragCells(cell(1, 1), cell(1, 5))
    await user.click(useBtn())
    await user.click(screen.getByRole('button', { name: /Fechar a fórmula/ }))
    await screen.findByText('Fórmula correta')
    expect(screen.getAllByText('33 kg').length).toBeGreaterThan(0)
    // Verifica destaque visual das linhas consideradas (linhas 2 e 4 -> r=1 e r=3)
    expect(cell(0, 1).className).toMatch(/bg-brand-light/)
    expect(cell(0, 3).className).toMatch(/bg-brand-light/)
    expect(cell(0, 2).className).toMatch(/text-muted/)

    nav('#/modulo/somase/pratica')
    await typeAndVerify(user, '=SOMASE(A2:A7;"B";C2:C7)')
    await screen.findByText('Fórmula correta')
    expect(screen.getAllByText('54 kg').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: /Concluir atividade/ }))

    // 4. Módulo 3 – SOMASES
    await completeModuleFree(
      user,
      'somases',
      '=SOMASES(C2:C6;A2:A6;"A";B2:B6;"Agosto")',
      /R\$ 180,00/,
      '=SOMASES(C2:C7;A2:A7;"B";B2:B7;2)',
      /68 kg/,
    )

    // 5. Módulo 4 – CONT.SE (confirma tabela de operadores na sintaxe)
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

    // 7. Módulo 6 – MÉDIASE -> ao concluir redireciona para #/conclusao
    await completeModuleFree(
      user,
      'mediase',
      '=MÉDIASE(A2:A7;"A";B2:B7)',
      /28 °C/,
      '=MÉDIASE(A2:A7;"B";B2:B7)',
      /260 g/,
    )

    // 8. Tela de conclusão e emissão automática do comprovante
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
    const codeEl = screen.getByText(/^LFC-\d{4}-[A-Z2-9]{6}$/)
    const receiptCode = codeEl.textContent

    await user.click(screen.getByRole('button', { name: /Imprimir/ }))
    await user.click(screen.getByRole('button', { name: /Salvar em PDF/ }))
    expect(window.print).toHaveBeenCalledTimes(2)

    // 9. Tela de acompanhamento
    nav('#/acompanhamento')
    await screen.findByText('Acompanhamento das atividades')
    expect(screen.getByText(/6 de 6 funções concluídas/)).toBeTruthy()
    expect(screen.getByText('=SE(B2<4;"ATENÇÃO";"REGULAR")')).toBeTruthy()
    expect(screen.getByText('=MÉDIASE(A2:A7;"B";B2:B7)')).toBeTruthy()

    // 10. Persistência após recarregar a página
    unmount()
    nav('#/comprovante')
    render(
      <StudentProvider>
        <App />
      </StudentProvider>,
    )
    await screen.findByText('COMPROVANTE DE CONCLUSÃO')
    expect(screen.getByText(receiptCode!)).toBeTruthy()

    // 11. Trocar de estudante e retornar recuperando progresso local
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
