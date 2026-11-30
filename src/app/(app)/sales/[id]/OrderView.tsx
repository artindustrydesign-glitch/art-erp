import type { OrderRow } from '@/lib/sales/loaders';
import type { FgCatalogItem } from '@/lib/bom/matchFg';
import { fgWeightsText } from '@/lib/bom/matchFg';
import { toThaiDate } from '@/lib/thaiDate';
import { Card, Note, Pill } from '@/components/ui';
import DesignThumb from '@/components/DesignThumb';

/** Read-only order. No kg of formulas anywhere: sales roles see this too. */
export default function OrderView({ order, fg, designStatus }: { order: OrderRow; fg?: FgCatalogItem; designStatus: Map<string, string> }) {
  const h = order.header;
  const total = order.lines.reduce((a, l) => a + l.rollsOrdered, 0);
  const produced = order.lines.reduce((a, l) => a + l.rollsProduced, 0);
  const d = (v: string | null) => (v ? toThaiDate(v) : '–');
  const spec = order.fgSpec?.specText ?? (fg ? `${fg.widthInput}x${fg.thicknessMm.toFixed(2)}x${fg.length}${fg.lengthUom} | ${fg.embossFront}/${fg.embossBack} | ${fg.coreSpec}` : '');
  return (
    <div className="flex flex-col gap-5">
      {order.returnedReason && order.status === 'draft' && <Note title="ใบนี้ถูกส่งกลับให้แก้ไข">{order.returnedReason}</Note>}
      {order.cancelledReason && <Note tone="bad" title="ยกเลิกแล้ว">{order.cancelledReason}</Note>}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="ลูกค้าและสินค้า" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Item k="ลูกค้า" v={<span className="font-display text-lg font-semibold">{order.customerName}</span>} />
            <Item k="ทีม" v={order.team === 'export' ? 'ส่งออก' : 'ในประเทศ'} />
            <Item k="FG" v={<><b>{order.fgCode}</b> · {spec}{fg && <span className="block text-xs text-slate-500">{fgWeightsText(fg)}</span>}</>} />
            <Item k="PI / MPI" v={[h.piNo, h.mpiRef].filter(Boolean).join(' / ') || '–'} />
            <Item k="ตู้ที่" v={h.containerNo ? `${h.containerNo}${h.containerTotal ? ` จาก ${h.containerTotal}` : ''}` : '–'} />
            <Item k="Shipping mark" v={h.shippingMark || '–'} />
          </dl>
          {h.notes && <div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="mb-1 text-xs font-medium text-slate-500">หมายเหตุ</p><p className="whitespace-pre-wrap">{h.notes}</p></div>}
        </Card>
        <Card title="วันที่">
          <dl className="flex flex-col gap-3 text-sm">
            <Item k="วันที่สั่งผลิต" v={d(h.orderDate)} />
            <Item k="ลูกค้าต้องการ" v={d(h.requestedDueDate)} />
            <Item k="วันนัดเสร็จ (วางแผนยืนยัน)" v={<span className="font-display text-lg font-semibold">{d(order.prelimDueDate)}</span>} />
          </dl>
        </Card>
      </div>
      <Card title="ลายและจำนวน" actions={<span className="text-sm text-slate-500">รวม <b className="font-display text-lg text-ink">{total.toLocaleString('th-TH')}</b> ม้วน{produced ? ` · ผลิตได้ ${produced.toLocaleString('th-TH')}` : ''}</span>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs font-medium text-slate-500"><tr><th className="p-2">ที่</th><th className="p-2">รูปลาย</th><th className="p-2">รหัสลูกค้า</th><th className="p-2">ลาย</th><th className="p-2 text-right">สั่งผลิต</th><th className="p-2 text-right">ผลิตได้</th><th className="p-2">สถานะลาย</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {order.lines.map(l => {
                const st = designStatus.get(l.designId) ?? '';
                return (
                  <tr key={l.lineNo}>
                    <td className="p-2 text-slate-400">{l.lineNo}</td>
                    <td className="p-2"><DesignThumb fileId={l.imageFileId} designId={l.designId} className="h-16 w-16" link /></td><td className="p-2">{l.customerCode || '–'}</td><td className="p-2 font-medium">{l.designId}</td>
                    <td className="p-2 text-right tabular-nums">{l.rollsOrdered.toLocaleString('th-TH')}</td>
                    <td className="p-2 text-right tabular-nums text-slate-500">{l.rollsProduced ? l.rollsProduced.toLocaleString('th-TH') : '–'}</td>
                    <td className="p-2">{st && st !== 'พร้อมใช้งาน' ? <Pill tone={st === 'ยกเลิก' ? 'bad' : 'warn'}>{st}</Pill> : <Pill tone="ok" dot>พร้อมใช้งาน</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5">{v}</dd></div>;
}
