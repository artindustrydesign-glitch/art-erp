-- Reading master data requires an active profile (deactivated or not-yet-approved accounts see nothing).

create function core.is_active_user() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from core.profiles p where p.id = auth.uid() and p.active)
$$;
revoke all on function core.is_active_user() from public;
grant execute on function core.is_active_user() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['settings', 'rm_master', 'formula_header', 'formula_line', 'print_color',
                           'color_alias', 'sf_master', 'fg_master', 'machines']
  loop
    execute format('drop policy %I on core.%I', t || '_read', t);
    execute format('create policy %I on core.%I for select to authenticated using ((select core.is_active_user()))', t || '_read', t);
  end loop;
end
$$;
