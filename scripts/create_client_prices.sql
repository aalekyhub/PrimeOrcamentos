-- TABELA DE PREÇOS POR CLIENTE
-- Guarda o preço combinado de cada serviço para cada cliente. Os orçamentos
-- pendentes do cliente são atualizados a partir dela (a tela pede confirmação).
--
-- Rode este script uma vez no SQL Editor do Supabase.
-- Pré-requisito: a função is_admin() já existe (scripts/migrate_to_supabase_auth.sql).
-- Leitura: qualquer usuário autenticado. Criar, alterar e excluir preço: só admin.

create table if not exists client_prices (
  id text primary key,
  customer_id text not null,
  item_key text not null,          -- descrição do serviço sem acento/maiúscula (chave de comparação)
  description text not null,
  unit text,
  price numeric not null default 0,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

create unique index if not exists client_prices_customer_item_idx
  on client_prices (customer_id, item_key);

alter table client_prices enable row level security;

drop policy if exists "client_prices_select_authenticated" on client_prices;
create policy "client_prices_select_authenticated"
  on client_prices for select
  using (auth.role() = 'authenticated');

drop policy if exists "client_prices_admin_write" on client_prices;
create policy "client_prices_admin_write"
  on client_prices for all
  using (is_admin())
  with check (is_admin());
