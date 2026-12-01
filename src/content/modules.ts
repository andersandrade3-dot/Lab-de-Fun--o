import type { Cell, FnId } from '../engine/evaluate'
import type { Unit } from '../engine/format'
import type { Criterion, SheetData, TaskSpec } from '../engine/validate'

export type ModuleId = 'se' | 'somase' | 'somases' | 'contse' | 'contses' | 'mediase'

export const MODULE_ORDER: ModuleId[] = ['se', 'somase', 'somases', 'contse', 'contses', 'mediase']

export interface SheetDef {
  /** Quatro colunas (A–D). Texto vazio = coluna sem título. */
  headers: [string, string, string, string]
  rows: Cell[][]
  /** Casas decimais por coluna para exibição */
  decimals: (number | undefined)[]
  /** Célula onde aparece o resultado de funções de agregação (ex.: D2) */
  resultCell?: string
}

export type Step =
  | { kind: 'target'; prompt: string }
  | { kind: 'start'; prompt: string }
  | { kind: 'range'; prompt: string; expected: string; role: string }
  | { kind: 'condition'; prompt: string; placeholder: string }
  | { kind: 'literal'; prompt: string; label: string; literal: string }
  | { kind: 'criterion'; prompt: string; label: string; crit: Criterion; placeholder: string; ops?: boolean }
  | { kind: 'close'; prompt: string }

export interface TaskDef {
  title: string
  scenario: string
  challenge: string
  sheet: SheetDef
  spec: TaskSpec
  unit?: Unit
  steps?: Step[]
  hints: string[]
  resultNote: string
}

export interface SyntaxArg {
  name: string
  desc: string
  example: string
}

export interface ModuleDef {
  id: ModuleId
  fn: FnId
  /** Nome exibido */
  name: string
  step: number
  description: string
  objective: string
  explain: {
    purpose: string
    when: string[]
    fishery: string[]
    interpret: string
  }
  syntax: {
    args: SyntaxArg[]
    notes: string[]
    callout?: { title: string; text: string }
    operators?: { op: string; meaning: string; example: string }[]
  }
  demo: TaskDef
  practice: TaskDef
}

export function buildSheet(def: SheetDef): SheetData {
  const cells: Cell[][] = [def.headers.map((h) => (h === '' ? null : h))]
  for (const r of def.rows) cells.push([0, 1, 2, 3].map((c) => r[c] ?? null))
  return { cells }
}

const txt = (value: string, human: string, probes: (string | number)[]): Criterion => ({ value, human, probes })

const TEXT_PROBES_VIVEIRO = ['A', 'B', 'C', 'D', 'a', 'AB']
const OPS_NUM_PROBES = [0, 1.5, 2, 3, 3.9, 4, 4.1, 5, 6, 25, 25.5, 26, 26.5, 27]

// ---------------------------------------------------------------------------

const se: ModuleDef = {
  id: 'se',
  fn: 'SE',
  name: 'SE',
  step: 1,
  description: 'Testa uma condição e devolve um resultado quando ela é verdadeira e outro quando é falsa.',
  objective: 'Realizar testes lógicos e apresentar resultados diferentes de acordo com uma condição.',
  explain: {
    purpose:
      'A função SE permite verificar uma condição. Se ela for verdadeira, apresenta um resultado. Caso seja falsa, apresenta outro.',
    when: [
      'Quando cada linha da tabela precisa ser classificada em duas situações, como "dentro do padrão" e "fora do padrão".',
      'Quando um valor medido deve gerar um alerta ao passar de um limite.',
      'Quando é preciso marcar os registros que merecem atenção antes de resumir os dados.',
    ],
    fishery: [
      'Sinalizar viveiros cujo oxigênio dissolvido está abaixo do limite adotado para o cultivo.',
      'Identificar dias em que a temperatura da água saiu da faixa recomendada para a espécie.',
      'Marcar lotes com mortalidade diária acima do aceitável para investigar a causa.',
    ],
    interpret:
      'O resultado é sempre um dos dois valores que você escreveu na fórmula. Se aparecer o valor_se_verdadeiro, a condição foi atendida naquela linha. Se aparecer o valor_se_falso, não foi.',
  },
  syntax: {
    args: [
      { name: 'teste_lógico', desc: 'Condição que será analisada. Compara uma célula com um valor, por exemplo B2<4.', example: 'B2<4' },
      { name: 'valor_se_verdadeiro', desc: 'Resultado apresentado quando a condição for atendida. Textos ficam entre aspas.', example: '"ATENÇÃO"' },
      { name: 'valor_se_falso', desc: 'Resultado apresentado quando a condição não for atendida.', example: '"REGULAR"' },
    ],
    notes: [
      'Os três argumentos são separados por ponto e vírgula (;).',
      'Textos devem estar entre aspas retas ("assim"). Números e referências de células não levam aspas.',
      'Operadores de comparação: > maior, < menor, >= maior ou igual, <= menor ou igual, = igual e <> diferente.',
      'Ao copiar a fórmula para as linhas de baixo, a referência B2 vira B3, B4... automaticamente.',
    ],
  },
  demo: {
    title: 'Classificar o oxigênio dissolvido',
    scenario: 'Quatro viveiros tiveram o oxigênio dissolvido medido pela manhã. Neste exercício, o limite adotado é 4 mg/L.',
    challenge: 'Identifique quais registros apresentam oxigênio inferior a 4 mg/L: escreva "ATENÇÃO" para esses casos e "REGULAR" para os demais.',
    sheet: {
      headers: ['Viveiro', 'Oxigênio (mg/L)', 'Classificação', ''],
      rows: [
        ['A', 6.2],
        ['B', 3.1],
        ['C', 5.4],
        ['D', 2.8],
      ],
      decimals: [undefined, 1],
    },
    spec: {
      kind: 'se',
      targetCol: 2,
      targetRows: [1, 2, 3, 4],
      testCol: 1,
      probes: [0, 2.8, 3.9, 3.99, 4, 4.01, 4.1, 6.2, 10],
      test: (v) => v < 4,
      trueText: 'ATENÇÃO',
      falseText: 'REGULAR',
      human: 'oxigênio inferior a 4 mg/L deve resultar em "ATENÇÃO"; os demais, em "REGULAR"',
    },
    steps: [
      { kind: 'target', prompt: 'Selecione a célula onde deverá aparecer a classificação. Clique em C2 (primeira linha de dados).' },
      { kind: 'start', prompt: 'Comece a fórmula digitando =SE( — use o botão abaixo para inseri-la.' },
      { kind: 'range', prompt: 'Selecione a célula que contém o valor de oxigênio (B2).', expected: 'testCell', role: 'o valor de oxigênio' },
      { kind: 'condition', prompt: 'Complete a condição com o operador e o limite: o oxigênio deve ser inferior a 4, então digite <4.', placeholder: '<4' },
      { kind: 'literal', prompt: 'Informe o resultado quando a condição for verdadeira: ATENÇÃO.', label: 'valor_se_verdadeiro', literal: 'ATENÇÃO' },
      { kind: 'literal', prompt: 'Informe o resultado quando a condição for falsa: REGULAR.', label: 'valor_se_falso', literal: 'REGULAR' },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado é um texto (ATENÇÃO ou REGULAR).',
  },
  practice: {
    title: 'Classificar o pH da água',
    scenario: 'O pH da água de quatro viveiros foi medido. Neste exercício, o limite adotado é 6,5.',
    challenge:
      'Na coluna Situação, escreva "OK" quando o pH for maior ou igual a 6,5 e "CORRIGIR" quando for menor. Faça a fórmula na primeira linha de dados e, depois, copie-a para as demais.',
    sheet: {
      headers: ['Viveiro', 'pH da água', 'Situação', ''],
      rows: [
        ['A', 7.2],
        ['B', 6.1],
        ['C', 6.8],
        ['D', 5.9],
      ],
      decimals: [undefined, 1],
    },
    spec: {
      kind: 'se',
      targetCol: 2,
      targetRows: [1, 2, 3, 4],
      testCol: 1,
      probes: [0, 5.9, 6.4, 6.49, 6.5, 6.51, 6.6, 7.2, 14],
      test: (v) => v >= 6.5,
      trueText: 'OK',
      falseText: 'CORRIGIR',
      human: 'pH maior ou igual a 6,5 deve resultar em "OK"; menor, em "CORRIGIR"',
    },
    hints: [
      'Clique em C2 para escolher onde a fórmula ficará e, em seguida, digite na barra de fórmulas. Você pode clicar em B2 para inserir a referência.',
      'O teste lógico compara o pH (célula B2) com o limite. O pH deve ser maior ou igual a 6,5: B2>=6,5. Lembre-se de que o decimal usa vírgula.',
      'Estrutura: =SE(teste; valor_se_verdadeiro; valor_se_falso), com os textos entre aspas.',
    ],
    resultNote: 'O resultado é um texto (OK ou CORRIGIR).',
  },
}

// ---------------------------------------------------------------------------

const somase: ModuleDef = {
  id: 'somase',
  fn: 'SOMASE',
  name: 'SOMASE',
  step: 2,
  description: 'Soma apenas os valores de um intervalo que atendem a uma condição.',
  objective: 'Somar valores que atendem a um determinado critério.',
  explain: {
    purpose: 'A função SOMASE permite somar valores de um intervalo somente quando uma condição é atendida.',
    when: [
      'Quando a tabela mistura vários viveiros, lotes ou dias e você precisa do total de apenas um deles.',
      'Quando existe uma coluna de nomes ou categorias e outra de quantidades a somar.',
      'Quando o critério é uma única condição. Para duas ou mais condições, use a SOMASES.',
    ],
    fishery: [
      'Total de ração fornecida a um viveiro específico ao longo da semana.',
      'Total de peixes despescados de um lote em uma tabela com vários lotes.',
      'Total de horas de aeração acionadas em um determinado tanque.',
    ],
    interpret:
      'O resultado é o total apenas das linhas que atenderam ao critério. As demais linhas continuam na tabela, mas não entram na soma.',
  },
  syntax: {
    args: [
      { name: 'intervalo', desc: 'Onde a condição será procurada (por exemplo, a coluna com os nomes dos viveiros).', example: 'A2:A6' },
      { name: 'critério', desc: 'Condição que deverá ser atendida. Textos e condições ficam entre aspas.', example: '"A"' },
      { name: 'intervalo_soma', desc: 'Valores que serão somados nas linhas em que o critério for atendido.', example: 'B2:B6' },
    ],
    notes: [
      'O intervalo e o intervalo_soma devem ter o mesmo número de linhas e começar na mesma linha.',
      'Não inclua o cabeçalho (linha 1) nos intervalos: selecione só os dados.',
      'O critério pode ser um texto ("A"), um número (2) ou uma condição (">10").',
    ],
  },
  demo: {
    title: 'Total de ração do Viveiro A',
    scenario: 'A tabela registra a ração fornecida a cada viveiro em cinco arraçoamentos.',
    challenge: 'Descubra a quantidade total de ração fornecida ao Viveiro A.',
    sheet: {
      headers: ['Viveiro', 'Ração fornecida (kg)', '', 'Resultado'],
      rows: [
        ['A', 15],
        ['B', 20],
        ['A', 18],
        ['C', 12],
        ['B', 22],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'SOMASE',
      valueRange: 'B2:B6',
      valueLabel: 'os valores que serão somados (ração fornecida)',
      pairs: [{ range: 'A2:A6', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO) }],
      expected: 33,
    },
    unit: { kind: 'plain', suffix: 'kg' },
    steps: [
      { kind: 'range', prompt: 'Selecione o intervalo onde estão os nomes dos viveiros.', expected: 'A2:A6', role: 'o intervalo onde estão os nomes dos viveiros' },
      { kind: 'criterion', prompt: 'Informe o critério que deseja localizar.', label: 'critério', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO), placeholder: 'A' },
      { kind: 'range', prompt: 'Agora selecione os valores que deseja somar.', expected: 'B2:B6', role: 'os valores que serão somados (ração fornecida)' },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado está em quilogramas (kg), a mesma unidade da coluna somada.',
  },
  practice: {
    title: 'Total de ração do Viveiro B',
    scenario: 'Agora a tabela tem uma coluna a mais: o dia do arraçoamento. A ração fica na coluna C.',
    challenge: 'Calcule o total de ração fornecida ao Viveiro B.',
    sheet: {
      headers: ['Viveiro', 'Dia', 'Ração (kg)', 'Resultado'],
      rows: [
        ['A', 'Segunda', 12],
        ['B', 'Segunda', 18],
        ['B', 'Terça', 20],
        ['A', 'Terça', 14],
        ['C', 'Terça', 10],
        ['B', 'Quarta', 16],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'SOMASE',
      valueRange: 'C2:C7',
      valueLabel: 'os valores que serão somados (ração)',
      pairs: [{ range: 'A2:A7', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('B', 'Viveiro B', TEXT_PROBES_VIVEIRO) }],
      expected: 54,
    },
    unit: { kind: 'plain', suffix: 'kg' },
    hints: [
      'Clique na barra de fórmulas e digite =SOMASE( . A dica de argumentos mostra o que informar a cada passo.',
      'Primeiro argumento: onde estão os nomes dos viveiros (coluna A, da linha 2 à 7). Segundo: o critério "B". Terceiro: a coluna da ração (C, linhas 2 a 7).',
      'Estrutura: =SOMASE(intervalo; critério; intervalo_soma). Observe que o intervalo de soma agora é a coluna C, e não a B.',
    ],
    resultNote: 'O resultado está em quilogramas (kg).',
  },
}

// ---------------------------------------------------------------------------

const somases: ModuleDef = {
  id: 'somases',
  fn: 'SOMASES',
  name: 'SOMASES',
  step: 3,
  description: 'Soma valores que atendem a duas ou mais condições ao mesmo tempo.',
  objective: 'Realizar uma soma considerando dois ou mais critérios simultaneamente.',
  explain: {
    purpose: 'A função SOMASES permite somar valores somente quando todos os critérios estabelecidos são atendidos.',
    when: [
      'Quando o total depende de mais de uma característica, como o viveiro e o mês.',
      'Quando a SOMASE não basta porque existem duas ou mais condições para cruzar.',
      'Quando cada condição olha para uma coluna diferente da tabela.',
    ],
    fishery: [
      'Custo total com ração de um viveiro em um mês específico.',
      'Quantidade de calcário aplicada em um tanque durante uma semana.',
      'Biomassa despescada de um lote em determinada data.',
    ],
    interpret:
      'Uma linha só entra na soma se atender a todas as condições. Se atender apenas a uma delas, é ignorada.',
  },
  syntax: {
    args: [
      { name: 'intervalo_soma', desc: 'Valores que serão somados. É o primeiro argumento.', example: 'C2:C6' },
      { name: 'intervalo_critério1', desc: 'Onde será procurada a primeira condição.', example: 'A2:A6' },
      { name: 'critério1', desc: 'Primeira condição que deverá ser atendida.', example: '"A"' },
      { name: 'intervalo_critério2', desc: 'Onde será procurada a segunda condição.', example: 'B2:B6' },
      { name: 'critério2', desc: 'Segunda condição que deverá ser atendida.', example: '"Agosto"' },
    ],
    notes: [
      'Todos os intervalos devem ter o mesmo tamanho.',
      'É possível acrescentar mais pares de intervalo_critério e critério.',
      'Todas as condições precisam ser verdadeiras na mesma linha para que o valor seja somado (é um "E" lógico).',
    ],
    callout: {
      title: 'Atenção à ordem dos argumentos',
      text: 'Diferentemente da SOMASE, na SOMASES o intervalo de soma aparece primeiro. Na SOMASE ele é o último argumento.',
    },
  },
  demo: {
    title: 'Custo do Viveiro A em agosto',
    scenario: 'A tabela traz os custos lançados por viveiro e por mês.',
    challenge: 'Calcule o custo total do Viveiro A durante o mês de agosto.',
    sheet: {
      headers: ['Viveiro', 'Mês', 'Custo (R$)', 'Resultado'],
      rows: [
        ['A', 'Agosto', 100],
        ['B', 'Agosto', 150],
        ['A', 'Setembro', 120],
        ['A', 'Agosto', 80],
        ['B', 'Setembro', 110],
      ],
      decimals: [undefined, undefined, 2],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'SOMASES',
      valueRange: 'C2:C6',
      valueLabel: 'os valores que serão somados (custo)',
      pairs: [
        { range: 'A2:A6', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO) },
        { range: 'B2:B6', label: 'o intervalo onde estão os meses', crit: txt('Agosto', 'mês de Agosto', ['Agosto', 'agosto', 'Setembro', 'Ago', 'AgostoX']) },
      ],
      expected: 180,
    },
    unit: { kind: 'currency' },
    steps: [
      { kind: 'range', prompt: 'Selecione o intervalo de soma: os valores de custo que serão somados.', expected: 'C2:C6', role: 'os valores que serão somados (custo)' },
      { kind: 'range', prompt: 'Selecione o intervalo do primeiro critério: os nomes dos viveiros.', expected: 'A2:A6', role: 'o intervalo onde estão os nomes dos viveiros' },
      { kind: 'criterion', prompt: 'Informe o primeiro critério: qual viveiro?', label: 'critério1', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO), placeholder: 'A' },
      { kind: 'range', prompt: 'Selecione o intervalo do segundo critério: os meses.', expected: 'B2:B6', role: 'o intervalo onde estão os meses' },
      { kind: 'criterion', prompt: 'Informe o segundo critério: qual mês?', label: 'critério2', crit: txt('Agosto', 'mês de Agosto', ['Agosto', 'agosto', 'Setembro', 'Ago', 'AgostoX']), placeholder: 'Agosto' },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado é um valor em reais (R$).',
  },
  practice: {
    title: 'Ração do Viveiro B na semana 2',
    scenario: 'A tabela registra a ração fornecida por viveiro e por semana. Aqui o segundo critério é um número.',
    challenge: 'Calcule o total de ração fornecida ao Viveiro B na semana 2.',
    sheet: {
      headers: ['Viveiro', 'Semana', 'Ração (kg)', 'Resultado'],
      rows: [
        ['A', 1, 40],
        ['B', 1, 35],
        ['B', 2, 38],
        ['A', 2, 42],
        ['B', 2, 30],
        ['C', 2, 28],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'SOMASES',
      valueRange: 'C2:C7',
      valueLabel: 'os valores que serão somados (ração)',
      pairs: [
        { range: 'A2:A7', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('B', 'Viveiro B', TEXT_PROBES_VIVEIRO) },
        { range: 'B2:B7', label: 'o intervalo onde estão as semanas', crit: { value: 2, human: 'semana igual a 2', probes: [0, 1, 2, 3, 4, 2.5] } },
      ],
      expected: 68,
    },
    unit: { kind: 'plain', suffix: 'kg' },
    hints: [
      'Lembre-se: na SOMASES o intervalo de soma (ração, coluna C) vem primeiro.',
      'Depois, informe os pares: intervalo dos viveiros + "B", e intervalo das semanas + 2. Número não precisa de aspas.',
      'Estrutura: =SOMASES(intervalo_soma; intervalo_critério1; critério1; intervalo_critério2; critério2).',
    ],
    resultNote: 'O resultado está em quilogramas (kg).',
  },
}

// ---------------------------------------------------------------------------

const contse: ModuleDef = {
  id: 'contse',
  fn: 'CONT.SE',
  name: 'CONT.SE',
  step: 4,
  description: 'Conta quantos registros de um intervalo atendem a uma condição.',
  objective: 'Contar quantos registros atendem a uma condição.',
  explain: {
    purpose: 'A função CONT.SE conta quantas células de um intervalo atendem a determinado critério.',
    when: [
      'Quando a pergunta é "quantas vezes aconteceu?" e não "quanto deu no total?".',
      'Quando é preciso contar ocorrências acima ou abaixo de um limite.',
      'Quando é preciso saber quantos registros pertencem a um viveiro ou categoria.',
    ],
    fishery: [
      'Quantos dias a mortalidade foi igual ou superior a um valor de alerta.',
      'Quantas medições de temperatura ficaram abaixo da faixa recomendada.',
      'Quantas despescas foram feitas em um determinado viveiro.',
    ],
    interpret:
      'O resultado é um número de registros, não uma soma de valores. Por exemplo, 3 significa que três linhas atenderam ao critério.',
  },
  syntax: {
    args: [
      { name: 'intervalo', desc: 'Onde os registros serão contados.', example: 'B2:B7' },
      { name: 'critério', desc: 'Condição que cada célula deve atender. Combina um operador e um valor, entre aspas.', example: '">=4"' },
    ],
    notes: [
      'Condições com operador vão entre aspas: ">=4", "<26", "<>A".',
      'Sem operador, o critério significa "igual a": "A" é o mesmo que "=A".',
      'Decimais usam vírgula dentro do critério: "<6,5".',
    ],
    operators: [
      { op: '>', meaning: 'maior que', example: '">4"' },
      { op: '<', meaning: 'menor que', example: '"<4"' },
      { op: '>=', meaning: 'maior ou igual', example: '">=4"' },
      { op: '<=', meaning: 'menor ou igual', example: '"<=4"' },
      { op: '=', meaning: 'igual a', example: '"=4"' },
      { op: '<>', meaning: 'diferente de', example: '"<>4"' },
    ],
  },
  demo: {
    title: 'Dias com mortalidade alta',
    scenario: 'A tabela traz a mortalidade diária registrada em seis lançamentos.',
    challenge: 'Descubra quantos registros apresentam mortalidade igual ou superior a 4.',
    sheet: {
      headers: ['Viveiro', 'Mortalidade diária', '', 'Resultado'],
      rows: [
        ['A', 2],
        ['B', 5],
        ['A', 1],
        ['C', 4],
        ['B', 6],
        ['A', 3],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'CONT.SE',
      valueRange: null,
      valueLabel: '',
      pairs: [{ range: 'B2:B7', label: 'o intervalo com os valores de mortalidade', crit: txt('>=4', 'mortalidade igual ou superior a 4', OPS_NUM_PROBES) }],
      expected: 3,
    },
    unit: { kind: 'count' },
    steps: [
      { kind: 'range', prompt: 'Selecione o intervalo com os valores de mortalidade que serão avaliados.', expected: 'B2:B7', role: 'o intervalo com os valores de mortalidade' },
      { kind: 'criterion', prompt: 'Defina o critério: escolha o operador e o número. Queremos igual ou superior a 4.', label: 'critério', crit: txt('>=4', 'mortalidade igual ou superior a 4', OPS_NUM_PROBES), placeholder: '>=4', ops: true },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado é uma contagem de registros, não uma soma dos valores.',
  },
  practice: {
    title: 'Medições de temperatura abaixo da faixa',
    scenario: 'A tabela traz seis medições de temperatura da água. Neste exercício, o limite inferior adotado é 26 °C.',
    challenge: 'Conte quantas medições apresentam temperatura inferior a 26 °C.',
    sheet: {
      headers: ['Viveiro', 'Temperatura (°C)', '', 'Resultado'],
      rows: [
        ['A', 27.5],
        ['B', 25],
        ['C', 26],
        ['A', 24.5],
        ['B', 28],
        ['C', 25.5],
      ],
      decimals: [undefined, 1],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'CONT.SE',
      valueRange: null,
      valueLabel: '',
      pairs: [{ range: 'B2:B7', label: 'o intervalo com as temperaturas', crit: txt('<26', 'temperatura inferior a 26', OPS_NUM_PROBES) }],
      expected: 3,
    },
    unit: { kind: 'count' },
    hints: [
      'Digite =CONT.SE( e selecione as temperaturas (coluna B, linhas 2 a 7).',
      'O segundo argumento é a condição entre aspas: um operador seguido do número.',
      'Inferior a 26 significa estritamente menor: "<26". A medição de exatamente 26 não entra na contagem.',
    ],
    resultNote: 'O resultado é uma contagem de registros.',
  },
}

// ---------------------------------------------------------------------------

const contses: ModuleDef = {
  id: 'contses',
  fn: 'CONT.SES',
  name: 'CONT.SES',
  step: 5,
  description: 'Conta registros que atendem a duas ou mais condições ao mesmo tempo.',
  objective: 'Contar registros que atendem a dois ou mais critérios simultaneamente.',
  explain: {
    purpose: 'A função CONT.SES permite contar registros considerando várias condições ao mesmo tempo.',
    when: [
      'Quando a contagem depende de mais de uma característica, como viveiro e faixa de oxigênio.',
      'Quando CONT.SE não basta porque é preciso cruzar colunas diferentes.',
      'Quando você quer saber quantas vezes duas situações ocorreram juntas.',
    ],
    fishery: [
      'Quantas medições de oxigênio abaixo do limite ocorreram em um viveiro específico.',
      'Quantos dias de um mês tiveram mortalidade alta em determinado tanque.',
      'Quantas biometrias de um lote ficaram abaixo do peso esperado.',
    ],
    interpret:
      'O resultado é o número de linhas em que todas as condições foram verdadeiras ao mesmo tempo. Linhas que atendem só a uma condição não entram.',
  },
  syntax: {
    args: [
      { name: 'intervalo_critério1', desc: 'Onde será procurada a primeira condição.', example: 'A2:A7' },
      { name: 'critério1', desc: 'Primeira condição que deverá ser atendida.', example: '"A"' },
      { name: 'intervalo_critério2', desc: 'Onde será procurada a segunda condição.', example: 'B2:B7' },
      { name: 'critério2', desc: 'Segunda condição que deverá ser atendida.', example: '"<4"' },
    ],
    notes: [
      'Todos os intervalos devem ter o mesmo tamanho.',
      'É possível acrescentar mais pares de intervalo_critério e critério.',
      'Aqui não existe intervalo de soma: a função apenas conta as linhas que atendem a tudo.',
    ],
  },
  demo: {
    title: 'Oxigênio baixo no Viveiro A',
    scenario: 'Seis medições de oxigênio foram registradas nos viveiros A e B. O limite adotado é 4 mg/L.',
    challenge: 'Conte quantos registros do Viveiro A apresentam oxigênio inferior a 4 mg/L.',
    sheet: {
      headers: ['Viveiro', 'Oxigênio (mg/L)', '', 'Resultado'],
      rows: [
        ['A', 3.2],
        ['B', 5.4],
        ['A', 2.8],
        ['B', 3.1],
        ['A', 5.8],
        ['B', 2.9],
      ],
      decimals: [undefined, 1],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'CONT.SES',
      valueRange: null,
      valueLabel: '',
      pairs: [
        { range: 'A2:A7', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO) },
        { range: 'B2:B7', label: 'o intervalo com os valores de oxigênio', crit: txt('<4', 'oxigênio inferior a 4', OPS_NUM_PROBES) },
      ],
      expected: 2,
    },
    unit: { kind: 'count' },
    steps: [
      { kind: 'range', prompt: 'Selecione o intervalo do primeiro critério: os nomes dos viveiros.', expected: 'A2:A7', role: 'o intervalo onde estão os nomes dos viveiros' },
      { kind: 'criterion', prompt: 'Informe o primeiro critério: qual viveiro?', label: 'critério1', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO), placeholder: 'A' },
      { kind: 'range', prompt: 'Selecione o intervalo do segundo critério: os valores de oxigênio.', expected: 'B2:B7', role: 'o intervalo com os valores de oxigênio' },
      { kind: 'criterion', prompt: 'Informe o segundo critério: oxigênio inferior a 4.', label: 'critério2', crit: txt('<4', 'oxigênio inferior a 4', OPS_NUM_PROBES), placeholder: '<4', ops: true },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado é uma contagem de registros que atendem às duas condições.',
  },
  practice: {
    title: 'Mortalidade alta no Viveiro B em setembro',
    scenario: 'Desta vez são três condições ao mesmo tempo: viveiro, mês e nível de mortalidade.',
    challenge: 'Conte quantos registros do Viveiro B, no mês de Setembro, apresentam mortalidade igual ou superior a 5.',
    sheet: {
      headers: ['Viveiro', 'Mês', 'Mortalidade', 'Resultado'],
      rows: [
        ['A', 'Agosto', 3],
        ['B', 'Agosto', 6],
        ['B', 'Setembro', 5],
        ['A', 'Setembro', 2],
        ['B', 'Setembro', 7],
        ['B', 'Setembro', 4],
        ['C', 'Setembro', 6],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'CONT.SES',
      valueRange: null,
      valueLabel: '',
      pairs: [
        { range: 'A2:A8', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('B', 'Viveiro B', TEXT_PROBES_VIVEIRO) },
        { range: 'B2:B8', label: 'o intervalo onde estão os meses', crit: txt('Setembro', 'mês de Setembro', ['Setembro', 'setembro', 'Agosto', 'Set', 'SetembroX']) },
        { range: 'C2:C8', label: 'o intervalo com os valores de mortalidade', crit: txt('>=5', 'mortalidade igual ou superior a 5', OPS_NUM_PROBES) },
      ],
      expected: 2,
    },
    unit: { kind: 'count' },
    hints: [
      'A CONT.SES aceita quantos pares de intervalo e critério forem necessários. Aqui são três pares.',
      'Pares: viveiros + "B"; meses + "Setembro"; mortalidade + ">=5". A ordem dos pares não importa.',
      'Estrutura: =CONT.SES(intervalo1; critério1; intervalo2; critério2; intervalo3; critério3). Todos os intervalos vão da linha 2 à 8.',
    ],
    resultNote: 'O resultado é uma contagem de registros que atendem às três condições.',
  },
}

// ---------------------------------------------------------------------------

const mediase: ModuleDef = {
  id: 'mediase',
  fn: 'MEDIASE',
  name: 'MÉDIASE',
  step: 6,
  description: 'Calcula a média apenas dos valores que atendem a uma condição.',
  objective: 'Calcular a média de valores considerando um critério.',
  explain: {
    purpose: 'A função MÉDIASE calcula a média de valores que atendem a determinada condição.',
    when: [
      'Quando a tabela mistura vários viveiros e você precisa da média de apenas um deles.',
      'Quando a média geral esconderia diferenças entre grupos.',
      'Quando o critério é uma única condição sobre uma coluna de categorias.',
    ],
    fishery: [
      'Temperatura média da água de um viveiro ao longo do período.',
      'Peso médio dos peixes de um lote nas biometrias.',
      'Oxigênio dissolvido médio de um tanque específico.',
    ],
    interpret:
      'O resultado é a média apenas das linhas que atenderam ao critério: soma desses valores dividida pelo número de linhas usadas. Linhas ignoradas não entram na conta.',
  },
  syntax: {
    args: [
      { name: 'intervalo', desc: 'Onde a condição será verificada (por exemplo, a coluna com os nomes dos viveiros).', example: 'A2:A7' },
      { name: 'critério', desc: 'Condição que deverá ser atendida.', example: '"A"' },
      { name: 'intervalo_média', desc: 'Valores utilizados no cálculo da média nas linhas em que o critério for atendido.', example: 'B2:B7' },
    ],
    notes: [
      'A estrutura é igual à da SOMASE, mas o resultado é a média em vez do total.',
      'Se nenhuma linha atender ao critério, o Calc retorna erro de divisão por zero (#DIV/0!).',
      'Células de texto e células vazias no intervalo_média são ignoradas.',
    ],
  },
  demo: {
    title: 'Temperatura média do Viveiro A',
    scenario: 'A tabela traz a temperatura da água registrada em seis lançamentos, em três viveiros.',
    challenge: 'Calcule a temperatura média do Viveiro A.',
    sheet: {
      headers: ['Viveiro', 'Temperatura (°C)', '', 'Resultado'],
      rows: [
        ['A', 27],
        ['B', 29],
        ['A', 28],
        ['B', 30],
        ['A', 29],
        ['C', 26],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'MEDIASE',
      valueRange: 'B2:B7',
      valueLabel: 'os valores usados na média (temperatura)',
      pairs: [{ range: 'A2:A7', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO) }],
      expected: 28,
    },
    unit: { kind: 'plain', suffix: '°C' },
    steps: [
      { kind: 'range', prompt: 'Selecione o intervalo onde estão os nomes dos viveiros.', expected: 'A2:A7', role: 'o intervalo onde estão os nomes dos viveiros' },
      { kind: 'criterion', prompt: 'Informe o critério que deseja localizar.', label: 'critério', crit: txt('A', 'Viveiro A', TEXT_PROBES_VIVEIRO), placeholder: 'A' },
      { kind: 'range', prompt: 'Agora selecione os valores dos quais deseja calcular a média.', expected: 'B2:B7', role: 'os valores usados na média (temperatura)' },
      { kind: 'close', prompt: 'Feche a fórmula com ")" e confira o resultado.' },
    ],
    hints: [],
    resultNote: 'O resultado está em graus Celsius (°C), a mesma unidade da coluna.',
  },
  practice: {
    title: 'Peso médio do Viveiro B',
    scenario: 'A tabela traz o peso médio dos peixes em seis biometrias, em três viveiros.',
    challenge: 'Calcule o peso médio dos peixes do Viveiro B.',
    sheet: {
      headers: ['Viveiro', 'Peso médio (g)', '', 'Resultado'],
      rows: [
        ['A', 210],
        ['B', 250],
        ['B', 260],
        ['A', 230],
        ['C', 240],
        ['B', 270],
      ],
      decimals: [],
      resultCell: 'D2',
    },
    spec: {
      kind: 'agg',
      fn: 'MEDIASE',
      valueRange: 'B2:B7',
      valueLabel: 'os valores usados na média (peso)',
      pairs: [{ range: 'A2:A7', label: 'o intervalo onde estão os nomes dos viveiros', crit: txt('B', 'Viveiro B', TEXT_PROBES_VIVEIRO) }],
      expected: 260,
    },
    unit: { kind: 'plain', suffix: 'g' },
    hints: [
      'Digite =MÉDIASE( e acompanhe a dica de argumentos. A ordem é igual à da SOMASE.',
      'Primeiro argumento: nomes dos viveiros (A2:A7). Segundo: o critério "B". Terceiro: os pesos (B2:B7).',
      'Estrutura: =MÉDIASE(intervalo; critério; intervalo_média). O acento em MÉDIASE é opcional na digitação.',
    ],
    resultNote: 'O resultado está em gramas (g).',
  },
}

export const MODULES: Record<ModuleId, ModuleDef> = { se, somase, somases, contse, contses, mediase }
export const MODULE_LIST: ModuleDef[] = MODULE_ORDER.map((id) => MODULES[id])
