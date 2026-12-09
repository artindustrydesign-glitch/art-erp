"""Reduce an old daily stock ledger (.xlsx) to one row per item: old_code,name,balance,last_move.

Layout: row 1 holds a date every 3 columns from column D; row 2 holds เข้า/ออก/คงเหลือ under each date.
balance = last non-empty คงเหลือ cell of the row (blank row = 0); last_move = latest date with a non-empty เข้า or ออก.
Usage: python3 -I scripts/stock/extract.py <in.xlsx> <out.csv>
"""
import csv
import datetime
import sys

import openpyxl


def main(src: str, dst: str) -> None:
    ws = openpyxl.load_workbook(src, read_only=True, data_only=True).worksheets[0]
    rows = [r for r in ws.iter_rows(values_only=True) if any(c not in (None, '') for c in r)]
    dates, kinds = rows[0], rows[1]
    day = {}
    current = None
    for i, k in enumerate(kinds):
        if isinstance(dates[i], datetime.datetime):
            current = dates[i]
        if k in ('เข้า', 'ออก', 'คงเหลือ') and current is not None:
            day[i] = (current, k)
    last_date = max(d for d, _ in day.values())
    out = []
    for r in rows[2:]:
        if not r[0]:
            continue
        bal, moved = None, None
        for i, (d, k) in day.items():
            v = r[i] if i < len(r) else None
            if v in (None, ''):
                continue
            if k == 'คงเหลือ':
                bal = v  # columns are in date order, so the last one wins
            elif d is not None and (moved is None or d > moved):
                moved = d
        def be(d):  # ledgers use Buddhist-era years
            return '' if d is None else f'{d.year - 543:04d}-{d.month:02d}-{d.day:02d}'
        out.append([str(r[0]).strip(), str(r[1] or '').strip(), float(bal or 0), be(moved)])
    with open(dst, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['old_code', 'name', 'balance', 'last_move'])
        w.writerows(out)
    ledger = f'{last_date.year - 543}-{last_date.month:02d}-{last_date.day:02d}'
    with open(dst + '.date', 'w') as f:
        f.write(ledger + '\n')
    print(f'{src}: {len(out)} items, ledger last date {ledger}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
