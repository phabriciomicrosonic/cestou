alter table public.recipes enable row level security;
grant select, insert, update, delete on table public.recipes to authenticated;

drop policy if exists "Usuarios editam proprias receitas" on public.recipes;
create policy "Usuarios editam proprias receitas"
  on public.recipes for update
  to authenticated
  using (user_id = auth.uid() or user_id is null or auth.jwt() ->> 'email' = 'fabricioheplnow@gmail.com')
  with check (user_id = auth.uid() or user_id is null or auth.jwt() ->> 'email' = 'fabricioheplnow@gmail.com');
