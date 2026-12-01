-- Seguimiento público limitado: la función solo devuelve estado y vencimiento
-- de garantía para el UUID del pedido, sin nombres, teléfonos ni notas.
create or replace function public.track_order(p_order_id uuid)
returns table(status text, warranty_until date)
language sql
stable
security definer
set search_path = public
as $$
  select o.status, o.warranty_until
  from public.orders o
  where o.id = p_order_id
  limit 1;
$$;

revoke all on function public.track_order(uuid) from public;
grant execute on function public.track_order(uuid) to anon, authenticated;
