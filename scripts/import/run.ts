import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCsvDir } from './csv';
import { buildMasterData } from './build';
import { renderIssuesReport } from './report';
import { toSeedSql } from './seedSql';

const root = join(__dirname, '..', '..');
const { data, issues } = buildMasterData(readCsvDir(join(root, 'data/import')));
writeFileSync(join(root, 'docs/import-report-th.md'), renderIssuesReport(data, issues));
mkdirSync(join(root, 'supabase/seed'), { recursive: true });
writeFileSync(join(root, 'supabase/seed/master.sql'), toSeedSql(data));
const errors = issues.filter(i => i.severity === 'error').length;
console.log(`FG ${data.fg.length}, errors ${errors}, warnings ${issues.length - errors}`);
process.exit(errors > 0 ? 1 : 0);
