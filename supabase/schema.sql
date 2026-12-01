-- =====================================================================
-- Laboratório de Funções – Calc
-- Esquema do Supabase (execute no SQL Editor do projeto)
--
-- Modelo de segurança
--   * A tabela guarda os dados dos alunos e fica FECHADA para a chave pública (anon):
--     RLS ativada, sem nenhuma política e com privilégios revogados.
--     Ninguém consegue listar, ler ou alterar linhas diretamente pela API.
--   * O aplicativo só acessa os dados por meio das funções lab_* abaixo (SECURITY DEFINER).
--     Cada função exige o id do aluno E o código de continuidade (segredo gerado no servidor),
--     então um aluno nunca enxerga os dados de outro.
--   * Não há login por e-mail/senha. A chave service_role NUNCA vai para o frontend.
--   * O professor consulta os dados pelo painel do Supabase (Table Editor / SQL Editor),
--     que ignora a RLS por usar o papel administrativo do projeto.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.lab_students (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 3 and 120),
  class_name   text not null check (char_length(btrim(class_name)) between 1 and 60),
  name_key     text not null,
  class_key    text not null,
  resume_code  text not null,                       -- código de continuidade
  progress     jsonb not null default '{}'::jsonb,  -- progresso de cada módulo
  formulas     jsonb not null default '{}'::jsonb,  -- fórmulas construídas
  results      jsonb not null default '{}'::jsonb,  -- resultados das interações
  completed_at timestamptz,                         -- data de conclusão
  receipt_code text unique,                         -- código do comprovante
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists lab_students_keys_idx on public.lab_students (name_key, class_key);

alter table public.lab_students enable row level security;
alter table public.lab_students force row level security;

-- Nenhuma política para anon/authenticated = acesso direto negado.
revoke all on public.lab_students from anon, authenticated;
revoke all on public.lab_students from public;

-- ---------------------------------------------------------------------
-- Funções auxiliares (não expostas à API pública)
-- ---------------------------------------------------------------------

create or replace function public.lab_key(p text)
returns text
language sql
immutable
as $$
  select regexp_replace(
           translate(lower(btrim(coalesce(p, ''))),
                     'áàâãäéèêëíìîïóòôõöúùûüç',
                     'aaaaaeeeeiiiiooooouuuuc'),
           '\s+', ' ', 'g');
$$;

create or replace function public.lab_random_code(n int)
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := gen_random_bytes(n);
  res text := '';
  i int;
begin
  for i in 0 .. n - 1 loop
    res := res || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return res;
end;
$$;

create or replace function public.lab_row(s public.lab_students)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'class_name', s.class_name,
    'resume_code', s.resume_code,
    'progress', s.progress,
    'formulas', s.formulas,
    'results', s.results,
    'completed_at', s.completed_at,
    'receipt_code', s.receipt_code,
    'created_at', s.created_at,
    'updated_at', s.updated_at
  );
$$;

create or replace function public.lab_all_complete(p jsonb)
returns boolean
language sql
immutable
as $$
  select coalesce(bool_and(coalesce((p -> k ->> 'completed')::boolean, false)), false)
  from unnest(array['se', 'somase', 'somases', 'contse', 'contses', 'mediase']) as k;
$$;

-- ---------------------------------------------------------------------
-- API do laboratório (chamada pelo frontend via supabase.rpc)
-- ---------------------------------------------------------------------

-- Cria o registro do aluno e devolve o código de continuidade.
create or replace function public.lab_register(p_name text, p_class text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.lab_students;
begin
  if char_length(btrim(coalesce(p_name, ''))) < 3 or char_length(btrim(coalesce(p_class, ''))) < 1 then
    raise exception 'dados_invalidos';
  end if;
  insert into public.lab_students (name, class_name, name_key, class_key, resume_code)
  values (btrim(p_name), btrim(p_class), public.lab_key(p_name), public.lab_key(p_class), public.lab_random_code(10))
  returning * into s;
  return public.lab_row(s);
end;
$$;

-- Retoma o progresso a partir do id + código guardados no navegador. Devolve null se não conferir.
create or replace function public.lab_load(p_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.lab_students;
begin
  select * into s from public.lab_students
   where id = p_id and resume_code = upper(btrim(coalesce(p_code, '')));
  if not found then
    return null;
  end if;
  return public.lab_row(s);
end;
$$;

-- Retoma em outro computador: nome + turma + código de continuidade.
create or replace function public.lab_recover(p_name text, p_class text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.lab_students;
begin
  select * into s from public.lab_students
   where name_key = public.lab_key(p_name)
     and class_key = public.lab_key(p_class)
     and resume_code = upper(btrim(coalesce(p_code, '')))
   order by created_at desc
   limit 1;
  if not found then
    raise exception 'credenciais_invalidas';
  end if;
  return public.lab_row(s);
end;
$$;

-- Salvamento automático do progresso.
create or replace function public.lab_save(
  p_id uuid,
  p_code text,
  p_progress jsonb,
  p_formulas jsonb,
  p_results jsonb,
  p_completed_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if jsonb_typeof(p_progress) is distinct from 'object'
     or jsonb_typeof(p_formulas) is distinct from 'object'
     or jsonb_typeof(p_results) is distinct from 'object' then
    raise exception 'dados_invalidos';
  end if;
  if pg_column_size(p_progress) + pg_column_size(p_formulas) + pg_column_size(p_results) > 200000 then
    raise exception 'dados_grandes_demais';
  end if;

  update public.lab_students
     set progress     = p_progress,
         formulas     = p_formulas,
         results      = p_results,
         completed_at = case
                          when public.lab_all_complete(p_progress)
                          then coalesce(completed_at, p_completed_at)
                          else null
                        end,
         updated_at   = now()
   where id = p_id
     and resume_code = upper(btrim(coalesce(p_code, '')));

  if not found then
    raise exception 'credenciais_invalidas';
  end if;
end;
$$;

-- Emite (uma única vez) o comprovante, somente se as seis funções estiverem concluídas.
create or replace function public.lab_issue_receipt(p_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.lab_students;
  new_code text;
begin
  select * into s from public.lab_students
   where id = p_id and resume_code = upper(btrim(coalesce(p_code, '')))
   for update;
  if not found then
    raise exception 'credenciais_invalidas';
  end if;
  if not public.lab_all_complete(s.progress) then
    raise exception 'nao_concluido';
  end if;

  if s.receipt_code is null then
    loop
      new_code := 'LFC-' || to_char(now(), 'YYMM') || '-' || public.lab_random_code(6);
      exit when not exists (select 1 from public.lab_students where receipt_code = new_code);
    end loop;
    update public.lab_students
       set receipt_code = new_code,
           completed_at = coalesce(completed_at, now()),
           updated_at   = now()
     where id = s.id
     returning * into s;
  end if;

  return jsonb_build_object('receipt_code', s.receipt_code, 'completed_at', s.completed_at);
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões: somente as funções públicas da API ficam disponíveis ao anon
-- ---------------------------------------------------------------------

revoke all on function public.lab_key(text) from public, anon, authenticated;
revoke all on function public.lab_random_code(int) from public, anon, authenticated;
revoke all on function public.lab_row(public.lab_students) from public, anon, authenticated;
revoke all on function public.lab_all_complete(jsonb) from public, anon, authenticated;

revoke all on function public.lab_register(text, text) from public;
revoke all on function public.lab_load(uuid, text) from public;
revoke all on function public.lab_recover(text, text, text) from public;
revoke all on function public.lab_save(uuid, text, jsonb, jsonb, jsonb, timestamptz) from public;
revoke all on function public.lab_issue_receipt(uuid, text) from public;

grant execute on function public.lab_register(text, text) to anon, authenticated;
grant execute on function public.lab_load(uuid, text) to anon, authenticated;
grant execute on function public.lab_recover(text, text, text) to anon, authenticated;
grant execute on function public.lab_save(uuid, text, jsonb, jsonb, jsonb, timestamptz) to anon, authenticated;
grant execute on function public.lab_issue_receipt(uuid, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Consulta sugerida para o professor (SQL Editor do Supabase)
-- ---------------------------------------------------------------------
-- select name, class_name, completed_at, receipt_code,
--        (select count(*) from jsonb_each(progress) e where (e.value ->> 'completed')::boolean) as funcoes_concluidas
--   from public.lab_students
--  order by class_name, name;
