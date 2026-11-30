import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { deriveFg, fgSpecFromRow, fgSpecText, loadBomContext } from '@/lib/bom';

const FILTERS = [
  ['all', 'ทั้งหมด'],
  ['ok', 'OK'],
  ['notok', 'ยังไม่ OK'],
] as const;

const fmt = (n: number | null, digits = 2) => (n === null ? '–' : n.toLocaleString('th-TH', { maximumFractionDigits: digits, minimumFractionDigits: digits }));

export default async function FgMasterPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f = 'all' } = await searchParams;
  const db = (await createServerSupabase()).schema('core');
  const [fg, settings, formulas, formulaLines, sf] = await Promise.all([
    db.from('fg_master').select('*').order('fg_code'),
    db.from('settings').select('setting_name, setting_value'),
    db.from('formula_header').select('formula_code, formula_type, density'),
    db.from('formula_line').select('formula_code, rm_code, qty'),
    db.from('sf_master').select('sf_code, sf_type, width_in, thickness_mm, roll_length_yd, back_print, weight_std, speed_plan'),
  ]);
  const failed = [fg, settings, formulas, formulaLines, sf].find(r => r.error);
  if (failed?.error) {
    return <main className="p-6 text-red-700">โหลดข้อมูลไม่ได้: {failed.error.message}</main>;
  }

  let ctx;
  try {
    ctx = loadBomContext({ settings: settings.data!, formulas: formulas.data!, formulaLines: formulaLines.data!, sf: sf.data! });
  } catch (e) {
    return <main className="p-6 text-red-700">{(e as Error).message}</main>;
  }

  const rows = fg.data!.map(r => ({ row: r, d: deriveFg(fgSpecFromRow(r), ctx) }));
  const okCount = rows.filter(x => x.d.ok).length;
  const shown = rows.filter(x => (f === 'ok' ? x.d.ok : f === 'notok' ? !x.d.ok : true));

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link href="/" className="text-sm text-slate-500">← หน้าหลัก</Link>
          <h1 className="text-2xl font-semibold">ข้อมูลสินค้า (FG)</h1>
          <p className="text-sm text-slate-500">
            ทั้งหมด {rows.length} รายการ · BOM พร้อมใช้ {okCount} · ยังไม่พร้อม {rows.length - okCount}
          </p>
        </div>
        <nav className="flex gap-2">
          {FILTERS.map(([key, label]) => (
            <Link
              key={key}
              href={`?f=${key}`}
              className={`rounded-full border px-3 py-1 text-sm ${f === key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">รหัส FG</th>
              <th className="px-3 py-2">สเปค</th>
              <th className="px-3 py-2">ลูกค้าอ้างอิง</th>
              <th className="px-3 py-2 text-right">นน.เฉลี่ย (กก.)</th>
              <th className="px-3 py-2 text-right">Compound/ม้วน (กก.)</th>
              <th className="px-3 py-2">สถานะ BOM</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ row, d }) => (
              <tr key={row.fg_code} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap px-3 py-2 font-medium">{row.fg_code}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{fgSpecText(row)}</td>
                <td className="px-3 py-2 text-slate-600">{(row.ref_customers as string[]).join(', ')}</td>
                <td className="px-3 py-2 text-right tabular-nums">{fmt(row.weight_std === null ? null : Number(row.weight_std))}</td>
                <td className="px-3 py-2 text-right tabular-nums">{fmt(d.compoundKgPerRoll)}</td>
                <td className="px-3 py-2">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${d.ok ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                    {d.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-6 text-center text-slate-500">ไม่มีรายการ</p>}
      </div>
    </main>
  );
}
