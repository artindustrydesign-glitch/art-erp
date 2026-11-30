import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from 'csv-parse/sync';

/** Sheet name -> rows (including the header row). */
export type RawSheets = Record<string, string[][]>;

export function readCsvDir(dir: string): RawSheets {
  const out: RawSheets = {};
  for (const f of readdirSync(dir).filter(n => n.endsWith('.csv'))) {
    out[basename(f, '.csv')] = parse(readFileSync(join(dir, f), 'utf8'), { relax_column_count: true, bom: true }) as string[][];
  }
  return out;
}
