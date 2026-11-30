import type pg from 'pg';

export const SALES_UID = '00000000-0000-0000-0000-0000000000a1';
export const BOM_UID = '00000000-0000-0000-0000-0000000000b1';
export const ADMIN_UID = '00000000-0000-0000-0000-0000000000c1';

/** Two-user setup + one FG row (FG-0050) with the minimum referenced masters. */
export async function seedBasic(c: pg.PoolClient): Promise<void> {
  await c.query(`insert into auth.users(id,email) values ($1,'sales@x'),($2,'bom@x'),($3,'admin@x')`, [SALES_UID, BOM_UID, ADMIN_UID]);
  await c.query(
    `insert into core.profiles(id,display_name,roles) values
      ($1,'Sales','{sales_export}'),($2,'Bom','{bom_admin}'),($3,'Admin','{admin}')`,
    [SALES_UID, BOM_UID, ADMIN_UID],
  );
  await c.query(`insert into core.formula_header(formula_code,formula_type,formula_name,density) values
    ('BK-01','BK','พื้นหลัง',1.75),('CL-01','CL','ใส',1.274)`);
  await c.query(`insert into core.fg_master(fg_code,ref_customers,width_input,thickness_mm,length,length_uom,set_length_yd,
      emboss_front,emboss_back,core_spec,weight_min,weight_std,weight_max,backing_width_in,backing_thickness_mm,
      backing_roll_yd,backing_roll_kg,cl_thickness_mm,bk_formula_code,cl_formula_code)
    values ('FG-0050','{NANCHEONG}','72',0.35,20,'M',22.31,'CM001','008','73*2.7*4',17.67,18.14,18.77,76,0.32,1300,910,0.008,'BK-01','CL-01')`);
}
