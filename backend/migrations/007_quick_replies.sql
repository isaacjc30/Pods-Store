-- Plantillas de respuesta rápida para el equipo. Los cuerpos iniciales quedan vacíos
-- para que el administrador escriba sus propios textos; solo admin puede leer o editar.
create table if not exists public.quick_replies (
  id text primary key,
  title text not null unique,
  body text not null default '',
  sort integer not null default 0
);

alter table public.quick_replies enable row level security;
drop policy if exists "quick_replies: solo admin" on public.quick_replies;
create policy "quick_replies: solo admin" on public.quick_replies for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.quick_replies to authenticated;

insert into public.quick_replies (id, title, body, sort) values
  ('envios', 'Envíos', '', 1),
  ('garantia', 'Garantía', '', 2),
  ('pagos', 'Formas de pago', '', 3)
on conflict (id) do nothing;
