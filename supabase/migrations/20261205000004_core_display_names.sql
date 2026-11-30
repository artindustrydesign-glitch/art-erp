-- Display names for showing who created / approved a document (profiles are otherwise only readable by their owner).
create function core.display_names(p_ids uuid[]) returns table (id uuid, display_name text)
  language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name from core.profiles p
  where p.id = any (p_ids) and core.is_active_user()
$$;
revoke all on function core.display_names(uuid[]) from public;
grant execute on function core.display_names(uuid[]) to authenticated;
