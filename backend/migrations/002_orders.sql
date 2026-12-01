-- Pedidos capturados al confirmar por WhatsApp. El visitante solo puede insertar
-- un pedido nuevo; los administradores consultan y actualizan estados y garantía.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total numeric(12, 2) not null check (total >= 0),
  status text not null default 'nuevo' check (status in ('nuevo', 'confirmado', 'entregado', 'cancelado')),
  warranty_until date,
  notes text
);

alter table public.orders enable row level security;
drop policy if exists "orders: visitante inserta" on public.orders;
drop policy if exists "orders: solo admin lee" on public.orders;
drop policy if exists "orders: solo admin actualiza" on public.orders;
create policy "orders: visitante inserta" on public.orders for insert to anon, authenticated
  with check (status = 'nuevo');
create policy "orders: solo admin lee" on public.orders for select to authenticated
  using (public.is_admin());
create policy "orders: solo admin actualiza" on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant insert on public.orders to anon, authenticated;
grant select, update on public.orders to authenticated;
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);
