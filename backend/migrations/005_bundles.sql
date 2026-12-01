-- Paquetes armables: cada fila guarda sus productos componentes y su precio propio.
-- La tarjeta pública solo lee; el panel puede insertar y editar paquetes.
create table if not exists public.bundles (
  id text primary key,
  name text not null,
  product_ids jsonb not null check (jsonb_typeof(product_ids) = 'array' and jsonb_array_length(product_ids) > 0),
  price numeric(12, 2) not null check (price >= 0),
  image text,
  available boolean not null default true,
  sort integer not null default 0
);

alter table public.bundles enable row level security;
drop policy if exists "bundles: lectura pública" on public.bundles;
drop policy if exists "bundles: escritura admin" on public.bundles;
create policy "bundles: lectura pública" on public.bundles for select to anon, authenticated using (true);
create policy "bundles: escritura admin" on public.bundles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.bundles to anon, authenticated;
grant insert, update, delete on public.bundles to authenticated;
create index if not exists bundles_sort_idx on public.bundles (sort, id);

-- Reemplaza el RPC de inventario para validar el paquete en Supabase y descontar
-- sus componentes reales; una petición manipulada no puede elegir otros componentes.
create or replace function public.create_order_with_stock(
  p_customer_name text,
  p_items jsonb,
  p_total numeric,
  p_notes text default null,
  p_coupon_code text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_line record;
  v_stock integer;
  v_order_id uuid;
begin
  if p_coupon_code is not null then
    raise exception 'Los cupones todavía no están habilitados.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido debe incluir productos.';
  end if;
  if p_total is null or p_total < 0 then
    raise exception 'El total del pedido no es válido.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as item(value)
    where item.value->>'tipo' = 'paquete'
      and not exists (
        select 1 from public.bundles b
        where b.id = item.value->>'id' and b.available = true
      )
  ) then
    raise exception 'Un paquete ya no está disponible.';
  end if;

  for v_line in
    select product_id, sum(quantity)::integer as quantity
    from (
      select item.value->>'id' as product_id, (item.value->>'cantidad')::integer as quantity
      from jsonb_array_elements(p_items) as item(value)
      where coalesce(item.value->>'tipo', '') <> 'paquete'
      union all
      select component.value as product_id, (item.value->>'cantidad')::integer as quantity
      from jsonb_array_elements(p_items) as item(value)
      join public.bundles b on b.id = item.value->>'id' and b.available = true
      cross join lateral jsonb_array_elements_text(b.product_ids) as component(value)
      where item.value->>'tipo' = 'paquete'
    ) as requested
    group by product_id
    order by product_id
  loop
    if v_line.product_id is null or v_line.quantity < 1 then
      raise exception 'La cantidad de un producto no es válida.';
    end if;
    select stock into v_stock from public.products where id = v_line.product_id and available = true for update;
    if not found or v_stock < v_line.quantity then
      raise exception 'No hay existencias suficientes para %.', v_line.product_id;
    end if;
    update public.products set stock = stock - v_line.quantity where id = v_line.product_id;
  end loop;

  insert into public.orders (customer_name, items, total, status, notes, discount, coupon_code)
  values (nullif(trim(p_customer_name), ''), p_items, p_total, 'nuevo', nullif(trim(p_notes), ''), 0, null)
  returning id into v_order_id;
  return v_order_id;
end;
$$;

revoke all on function public.create_order_with_stock(text, jsonb, numeric, text, text) from public;
grant execute on function public.create_order_with_stock(text, jsonb, numeric, text, text) to anon, authenticated;
revoke insert on public.orders from anon, authenticated;
