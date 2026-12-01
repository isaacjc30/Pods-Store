-- Inventario real: el stock inicial queda en cero hasta que se capturen las existencias
-- reales en el panel. El RPC bloquea cada producto y descuenta todo dentro de una transacción.
alter table public.products add column if not exists stock integer not null default 0;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_stock_nonnegative' and conrelid = 'public.products'::regclass
  ) then
    alter table public.products add constraint products_stock_nonnegative check (stock >= 0);
  end if;
end $$;

alter table public.orders add column if not exists discount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists coupon_code text;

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

  for v_line in
    select product_id, sum(quantity)::integer as quantity
    from (
      select item.value->>'id' as product_id, (item.value->>'cantidad')::integer as quantity
      from jsonb_array_elements(p_items) as item(value)
      where coalesce(item.value->>'tipo', '') <> 'paquete'
      union all
      select component.value as product_id, (item.value->>'cantidad')::integer as quantity
      from jsonb_array_elements(p_items) as item(value)
      cross join lateral jsonb_array_elements_text(coalesce(item.value->'product_ids', '[]'::jsonb)) as component(value)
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
