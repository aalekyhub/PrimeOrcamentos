-- Inscrição Municipal da empresa (aparece no cabeçalho do orçamento).
-- Rodar uma vez no Supabase (SQL Editor) ANTES de salvar o campo na tela Empresa.
alter table company add column if not exists "municipalRegistration" text;
