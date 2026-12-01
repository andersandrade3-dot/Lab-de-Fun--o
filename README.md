# Laboratório de Funções – Calc

Aplicação web educacional para a disciplina de Informática (Engenharia de Pesca). O estudante pratica, em pequenas planilhas simuladas, as funções **SE, SOMASE, SOMASES, CONT.SE, CONT.SES e MÉDIASE** do LibreOffice Calc, preparando-se para a análise posterior de uma base de dados de produção aquícola.

- React + TypeScript + Vite + Tailwind CSS + Lucide React
- Persistência no Supabase (opcional) com **modo local (`localStorage`)** automático quando o Supabase não está configurado
- Sem login, sem APIs pagas e sem IA em tempo de execução

## Como funciona

Cada função tem quatro áreas: **Explicação**, **Sintaxe**, **Demonstração** (planilha simulada com construção por etapas ou digitação livre) e **Prática orientada** (outra tabela, mesma função). O botão *Concluir atividade* só é liberado depois de ler a explicação e a sintaxe, construir a fórmula correta na demonstração e concluir a prática. Com as seis funções concluídas, o comprovante é emitido (imprimir ou salvar em PDF).

### Motor de fórmulas (`src/engine`)

- `parser.ts`: analisador próprio (sintaxe do Calc em português: argumentos separados por `;`, decimal com vírgula). Nenhum código é executado: o texto vira uma árvore (AST) interpretada apenas por `evaluate.ts`.
- `evaluate.ts`: calcula as seis funções, com critérios (`">=4"`, `"<>A"`, `"Agos*"`, números e referências de células).
- `validate.ts`: validação **semântica**, não por comparação de texto. Confere função, número e ordem de argumentos, intervalos (cabeçalho incluído, coluna errada, linhas faltando), critérios (equivalência comprovada com valores de teste, por exemplo `4>B2` equivale a `B2<4`) e o resultado. Aceita maiúsculas/minúsculas, acento opcional, `$A$2:$A$6`, intervalo escrito ao contrário, critério vindo de célula e pares de critérios em qualquer ordem.
- `guide.ts`: dica de argumento atual, inserção de referências ao clicar (como no Calc) e cópia da fórmula para outras linhas.

Testes: `npm test` (30 casos cobrindo as fórmulas esperadas, equivalências e erros).

## Executar localmente

```bash
npm install
npm run dev
```

Sem configurar nada, o laboratório funciona em modo local: o progresso fica no navegador do computador usado.

## Ativar o Supabase

1. Crie um projeto no [Supabase](https://supabase.com).
2. No **SQL Editor**, execute o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
3. Copie `.env.example` para `.env` e preencha:

   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=chave-anon-publica
   ```

   Use **somente** a chave `anon`. Nunca coloque a chave `service_role` no frontend.
4. Reinicie o servidor (`npm run dev`).

### Segurança e privacidade

- A tabela `lab_students` tem **RLS ativada e nenhuma política** para `anon`/`authenticated`, e os privilégios diretos são revogados: pela API pública ninguém lista nem lê linhas.
- O app acessa os dados apenas por funções SQL (`lab_register`, `lab_load`, `lab_recover`, `lab_save`, `lab_issue_receipt`), todas exigindo o **id do aluno + código de continuidade** gerado no servidor. Um aluno nunca vê dados de outro.
- Sem e-mail ou senha. Ao iniciar, o aluno recebe um código de continuidade (menu do nome, canto superior direito). Para continuar em **outro computador**, informa nome, turma e esse código.
- O comprovante só é emitido pelo servidor se as seis funções constarem como concluídas, e o código (`LFC-AAMM-XXXXXX`) é único e persistido.
- O professor consulta as respostas no painel do Supabase (a consulta sugerida está no fim do `schema.sql`).

Dados salvos: ID, nome, turma, progresso de cada módulo, fórmulas construídas, resultados, data de conclusão e código do comprovante.

> Em computadores compartilhados, use **Sair e trocar de estudante** no menu do nome ao terminar.

## Publicar (GitHub + Vercel)

1. Envie o projeto para um repositório no GitHub (o `.env` está no `.gitignore`).
2. No Vercel, importe o repositório. O framework **Vite** é detectado automaticamente (build: `npm run build`, saída: `dist`).
3. Em *Settings → Environment Variables*, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (opcional; sem elas o app usa o modo local).

A navegação usa rotas por hash (`#/modulo/se/demonstracao`), então não é necessária nenhuma regra de reescrita.

## Estrutura

```
src/
  engine/      analisador, calculadora e validador de fórmulas
  content/     textos, tabelas e desafios dos seis módulos
  ui/          simulador em tela cheia (login, popup inicial, planilha, balões guiados, acompanhamento, comprovante)
  storage/     modo local e Supabase
  state/       contexto do estudante, salvamento automático
supabase/schema.sql   tabela, RLS e funções
```
