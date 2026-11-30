import type { OrderRow } from '@/lib/sales/loaders';
import type { FgCatalogItem } from '@/lib/bom/matchFg';
import { STATUS_LABEL } from '@/lib/sales/status';
import { STATUS_TONE } from '@/lib/sales/statusTone';
import { toThaiDate } from '@/lib/thaiDate';
import { Card, Note, Pill } from '@/components/ui';

/** Read-only order (no kg anywhere: sales roles see this too). */
export default function OrderView({ order, fg, designStatus }: { order: OrderRow; fg?: FgCatalogItem; designStatus: Map<string, string> }) {
  const h = order.header;
  const total = order.lines.reduce((a, l) => a + l.rollsOrdered, 0);
  const d = (v: string | null) => (v ? toThaiDate(v) : '–');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Pill tone={STATUS_TONE[order.status]}>{STATUS_LABEL[order.status]}</Pill>
        {order.woNo && <span className="text-xl font-semibold">{order.woNo}</span>}
      </div>
      {order.returnedReason && order.status === 'draft' && <Note>ถูกส่งกลับให้แก้ไข: {order.returnedReason}</Note>}
      {order.cancelledReason && <Note tone="bad">ยกเลิกแล้ว: {order.cancelledReason}</Note>}
      <Card>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Item k="ลูกค้า" v={order.customerName} />
          <Item k="ทีม" v={order.team === 'export' ? 'ส่งออก' : 'ในประเทศ'} />
          <Item k="PI / MPI" v={[h.piNo, h.mpiRef].filter(Boolean).join(' / ') || '–'} />
          <Item k="ตู้ที่" v={h.containerNo ? `${h.containerNo}${h.containerTotal ? ` / ${h.containerTotal}` : ''}` : '–'} />
          <Item k="วันที่สั่งผลิต" v={d(h.orderDate)} />
          <Item k="ลูกค้าต้องการ" v={d(h.requestedDueDate)} />
          <Item k="วันนัดเสร็จ (วางแผนยืนยัน)" v={d(order.prelimDueDate)} />
          <Item k="FG" v={order.fgSpec ? `${order.fgCode} · ${order.fgSpec.specText}` : fg ? `${fg.code} · ${fg.widthInput}x${fg.thicknessMm.toFixed(2)}x${fg.length}${fg.lengthUom} | ${fg.embossFront}/${fg.embossBack} | แกน ${fg.coreSpec}` : order.fgCode} />
          <Item k="Shipping mark" v={h.shippingMark || '–'} />
        </dl>
        {h.notes && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{h.notes}</p>}
      </Card>
      <Card title="ลายและจำนวน">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">ที่</th><th className="p-2">รหัสลูกค้า</th><th className="p-2">ลาย</th><th className="p-2 text-right">สั่งผลิต</th><th className="p-2 text-right">ผลิตได้</th><th className="p-2">สถานะลาย</th></tr></thead>
          <tbody>
            {order.lines.map(l => {
              const st = designStatus.get(l.designId) ?? '';
              return (
                <tr key={l.lineNo} className="border-t border-slate-100">
                  <td className="p-2">{l.lineNo}</td><td className="p-2">{l.customerCode}</td><td className="p-2 font-medium">{l.designId}</td>
                  <td className="p-2 text-right tabular-nums">{l.rollsOrdered.toLocaleString('th-TH')}</td>
                  <td className="p-2 text-right tabular-nums">{l.rollsProduced.toLocaleString('th-TH')}</td>
                  <td className="p-2">{st && st !== 'พร้อมใช้งาน' && <Pill tone={st === 'ยกเลิก' ? 'bad' : 'warn'}>{st}</Pill>}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr className="border-t border-slate-200 font-medium"><td colSpan={3} className="p-2 text-right">รวม</td><td className="p-2 text-right tabular-nums">{total.toLocaleString('th-TH')}</td><td colSpan={2} /></tr></tfoot>
        </table>
      </Card>
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-xs text-slate-500">{k}</dt><dd>{v}</dd></div>;
}
