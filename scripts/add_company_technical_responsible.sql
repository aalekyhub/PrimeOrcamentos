-- Responsável técnico da empresa (sai na cláusula de ART/RRT dos contratos).
-- Rodar uma vez no Supabase (SQL Editor) ANTES de salvar os campos na tela Empresa.
alter table company add column if not exists "technicalResponsibleName" text;
alter table company add column if not exists "technicalResponsibleRegistry" text;
