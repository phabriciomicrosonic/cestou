alter table public.recipes
  add column if not exists image_url text,
  add column if not exists author_name text default 'Cestou Oficial',
  add column if not exists is_public boolean not null default true,
  add column if not exists is_special_occasion boolean not null default false,
  add column if not exists occasion_label text;

alter table public.recipes enable row level security;
grant select, insert, update, delete on table public.recipes to authenticated;

drop policy if exists "Leitura de receitas publicas e proprias" on public.recipes;
create policy "Leitura de receitas publicas e proprias"
  on public.recipes for select
  to authenticated
  using (user_id is null or is_public is true or user_id = auth.uid());

drop policy if exists "Usuarios criam proprias receitas" on public.recipes;
create policy "Usuarios criam proprias receitas"
  on public.recipes for insert
  to authenticated
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists "Usuarios editam proprias receitas" on public.recipes;
create policy "Usuarios editam proprias receitas"
  on public.recipes for update
  to authenticated
  using (user_id = auth.uid() or auth.jwt() ->> 'email' = 'fabricioheplnow@gmail.com')
  with check (user_id = auth.uid() or auth.jwt() ->> 'email' = 'fabricioheplnow@gmail.com');

drop policy if exists "Usuarios apagam proprias receitas" on public.recipes;
create policy "Usuarios apagam proprias receitas"
  on public.recipes for delete
  to authenticated
  using (user_id = auth.uid() or auth.jwt() ->> 'email' = 'fabricioheplnow@gmail.com');
