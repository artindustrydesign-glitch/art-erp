export type OrderStatus = 'draft' | 'awaiting_due' | 'awaiting_approval' | 'released' | 'cancelled';

export interface OrderLineInput { lineNo: number; customerCode: string; designId: string; rollsOrdered: number }

export interface OrderHeader {
  piNo: string | null; mpiRef: string | null; containerNo: number | null; containerTotal: number | null;
  orderDate: string | null; requestedDueDate: string | null; shippingMark: string | null; notes: string | null;
}

export interface LineCheck { lineNo: number; errors: string[]; warnings: string[] }
export interface OrderCheck { ok: boolean; orderErrors: string[]; lines: LineCheck[]; totalRolls: number }
