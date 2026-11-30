-- Company decision: production formulas are visible only to production and planning
-- (planner, production, bom_admin; admin implied by has_role). Sales, the sales manager and executives cannot read them.
-- The app validates sales orders server-side with a server-only privileged client (SUPABASE_SERVICE_ROLE_KEY),
-- so salespeople's sessions never need formula access.

create function core.can_see_formulas() returns boolean
  language sql stable security definer set search_path = ''
as $$ select core.has_role('planner') or core.has_role('production') or core.has_role('bom_admin') $$;
revoke all on function core.can_see_formulas() from public;
grant execute on function core.can_see_formulas() to authenticated;

drop policy formula_header_read on core.formula_header;
create policy formula_header_read on core.formula_header for select to authenticated using ((select core.can_see_formulas()));
drop policy formula_line_read on core.formula_line;
create policy formula_line_read on core.formula_line for select to authenticated using ((select core.can_see_formulas()));

drop policy snapshots_read on sales.wo_bom_snapshots;
create policy snapshots_read on sales.wo_bom_snapshots for select to authenticated using ((select core.can_see_formulas()));

-- Server-side privileged reads (service_role) for order validation.
grant usage on schema core, sales to service_role;
grant select on all tables in schema core to service_role;
grant select on all tables in schema sales to service_role;
