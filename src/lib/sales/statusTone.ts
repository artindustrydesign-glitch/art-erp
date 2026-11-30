import type { OrderStatus } from './types';
export const STATUS_TONE: Record<OrderStatus, 'ok' | 'warn' | 'bad' | 'info' | 'mute'> = {
  draft: 'mute', awaiting_due: 'warn', awaiting_approval: 'info', released: 'ok', cancelled: 'bad',
};
