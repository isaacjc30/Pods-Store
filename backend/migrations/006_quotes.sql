-- Cotizaciones de mayoreo: permite recibir solicitudes sin mostrar precios.
-- Visitantes insertan con estado nueva; la lectura y el seguimiento son solo admin.
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  company text,
  whatsapp text not null,
  city text not null,
  product_id text not null,
  approximate_quantity integer not null check (approximate_quantity > 0),
  comments text,
  status text not null default 'nueva' check (status in ('nueva', 'contactada', 'cerrada'))
);

alter table public.quotes enable row level security;
drop policy if exists "quotes: visitante inserta" on public.quotes;
drop policy if exists "quotes: solo admin lee" on public.quotes;
drop policy if exists "quotes: solo admin actualiza" on public.quotes;
create policy "quotes: visitante inserta" on public.quotes for insert to anon, authenticated
  with check (status = 'nueva');
create policy "quotes: solo admin lee" on public.quotes for select to authenticated
  using (public.is_admin());
create policy "quotes: solo admin actualiza" on public.quotes for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant insert on public.quotes to anon, authenticated;
grant select, update on public.quotes to authenticated;
create index if not exists quotes_created_at_idx on public.quotes (created_at desc);
