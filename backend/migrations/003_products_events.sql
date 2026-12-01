-- Catálogo público administrable. El seed manual está en import-products.js;
-- esta migración no copia ni inventa registros.
create table if not exists public.products (
  id text primary key,
  name text not null,
  tag text not null default '',
  price numeric(12, 2) not null check (price >= 0),
  reference_price numeric(12, 2),
  reference_verified boolean not null default false,
  "desc" text not null default '',
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  available boolean not null default true,
  offer_until date,
  sort integer not null default 0,
  bestseller boolean not null default false,
  newest boolean not null default false
);

alter table public.products enable row level security;
drop policy if exists "products: lectura pública" on public.products;
drop policy if exists "products: escritura admin" on public.products;
create policy "products: lectura pública" on public.products for select to anon, authenticated using (true);
create policy "products: escritura admin" on public.products for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
create index if not exists products_sort_idx on public.products (sort, id);

-- Eventos de navegación y conversión, sin nombres, teléfonos, mensajes ni otros datos personales.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('product_view', 'cart_add', 'confirm_whatsapp', 'whatsapp_open', 'chat_open')),
  product_id text check (product_id is null or product_id ~ '^[a-z0-9_-]{1,80}$'),
  path text not null default '' check (path ~ '^/[A-Za-z0-9_./-]*$')
);

alter table public.events enable row level security;
drop policy if exists "events: visitante inserta" on public.events;
drop policy if exists "events: solo admin lee" on public.events;
create policy "events: visitante inserta" on public.events for insert to anon, authenticated with check (true);
create policy "events: solo admin lee" on public.events for select to authenticated using (public.is_admin());
grant insert on public.events to anon, authenticated;
grant select on public.events to authenticated;
create index if not exists events_created_at_idx on public.events (created_at desc);
create index if not exists events_type_product_idx on public.events (type, product_id);
