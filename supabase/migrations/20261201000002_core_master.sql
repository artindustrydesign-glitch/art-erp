-- BOM master data. Column names follow the api_field values in the workbook sheet "โครงสร้างข้อมูล".
-- Only input columns are stored; calculated columns are derived by src/lib/bom.

create table core.settings (
  setting_name text primary key,
  setting_value text,
  note text
);

create table core.rm_master (
  rm_code text primary key,
  rm_name text not null,
  rm_group text,
  uom text not null check (uom in ('กก.', 'ชิ้น')),
  note text
);

create table core.formula_header (
  formula_code text primary key,
  formula_type text not null check (formula_type in ('BK', 'PF', 'CL')),
  formula_name text,
  density numeric(6, 3),
  note text
);

create table core.formula_line (
  formula_code text not null references core.formula_header (formula_code) on update cascade,
  rm_code text not null references core.rm_master (rm_code) on update cascade,
  qty numeric(12, 4) not null check (qty >= 0),
  primary key (formula_code, rm_code)
);

create table core.print_color (
  color_code text primary key,
  color_name text not null unique,
  formula_code text references core.formula_header (formula_code) on update cascade,
  note text
);

create table core.color_alias (
  alias_name text primary key,
  color_name text references core.print_color (color_name) on update cascade,
  note text
);

create table core.sf_master (
  sf_code text primary key,
  sf_type text not null check (sf_type in ('BK', 'PF', 'CL')),
  part_name text,
  emboss text,
  width_in numeric(8, 3),
  thickness_mm numeric(8, 4),
  roll_length_yd numeric(10, 2),
  other_length_yd numeric(10, 2),
  back_print text,
  core_type text,
  weight_min numeric(10, 3),
  weight_std numeric(10, 3),
  weight_max numeric(10, 3),
  speed_plan numeric(8, 2),
  note text
);

create table core.fg_master (
  fg_code text primary key,
  ref_customers text[] not null default '{}',
  width_input text not null,
  thickness_mm numeric(8, 4) not null,
  length numeric(10, 2) not null,
  length_uom text not null check (length_uom in ('Y', 'M')),
  set_length_yd numeric(14, 8) not null,
  emboss_front text,
  emboss_back text,
  core_spec text,
  weight_min numeric(10, 3),
  weight_std numeric(10, 3),
  weight_max numeric(10, 3),
  backing_width_in numeric(8, 3),
  backing_thickness_mm numeric(8, 4),
  backing_roll_yd numeric(10, 2),
  backing_roll_kg numeric(10, 3),
  backing_note text, -- original text when the backing is multi-valued (e.g. 84/84); numeric fields are then null
  pf_thickness_mm numeric(8, 4),
  cl_thickness_mm numeric(8, 4),
  bk_formula_code text references core.formula_header (formula_code) on update cascade,
  cl_formula_code text references core.formula_header (formula_code) on update cascade,
  ref_qc_no integer,
  backing_sf_code text references core.sf_master (sf_code) on update cascade,
  cl_sf_code text references core.sf_master (sf_code) on update cascade,
  active boolean not null default true
);

create table core.machines (
  machine_code text not null,
  machine_group text not null,
  product text not null,
  product_type text not null check (product_type in ('WIP', 'FG')),
  wo_prefix text,
  note text,
  primary key (machine_code, product)
);

-- RLS: every authenticated user reads; only bom_admin (or admin) writes.
do $$
declare
  t text;
  pk text;
begin
  for t, pk in
    select * from (values
      ('settings', 'setting_name'), ('rm_master', 'rm_code'), ('formula_header', 'formula_code'),
      ('formula_line', 'formula_code,rm_code'), ('print_color', 'color_code'), ('color_alias', 'alias_name'),
      ('sf_master', 'sf_code'), ('fg_master', 'fg_code'), ('machines', 'machine_code,product')
    ) as v(t, pk)
  loop
    execute format('alter table core.%I enable row level security', t);
    execute format('create policy %I on core.%I for select to authenticated using (true)', t || '_read', t);
    execute format(
      'create policy %I on core.%I for all to authenticated using (core.has_role(''bom_admin'')) with check (core.has_role(''bom_admin''))',
      t || '_write', t);
    execute format('grant select, insert, update, delete on core.%I to authenticated', t);
    execute format(
      'create trigger %I after insert or update or delete on core.%I for each row execute function core.audit_row(%L)',
      t || '_audit', t, pk);
  end loop;
end
$$;
