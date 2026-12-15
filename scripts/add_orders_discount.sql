-- Desconto no orçamento. Rodar no SQL Editor do Supabase ANTES de publicar o app.
alter table public.orders add column if not exists "discount" numeric not null default 0;
alter table public.orders add column if not exists "discountType" text not null default 'PERCENT';
