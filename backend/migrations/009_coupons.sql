-- Cupones configurados por administración. Las fechas y topes quedan vacíos
-- hasta que el administrador los defina; las visitas consultan un RPC validado.
create table if not exists public.coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{1,40}$'),
  type text not null check (type in ('percent', 'fixed')),
  value numeric(12, 2) not null check (value > 0),
  valid_from date,
  valid_until date,
  max_uses integer check (max_uses is null or max_uses >= 0),
  uses integer not null default 0 check (uses >= 0),
  check (valid_from is null or valid_until is null or valid_until >= valid_from),
  check (type <> 'percent' or value <= 100)
);

alter table public.coupons enable row level security;
drop policy if exists "coupons: solo admin" on public.coupons;
create policy "coupons: solo admin" on public.coupons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.coupons to authenticated;

create or replace function public.quote_coupon(p_code text, p_subtotal numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon public.coupons%rowtype;
  v_discount numeric(12, 2);
begin
  if p_code is null or trim(p_code) = '' or p_subtotal is null or p_subtotal <= 0 then
    return jsonb_build_object('valid', false, 'discount', 0);
  end if;
  select * into v_coupon from public.coupons
    where code = upper(trim(p_code));
  if not found
    or (v_coupon.valid_from is not null and current_date < v_coupon.valid_from)
    or (v_coupon.valid_until is not null and current_date > v_coupon.valid_until)
    or (v_coupon.max_uses is not null and v_coupon.uses >= v_coupon.max_uses) then
    return jsonb_build_object('valid', false, 'discount', 0);
  end if;
  v_discount := case when v_coupon.type = 'percent'
    then round(p_subtotal * v_coupon.value / 100, 2)
    else least(p_subtotal, v_coupon.value) end;
  return jsonb_build_object('valid', true, 'discount', v_discount);
end;
$$;

revoke all on function public.quote_coupon(text, numeric) from public;
grant execute on function public.quote_coupon(text, numeric) to anon, authenticated;

-- Sustituye el RPC de inventario para validar y consumir el cupón en la misma
-- transacción que bloquea existencias y crea el pedido. Cualquier error revierte todo.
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
  v_coupon public.coupons%rowtype;
  v_subtotal numeric(12, 2);
  v_discount numeric(12, 2) := 0;
  v_coupon_code text := nullif(upper(trim(p_coupon_code)), '');
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido debe incluir productos.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as item(value)
    where jsonb_typeof(item.value) <> 'object'
      or coalesce(item.value->>'id', '') = ''
      or coalesce((item.value->>'cantidad')::integer, 0) < 1
      or coalesce((item.value->>'cantidad')::integer, 0) > 99
      or coalesce((item.value->>'precio')::numeric, -1) < 0
  ) then
    raise exception 'Hay una línea de pedido no válida.';
  end if;
  select round(sum((item.value->>'precio')::numeric * (item.value->>'cantidad')::integer), 2)
    into v_subtotal from jsonb_array_elements(p_items) as item(value);
  if p_total is null or abs(p_total - v_subtotal) > 0.01 then
    raise exception 'El subtotal del pedido cambió. Actualiza el carrito.';
  end if;

  if v_coupon_code is not null then
    select * into v_coupon from public.coupons where code = v_coupon_code for update;
    if not found
      or (v_coupon.valid_from is not null and current_date < v_coupon.valid_from)
      or (v_coupon.valid_until is not null and current_date > v_coupon.valid_until)
      or (v_coupon.max_uses is not null and v_coupon.uses >= v_coupon.max_uses) then
      raise exception 'El cupón ya no está vigente.';
    end if;
    v_discount := case when v_coupon.type = 'percent'
      then round(v_subtotal * v_coupon.value / 100, 2)
      else least(v_subtotal, v_coupon.value) end;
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

  if v_coupon_code is not null then
    update public.coupons set uses = uses + 1 where code = v_coupon_code;
  end if;
  insert into public.orders (customer_name, items, total, status, notes, discount, coupon_code)
  values (nullif(trim(p_customer_name), ''), p_items, v_subtotal - v_discount, 'nuevo',
    nullif(trim(p_notes), ''), v_discount, v_coupon_code)
  returning id into v_order_id;
  return v_order_id;
end;
$$;

revoke all on function public.create_order_with_stock(text, jsonb, numeric, text, text) from public;
grant execute on function public.create_order_with_stock(text, jsonb, numeric, text, text) to anon, authenticated;
revoke insert on public.orders from anon, authenticated;
