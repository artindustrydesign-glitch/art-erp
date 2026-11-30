import type { OrderStatus } from './types';
export const STATUS_TONE: Record<OrderStatus, 'ok' | 'warn' | 'bad' | 'mute'> = {
  draft: 'mute', awaiting_due: 'warn', awaiting_approval: 'warn', released: 'ok', cancelled: 'bad',
};
