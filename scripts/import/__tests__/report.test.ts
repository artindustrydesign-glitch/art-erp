import { describe, expect, it } from 'vitest';
import { buildMasterData } from '../build';
import { renderIssuesReport } from '../report';
import { toSeedSql } from '../seedSql';
import { fgRow, hdr, minimalSheets } from './fixtures';

describe('renderIssuesReport', () => {
  it('report lists FG status counts', () => {
    const { data, issues } = buildMasterData(minimalSheets([fgRow('FG-0001'), fgRow('FG-0002', { 3: '54' })]));
    const md = renderIssuesReport(data, issues);
    expect(md).toContain('รอกรอกความหนาพื้นพิมพ์/ใส');
    expect(md).toMatch(/\| รอกรอกความหนาพื้นพิมพ์\/ใส \| 2 \|/);
    expect(md).toContain('สูตรยังเป็นค่าตัวอย่าง');
    expect(md).toContain('| FG_Master | 2 |');
  });

  it('lists errors before warnings', () => {
    const s = minimalSheets([fgRow('FG-0001'), fgRow('FG-0001')]);
    const { data, issues } = buildMasterData(s);
    const md = renderIssuesReport(data, issues);
    expect(md.indexOf('ข้อผิดพลาด')).toBeLessThan(md.indexOf('คำเตือน'));
  });
});

describe('toSeedSql', () => {
  it('seed SQL orders by FK and escapes quotes', () => {
    const { data } = buildMasterData(minimalSheets([fgRow('FG-0001', { 2: "MR. O'NEIL" })]));
    const sql = toSeedSql(data);
    expect(sql).toContain("'MR. O''NEIL'");
    expect(sql.indexOf('insert into core.rm_master')).toBeLessThan(sql.indexOf('insert into core.formula_line'));
    expect(sql.indexOf('insert into core.sf_master')).toBeLessThan(sql.indexOf('insert into core.fg_master'));
    expect(sql).toContain('on conflict');
    expect(sql).not.toContain('do update');
  });

  it('writes null for missing numbers and arrays for customers', () => {
    const { data } = buildMasterData(minimalSheets([fgRow('FG-0001', { 2: 'A, B' })]));
    const sql = toSeedSql(data);
    expect(sql).toContain("array['A','B']::text[]");
    expect(sql).toMatch(/'FG-0001'.*null/);
  });
});

it('seed inserts customers and designs insert-only', () => {
  const s = minimalSheets([fgRow('FG-0001')]);
  s['Design_ลิงก์'] = [hdr('Design_ลิงก์'), ['A001-1', 'A001', '1', 'พร้อมใช้งาน', 'ขาว']];
  const sql = toSeedSql(buildMasterData(s).data);
  expect(sql).toContain('insert into core.customers (name)');
  expect(sql).toContain("insert into core.designs");
  expect(sql).toContain("'A001-1'");
});

it('seed sets design image ids without touching other columns', () => {
  const s = minimalSheets([fgRow('FG-0001')]);
  s['Design_ลิงก์'] = [hdr('Design_ลิงก์'), ['A001-1', 'A001', '1', 'พร้อมใช้งาน', 'ขาว'], ['A002-1', 'A002', '1', '', '']];
  s['Design_รูป'] = [hdr('Design_รูป'), ['A001-1', 'abc'], ['A002-1', '']];
  const sql = toSeedSql(buildMasterData(s).data);
  expect(sql).toContain('insert into core.designs (design_id, pattern_code, color_no, design_status, print_color_raw, image_file_id)');
  expect(sql).toContain("update core.designs d set image_file_id = v.image_file_id from (values\n  ('A001-1', 'abc')\n) v(design_id, image_file_id)"
    + '\nwhere d.design_id = v.design_id and d.image_file_id is distinct from v.image_file_id;');
});
