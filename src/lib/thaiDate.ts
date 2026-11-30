const BE_OFFSET = 543;

function parseIsoDate(iso: string): { y: number; m: string; d: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) throw new Error(`รูปแบบวันที่ไม่ถูกต้อง: ${iso}`);
  return { y: Number(match[1]), m: match[2], d: match[3] };
}

/** "2026-11-17" -> "17/11/2569" */
export function toThaiDate(iso: string): string {
  const { y, m, d } = parseIsoDate(iso);
  return `${d}/${m}/${y + BE_OFFSET}`;
}

/** "2026-11-30" -> "69" (2-digit Buddhist-era year) */
export function toThaiYY(isoDate: string): string {
  const { y } = parseIsoDate(isoDate);
  return String((y + BE_OFFSET) % 100).padStart(2, '0');
}

/** Timestamp → "dd/mm/BBBB HH:MM" in Asia/Bangkok (or date only). */
export function toThaiDateTime(ts: string, opts: { dateOnly?: boolean } = {}): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ts)).map(p => [p.type, p.value]));
  const date = `${parts.day}/${parts.month}/${Number(parts.year) + BE_OFFSET}`;
  return opts.dateOnly ? date : `${date} ${parts.hour}:${parts.minute}`;
}
