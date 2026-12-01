-- Ajustes públicos del sitio: anuncio opcional y modo navideño. El único valor
-- inicial es el modo navideño activado; no se publica ningún anuncio inventado.
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null
);

alter table public.site_settings enable row level security;
drop policy if exists "site_settings: lectura pública" on public.site_settings;
drop policy if exists "site_settings: escritura admin" on public.site_settings;
create policy "site_settings: lectura pública" on public.site_settings for select to anon, authenticated using (true);
create policy "site_settings: escritura admin" on public.site_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

insert into public.site_settings (key, value)
values ('holiday_mode', 'true'::jsonb)
on conflict (key) do nothing;
