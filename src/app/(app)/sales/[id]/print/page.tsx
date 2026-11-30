import { notFound } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { loadFgCatalog, loadOrder } from '@/lib/sales/loaders';
import { STATUS_LABEL } from '@/lib/sales/status';
import { toThaiDate, toThaiDateTime } from '@/lib/thaiDate';
import PrintButton from './PrintButton';
import DesignThumb from '@/components/DesignThumb';

/** A4 print view mirroring FM-SA-04 ใบสั่งผลิตสินค้า. Signatures are replaced by recorded names and times. */
export default async function PrintOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createServerSupabase();
  const order = await loadOrder(db, id);
  if (!order) notFound();
  const [catalog, { data: who }] = await Promise.all([
    loadFgCatalog(db),
    db.schema('core').rpc('display_names', { p_ids: [order.approvedBy, order.createdBy].filter(Boolean) }),
  ]);
  const fg = catalog.find(c => c.code === order.fgCode);
  const names = new Map(((who ?? []) as { id: string; display_name: string }[]).map(w => [w.id, w.display_name]));
  const h = order.header;
  const half = Math.ceil(order.lines.length / 2);
  const cols = [order.lines.slice(0, half), order.lines.slice(half)];
  const sum = (ls: typeof order.lines, k: 'rollsOrdered' | 'rollsProduced') => ls.reduce((a, l) => a + l[k], 0);
  const d = (v: string | null) => (v ? toThaiDate(v) : '–');
  const dt = (v: string | null) => (v ? toThaiDateTime(v) : '');

  return (
    <main className="mx-auto max-w-[210mm] bg-white p-[12mm] text-[12px] leading-snug text-black print:p-0">
      <style>{'@page { size: A4; margin: 10mm } @media print { body { background: white } .no-print { display: none } } .print-lines tr { break-inside: avoid } .print-lines tfoot { display: table-row-group }'}</style>
      <div className="no-print mb-4 flex justify-end"><PrintButton /></div>

      <header className="flex items-start justify-between border-b-2 border-black pb-2">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/art-logo-sm.png" alt="ART Industry Co., Ltd." className="h-12 w-auto" />
          <div>
            <h1 className="text-xl font-bold">ใบสั่งผลิตสินค้า</h1>
            <p className="text-[11px]">บริษัท อาร์ตอุตสาหกรรม จำกัด · FM-SA-04</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">{order.woNo ?? `(${STATUS_LABEL[order.status]})`}</p>
          <p>ตู้ที่ {h.containerNo ?? '–'} จากทั้งหมด {h.containerTotal ?? '–'}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-x-6 gap-y-1 border-b border-black py-2">
        <p><b>ชื่อลูกค้า:</b> {order.customerName}</p>
        <p><b>ORDER NO.:</b> {[h.piNo, h.mpiRef && `(${h.mpiRef})`].filter(Boolean).join(' ') || '–'}</p>
        <p><b>วันที่สั่งผลิต:</b> {d(h.orderDate)}</p>
        <p><b>วันที่นัดส่ง:</b> {d(order.prelimDueDate ?? h.requestedDueDate)}</p>
        {order.fgSpec ? (
          <p className="col-span-2"><b>ขนาดสินค้า (ตามที่อนุมัติ):</b> {order.fgSpec.specText} ({order.fgCode})</p>
        ) : (<>
          <p className="col-span-2"><b>ขนาดสินค้า:</b> {fg ? `PVC FLOORING ${fg.widthInput}"x${fg.thicknessMm.toFixed(2)}mm x${fg.length}${fg.lengthUom}` : order.fgCode} ({order.fgCode})</p>
          <p><b>ทับหน้า:</b> {fg?.embossFront}</p>
          <p><b>พื้นหลัง:</b> {fg?.embossBack}</p>
          <p><b>แกน:</b> {fg?.coreSpec}</p>
        </>)}
        <p><b>Shipping mark:</b> {h.shippingMark || '–'}</p>
      </section>

      <section className="grid grid-cols-2 gap-3 py-2">
        {cols.map((ls, ci) => (
          <table key={ci} className="print-lines w-full border-collapse text-[11px]">
            <thead><tr className="border border-black">{['ที่', 'รูปลาย', 'รหัสลูกค้า', 'Pic Name', 'สั่งผลิต', 'ผลิตได้'].map(t => <th key={t} className="border border-black px-1 py-0.5">{t}</th>)}</tr></thead>
            <tbody>
              {ls.map(l => (
                <tr key={l.lineNo}>
                  <td className="border border-black px-1 text-center">{l.lineNo}</td>
                  <td className="w-[31mm] border border-black p-0.5"><DesignThumb fileId={l.imageFileId} designId={l.designId} className="h-[20mm] w-[30mm]" eager bare /></td>
                  <td className="border border-black px-1">{l.customerCode}</td>
                  <td className="border border-black px-1 font-medium">{l.designId}</td>
                  <td className="border border-black px-1 text-right">{l.rollsOrdered.toLocaleString('th-TH')}</td>
                  <td className="border border-black px-1 text-right">{l.rollsProduced || ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-bold">
              <td colSpan={4} className="border border-black px-1 text-right">รวม</td>
              <td className="border border-black px-1 text-right">{sum(ls, 'rollsOrdered').toLocaleString('th-TH')}</td>
              <td className="border border-black px-1 text-right">{sum(ls, 'rollsProduced') || ''}</td>
            </tr></tfoot>
          </table>
        ))}
      </section>
      <p className="text-right font-bold">รวมทั้งใบ {sum(order.lines, 'rollsOrdered').toLocaleString('th-TH')} ม้วน</p>

      <section className="mt-2 border-t border-black pt-2">
        <p className="font-bold">หมายเหตุ</p>
        <p className="whitespace-pre-wrap">{h.notes || '–'}</p>
      </section>

      <footer className="mt-6 grid grid-cols-2 gap-6 text-[11px]">
        <p>ผู้สั่งผลิต: {names.get(order.createdBy) ?? ''} · {dt(order.createdAt)}</p>
        <p>อนุมัติโดย: {order.approvedBy ? `${names.get(order.approvedBy) ?? ''} · ${dt(order.approvedAt)}` : 'ยังไม่อนุมัติ'}</p>
      </footer>
    </main>
  );
}
