GRANT SELECT, INSERT, UPDATE, DELETE ON public.shopping_lists, public.list_items, public.list_members, public.pantry_items, public.price_history, public.profiles TO authenticated;
GRANT ALL ON public.shopping_lists, public.list_items, public.list_members, public.pantry_items, public.price_history, public.profiles TO service_role;

CREATE OR REPLACE FUNCTION public.is_list_owner(_list_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.shopping_lists WHERE id = _list_id AND owner_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_list_member(_list_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.list_members WHERE list_id = _list_id AND user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.shares_list_with(_viewer uuid, _other uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shopping_lists sl
    WHERE (sl.owner_id = _viewer OR EXISTS (SELECT 1 FROM public.list_members m WHERE m.list_id = sl.id AND m.user_id = _viewer))
      AND (sl.owner_id = _other OR EXISTS (SELECT 1 FROM public.list_members m WHERE m.list_id = sl.id AND m.user_id = _other))
  )
$$;

CREATE OR REPLACE FUNCTION public.join_list_by_code(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _list uuid;
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  SELECT id INTO _list FROM public.shopping_lists
    WHERE share_code = lower(trim(_code)) AND is_active IS NOT FALSE;
  IF _list IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.list_members (list_id, user_id)
    SELECT _list, _uid
    WHERE NOT EXISTS (SELECT 1 FROM public.shopping_lists WHERE id = _list AND owner_id = _uid)
    ON CONFLICT (list_id, user_id) DO NOTHING;
  RETURN _list;
END;
$$;

REVOKE ALL ON FUNCTION public.is_list_owner(uuid, uuid), public.is_list_member(uuid, uuid), public.shares_list_with(uuid, uuid), public.join_list_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_list_owner(uuid, uuid), public.is_list_member(uuid, uuid), public.shares_list_with(uuid, uuid), public.join_list_by_code(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Dono ou membro acessa listas" ON public.shopping_lists;
CREATE POLICY "Dono ou membro acessa listas" ON public.shopping_lists FOR ALL TO authenticated
  USING (auth.uid() = owner_id OR public.is_list_member(id, auth.uid()))
  WITH CHECK (auth.uid() = owner_id OR public.is_list_member(id, auth.uid()));

DROP POLICY IF EXISTS "Dono ou membro gerencia itens da lista" ON public.list_items;
CREATE POLICY "Dono ou membro gerencia itens da lista" ON public.list_items FOR ALL TO authenticated
  USING (public.is_list_owner(list_id, auth.uid()) OR public.is_list_member(list_id, auth.uid()))
  WITH CHECK (public.is_list_owner(list_id, auth.uid()) OR public.is_list_member(list_id, auth.uid()));

DROP POLICY IF EXISTS "Membros da lista" ON public.list_members;
CREATE POLICY "Participantes veem quem está na lista" ON public.list_members FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_list_owner(list_id, auth.uid()) OR public.is_list_member(list_id, auth.uid()));
CREATE POLICY "Dono adiciona participantes" ON public.list_members FOR INSERT TO authenticated
  WITH CHECK (public.is_list_owner(list_id, auth.uid()));
CREATE POLICY "Participante sai ou dono remove" ON public.list_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_list_owner(list_id, auth.uid()));

DROP POLICY IF EXISTS "Perfis visíveis para usuários autenticados" ON public.profiles;
CREATE POLICY "Perfis visíveis para quem divide uma lista" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.shares_list_with(auth.uid(), id));

CREATE INDEX IF NOT EXISTS list_items_list_id_idx ON public.list_items (list_id);
CREATE INDEX IF NOT EXISTS list_members_user_id_idx ON public.list_members (user_id);
CREATE INDEX IF NOT EXISTS shopping_lists_owner_id_idx ON public.shopping_lists (owner_id);
CREATE INDEX IF NOT EXISTS pantry_items_user_id_idx ON public.pantry_items (user_id);
CREATE INDEX IF NOT EXISTS price_history_user_name_idx ON public.price_history (user_id, normalized_name, recorded_at DESC);