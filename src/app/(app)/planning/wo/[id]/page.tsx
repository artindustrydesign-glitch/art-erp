import { notFound } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/supabase/fetchAll';
import type { WoSnapshot } from '@/lib/sales/snapshot';
import { Card, Page } from '@/components/ui';
import DesignThumb from '@/components/DesignThumb';
import { loadDesignImages } from '@/lib/sales/loaders';

const kg = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const LAYER = { BK: 'พื้นหลัง (BK)', PF: 'พื้นพิมพ์ (PF)', CL: 'ใสทับหน้า (CL)' } as const;

export default async function WoBom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createServerSupabase();
  const { data } = await db.schema('sales').from('wo_bom_snapshots').select('wo_no, snapshot, created_at').eq('order_id', id).maybeSingle();
  if (!data) notFound();
  const s = data.snapshot as WoSnapshot;
  const rm = await fetchAll<{ rm_code: string; rm_name: string; uom: string }>((a, b) => db.schema('core').from('rm_master').select('rm_code, rm_name, uom').range(a, b));
  const rmName = new Map(rm.map(r => [r.rm_code, r]));
  const images = await loadDesignImages(db, s.lines.map(l => l.designId));
  return (
    <Page title={`BOM ของ ${data.wo_no}`} back={{ href: '/planning/inbox', label: 'กล่องงานฝ่ายวางแผน' }}>
      <p className="text-sm text-slate-500">FG {s.fgCode} · บันทึกตอนอนุมัติ (ไม่เปลี่ยนตามการแก้สูตรภายหลัง) · แกน {s.coreQty.toLocaleString('th-TH')} ชิ้น</p>
      <Card title="Compound ที่ต้องผสม">
        <table className="w-full text-sm"><tbody>
          {s.layerTotals.map(l => <tr key={`${l.layer}${l.formulaCode}`} className="border-t border-slate-100"><td className="p-2">{LAYER[l.layer]}</td><td className="p-2">{l.formulaCode}</td><td className="p-2 text-right tabular-nums">{kg(l.kg)} กก.</td></tr>)}
        </tbody></table>
      </Card>
      <Card title="วัตถุดิบที่ต้องใช้">
        <table className="w-full text-sm"><tbody>
          {s.rmTotals.map(r => <tr key={r.rmCode} className="border-t border-slate-100"><td className="p-2">{r.rmCode}</td><td className="p-2">{rmName.get(r.rmCode)?.rm_name}</td><td className="p-2 text-right tabular-nums">{kg(r.kg)} กก.</td></tr>)}
        </tbody></table>
      </Card>
      <Card title="ต่อรายการ">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">ที่</th><th className="p-2">รูป</th><th className="p-2">ลาย</th><th className="p-2">สีพื้นพิมพ์</th><th className="p-2 text-right">ม้วน</th><th className="p-2 text-right">BK</th><th className="p-2 text-right">PF</th><th className="p-2 text-right">CL</th></tr></thead>
          <tbody>
            {s.lines.map(l => {
              const k = (t: string) => kg(l.bom.layers.filter(x => x.layer === t).reduce((a, x) => a + x.kg, 0));
              return <tr key={l.lineNo} className="border-t border-slate-100"><td className="p-2">{l.lineNo}</td><td className="p-2"><DesignThumb fileId={images.get(l.designId)} designId={l.designId} link /></td><td className="p-2">{l.designId}</td><td className="p-2">{l.bom.colorName}</td><td className="p-2 text-right">{l.rollsOrdered}</td><td className="p-2 text-right">{k('BK')}</td><td className="p-2 text-right">{k('PF')}</td><td className="p-2 text-right">{k('CL')}</td></tr>;
            })}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
