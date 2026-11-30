import type { OrderStatus } from './types';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'ร่าง',
  awaiting_due: 'รอวางแผนยืนยันวัน',
  awaiting_approval: 'รออนุมัติ',
  released: 'ส่งวางแผนแล้ว',
  cancelled: 'ยกเลิก',
};
