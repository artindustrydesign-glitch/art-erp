import type { Role } from './me';

export const ROLE_LABEL: Record<Role, string> = {
  sales_export: 'ขาย · ส่งออก', sales_domestic: 'ขาย · ในประเทศ', sales_manager: 'ผู้จัดการฝ่ายขาย', planner: 'ฝ่ายวางแผน',
  production: 'ฝ่ายผลิต', bom_admin: 'ผู้ดูแล BOM', executive: 'ผู้บริหาร', admin: 'ผู้ดูแลระบบ',
};
