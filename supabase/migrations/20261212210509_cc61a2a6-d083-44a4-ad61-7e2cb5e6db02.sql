CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

ALTER FUNCTION public.is_list_owner(uuid, uuid) SET SCHEMA private;
ALTER FUNCTION public.is_list_member(uuid, uuid) SET SCHEMA private;
ALTER FUNCTION public.shares_list_with(uuid, uuid) SET SCHEMA private;

DROP FUNCTION IF EXISTS public.join_list_by_code(text);