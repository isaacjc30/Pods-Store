-- =====================================================================
-- Pods Store MX · Backend en Supabase
-- Pega TODO este archivo en: Supabase > SQL Editor > New query > Run.
-- =====================================================================

-- ---------- Administradores (tú) ----------
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Función que dice si el usuario conectado es administrador
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- Lee un encabezado HTTP enviado por el navegador (lo usa el chat del visitante)
create or replace function request_header(h text) returns text
language sql stable as $$
  select coalesce(current_setting('request.headers', true)::json ->> h, '');
$$;

-- ---------- Reseñas ----------
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 40),
  rating int not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 600),
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))
);

alter table reviews enable row level security;

-- Cualquiera ve solo las aprobadas; tú ves todas
create policy "reseñas: leer aprobadas" on reviews for select
  using (status = 'approved' or is_admin());
-- Cualquier visitante puede enviar, pero solo entra como pendiente
create policy "reseñas: enviar pendiente" on reviews for insert
  with check (status = 'pending');
-- Solo tú apruebas, rechazas o borras
create policy "reseñas: moderar" on reviews for update
  using (is_admin()) with check (is_admin());
create policy "reseñas: borrar" on reviews for delete
  using (is_admin());

-- ---------- Fotos de reseñas (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos reseñas: subir" on storage.objects for insert
  with check (bucket_id = 'reviews');
create policy "fotos reseñas: ver" on storage.objects for select
  using (bucket_id = 'reviews');

-- ---------- Chat con el equipo ----------
-- Cada visitante tiene un id aleatorio (guardado en su navegador). El navegador lo envía
-- en el encabezado x-chat-id; así un visitante solo ve su propio chat.
create table if not exists chats (
  id uuid primary key,
  created_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references chats(id) on delete cascade,
  created_at timestamptz not null default now(),
  from_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 500)
);

alter table chats enable row level security;
alter table chat_messages enable row level security;

create policy "chat: crear" on chats for insert with check (true);
create policy "chat: leer el propio" on chats for select
  using (id::text = request_header('x-chat-id') or is_admin());

create policy "mensaje: visitante escribe en su chat" on chat_messages for insert
  with check (from_admin = false and chat_id::text = request_header('x-chat-id'));
create policy "mensaje: admin responde" on chat_messages for insert
  with check (from_admin = true and is_admin());
create policy "mensaje: leer" on chat_messages for select
  using (chat_id::text = request_header('x-chat-id') or is_admin());

-- ---------- Permisos base para la clave pública (anon) ----------
grant usage on schema public to anon, authenticated;
grant select, insert on reviews, chats, chat_messages to anon, authenticated;
grant update, delete on reviews to authenticated;
alter table admins enable row level security;
create policy "admins: ver mi fila" on admins for select using (user_id = auth.uid());
grant select on admins to authenticated;
grant select, insert on chat_messages to authenticated;
