'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { fgWeightsText, matchFg, specOptions, type FgCatalogItem, type SpecCriteria, type SpecField } from '@/lib/bom/matchFg';
import { addCustomer, requestNewFg, saveDraft, submitOrder, cancelOrder } from '@/lib/sales/actions';
import type { OrderCheck, OrderHeader, OrderLineInput } from '@/lib/sales/types';
import { btn, Card, input, Note, Pill } from '@/components/ui';

type Customer = { customerId: string; name: string };
type Design = { id: string; status: string };
type Line = OrderLineInput & { key: number };

export interface OrderFormProps {
  orderId?: string;
  customers: Customer[];
  catalog: FgCatalogItem[];
  designs: Design[];
  initial?: { customerId: string; fgCode: string; header: OrderHeader; lines: OrderLineInput[]; returnedReason: string | null };
  initialCheck?: OrderCheck;
}

const SPEC_STEPS: { field: SpecField; label: string }[] = [
  { field: 'widthInput', label: 'หน้ากว้าง (นิ้ว หรือ M)' },
  { field: 'thicknessMm', label: 'หนา (มม.)' },
  { field: 'length', label: 'ยาว' },
  { field: 'lengthUom', label: 'หน่วย' },
  { field: 'embossFront', label: 'EMBOSS หน้า' },
  { field: 'embossBack', label: 'EMBOSS หลัง' },
  { field: 'coreSpec', label: 'แกน (กว้าง*รู*หนา)' },
];
const NUMERIC: SpecField[] = ['thicknessMm', 'length'];
const emptyHeader: OrderHeader = { piNo: '', mpiRef: '', containerNo: null, containerTotal: null, orderDate: null, requestedDueDate: null, shippingMark: '', notes: '' };

function specOf(item: FgCatalogItem): SpecCriteria {
  return { widthInput: item.widthInput, thicknessMm: item.thicknessMm, length: item.length, lengthUom: item.lengthUom,
    embossFront: item.embossFront ?? '', embossBack: item.embossBack ?? '', coreSpec: item.coreSpec };
}

export default function OrderForm({ orderId, customers: initialCustomers, catalog, designs, initial, initialCheck }: OrderFormProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState(initial?.customerId ?? '');
  const startItem = catalog.find(c => c.code === initial?.fgCode);
  const [spec, setSpec] = useState<SpecCriteria>(startItem ? specOf(startItem) : {});
  const [pickedFg, setPickedFg] = useState<string>(initial?.fgCode ?? '');
  const [header, setHeader] = useState<OrderHeader>(initial?.header ?? emptyHeader);
  const [lines, setLines] = useState<Line[]>((initial?.lines.length ? initial.lines : [{ lineNo: 1, customerCode: '', designId: '', rollsOrdered: 0 }]).map((l, i) => ({ ...l, key: i })));
  const [check, setCheck] = useState<OrderCheck | undefined>(initialCheck);
  const [msg, setMsg] = useState<{ tone: 'bad' | 'info'; text: string } | null>(null);
  const [newCustomer, setNewCustomer] = useState('');
  const [showRequest, setShowRequest] = useState(false);
  const [req, setReq] = useState<Record<string, string>>({ lengthUom: 'M' });

  const customerName = customers.find(c => c.customerId === customerId)?.name;
  const designStatus = useMemo(() => new Map(designs.map(d => [d.id.toLowerCase(), d])), [designs]);

  const complete = SPEC_STEPS.every(s => spec[s.field] !== undefined && spec[s.field] !== '');
  const match = complete ? matchFg(catalog, spec as Required<SpecCriteria>, customerName) : null;
  const fgCode = match?.kind === 'one' ? match.code : match?.kind === 'many' && match.codes.includes(pickedFg) ? pickedFg : '';
  const fgItem = catalog.find(c => c.code === fgCode);

  function setSpecField(field: SpecField, raw: string) {
    const idx = SPEC_STEPS.findIndex(s => s.field === field);
    const next: SpecCriteria = {};
    SPEC_STEPS.slice(0, idx).forEach(s => { (next as Record<string, unknown>)[s.field] = spec[s.field]; });
    if (raw !== '') (next as Record<string, unknown>)[field] = NUMERIC.includes(field) ? Number(raw) : raw;
    setSpec(next);
    setCheck(undefined);
  }

  function updateLine(key: number, patch: Partial<Line>) {
    setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
    setCheck(undefined);
  }

  const totalRolls = lines.reduce((a, l) => a + (Number.isInteger(l.rollsOrdered) && l.rollsOrdered > 0 ? l.rollsOrdered : 0), 0);

  function save(then?: (id: string) => Promise<void>) {
    setMsg(null);
    if (!customerId) return setMsg({ tone: 'bad', text: 'กรุณาเลือกลูกค้า' });
    if (!fgCode) return setMsg({ tone: 'bad', text: 'กรุณาเลือกสเปคให้ครบจนระบบเลือก FG ได้' });
    start(async () => {
      const r = await saveDraft({
        orderId, customerId, fgCode, header,
        lines: lines.map(l => ({ lineNo: l.lineNo, customerCode: l.customerCode, designId: l.designId, rollsOrdered: Number(l.rollsOrdered) })),
      });
      if (!r.ok) return setMsg({ tone: 'bad', text: r.error });
      setCheck(r.check);
      if (then) await then(r.id!);
      else {
        setMsg({ tone: 'info', text: 'บันทึกร่างแล้ว' });
        if (!orderId) router.replace(`/sales/${r.id}`);
        else router.refresh();
      }
    });
  }

  function saveAndSubmit() {
    save(async id => {
      const r = await submitOrder(id);
      if (!r.ok) {
        setMsg({ tone: 'bad', text: r.error });
        if (!orderId) router.replace(`/sales/${id}`);
        return;
      }
      router.replace(`/sales/${id}`);
      router.refresh();
    });
  }

  const lineCheck = (lineNo: number) => check?.lines.find(l => l.lineNo === lineNo);

  return (
    <div className="flex flex-col gap-4">
      {initial?.returnedReason && <Note>ถูกส่งกลับให้แก้ไข: {initial.returnedReason}</Note>}

      <Card title="1. ลูกค้า">
        <select className={input} value={customerId} onChange={e => { setCustomerId(e.target.value); setCheck(undefined); }}>
          <option value="">— เลือกลูกค้า —</option>
          {customers.map(c => <option key={c.customerId} value={c.customerId}>{c.name}</option>)}
        </select>
        <div className="flex gap-2">
          <input className={input} placeholder="เพิ่มลูกค้าใหม่ (ชื่อ)" value={newCustomer} onChange={e => setNewCustomer(e.target.value)} />
          <button type="button" className={btn.plain} disabled={pending || !newCustomer.trim()} onClick={() => start(async () => {
            const r = await addCustomer(newCustomer);
            if (!r.ok) return setMsg({ tone: 'bad', text: r.error });
            const c = { customerId: r.customerId!, name: newCustomer.trim().replace(/\s+/g, ' ') };
            setCustomers(cs => [...cs, c].sort((a, b) => a.name.localeCompare(b.name, 'th')));
            setCustomerId(c.customerId);
            setNewCustomer('');
          })}>+ เพิ่มลูกค้า</button>
        </div>
      </Card>

      <Card title="2. สเปคสินค้า (ระบบจะเลือก FG ให้)">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SPEC_STEPS.map((s, i) => {
            const ready = SPEC_STEPS.slice(0, i).every(p => spec[p.field] !== undefined);
            const opts = ready ? specOptions(catalog, spec, s.field, customerName) : [];
            const value = spec[s.field] === undefined ? '' : String(spec[s.field]);
            return (
              <label key={s.field} className="flex flex-col gap-1 text-sm text-slate-600">
                {s.label}
                <select className={input} disabled={!ready} value={value} onChange={e => setSpecField(s.field, e.target.value)}>
                  <option value="">—</option>
                  {opts.map(o => <option key={o.value} value={o.value}>{o.value}{o.usedByCustomer ? ' ★' : ''}</option>)}
                </select>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">★ = สเปคที่ลูกค้ารายนี้เคยสั่ง ·{' '}
          <button type="button" className="text-red-800 underline" onClick={() => setShowRequest(v => !v)}>สเปคที่ต้องการไม่มีในรายการ? ขอเปิด FG ใหม่</button>
        </p>
        {showRequest && (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm">กรอกสเปคที่ลูกค้าต้องการ ระบบจะส่งคำขอให้ผู้ดูแล BOM สร้าง FG ใหม่ (เมื่อสร้างแล้วจะเลือกได้ในรายการด้านบน)</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {SPEC_STEPS.map(st => (
                <label key={st.field} className="flex flex-col gap-1 text-xs text-slate-600">{st.label}
                  {st.field === 'lengthUom'
                    ? <select className={input} value={req.lengthUom} onChange={e => setReq({ ...req, lengthUom: e.target.value })}><option value="M">M</option><option value="Y">Y</option></select>
                    : <input className={input} value={req[st.field] ?? ''} onChange={e => setReq({ ...req, [st.field]: e.target.value })} />}
                </label>
              ))}
              <label className="flex flex-col gap-1 text-xs text-slate-600">หมายเหตุ<input className={input} value={req.note ?? ''} onChange={e => setReq({ ...req, note: e.target.value })} /></label>
            </div>
            <div><button type="button" className={btn.plain} disabled={pending || !customerId} onClick={() => start(async () => {
              const t = Number(req.thicknessMm), len = Number(req.length);
              if (!req.widthInput?.trim() || !(t > 0) || !(len > 0)) return setMsg({ tone: 'bad', text: 'กรุณากรอกหน้ากว้าง หนา และยาวให้ถูกต้อง' });
              const r = await requestNewFg({ widthInput: req.widthInput.trim(), thicknessMm: t, length: len, lengthUom: req.lengthUom as 'Y' | 'M',
                embossFront: req.embossFront?.trim() ?? '', embossBack: req.embossBack?.trim() ?? '', coreSpec: req.coreSpec?.trim() ?? '', customerId, note: req.note });
              if (r.ok) { setShowRequest(false); setReq({ lengthUom: 'M' }); }
              setMsg(r.ok ? { tone: 'info', text: 'ส่งคำขอเปิด FG ใหม่ให้ผู้ดูแล BOM แล้ว' } : { tone: 'bad', text: r.error });
            })}>ส่งคำขอเปิด FG ใหม่</button>{!customerId && <span className="ml-2 text-xs">เลือกลูกค้าก่อน</span>}</div>
          </div>
        )}
        {match?.kind === 'one' && fgItem && <FgBox item={fgItem} />}
        {match?.kind === 'many' && (
          <div className="flex flex-col gap-2">
            <Note>สเปคนี้มี FG มากกว่า 1 รหัส กรุณาเลือก</Note>
            {match.codes.map(code => (
              <label key={code} className="flex items-center gap-2 text-sm">
                <input type="radio" name="fg" checked={pickedFg === code} onChange={() => { setPickedFg(code); setCheck(undefined); }} /> {code}
                <span className="text-slate-500">{catalog.find(c => c.code === code)?.refCustomers.join(', ')}</span>
              </label>
            ))}
          </div>
        )}
        {match?.kind === 'none' && (
          <Note>
            ไม่พบ FG ที่ตรงกับสเปคนี้{' '}
            <button type="button" className={btn.plain} disabled={pending || !customerId} onClick={() => start(async () => {
              const r = await requestNewFg({ ...(spec as Required<SpecCriteria>), customerId });
              setMsg(r.ok ? { tone: 'info', text: 'ส่งคำขอเปิด FG ใหม่ให้ผู้ดูแล BOM แล้ว' } : { tone: 'bad', text: r.error });
            })}>ขอเปิด FG ใหม่</button>
          </Note>
        )}
      </Card>

      <Card title="3. ลายและจำนวน">
        <datalist id="designs">{designs.map(d => <option key={d.id} value={d.id} />)}</datalist>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr><th className="p-2">ที่</th><th className="p-2">รหัสลูกค้า</th><th className="p-2">ลาย (Pic Name)</th><th className="p-2 text-right">สั่งผลิต (ม้วน)</th><th className="p-2">สถานะ</th><th /></tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const d = designStatus.get(l.designId.trim().toLowerCase());
                const lc = lineCheck(i + 1);
                return (
                  <tr key={l.key} className="border-t border-slate-100 align-top">
                    <td className="p-2">{i + 1}</td>
                    <td className="p-2"><input className={input} value={l.customerCode} onChange={e => updateLine(l.key, { customerCode: e.target.value })} /></td>
                    <td className="p-2"><input className={input} list="designs" value={l.designId} placeholder="เช่น A020-5" onChange={e => updateLine(l.key, { designId: e.target.value })} /></td>
                    <td className="p-2"><input className={`${input} text-right`} type="number" min={1} step={1} inputMode="numeric" value={l.rollsOrdered || ''} onChange={e => updateLine(l.key, { rollsOrdered: Number(e.target.value) })} /></td>
                    <td className="p-2">
                      <div className="flex flex-col gap-1">
                        {l.designId.trim() && !d && <Pill tone="bad">ไม่พบรหัสลาย</Pill>}
                        {d && d.status === 'ยกเลิก' && <Pill tone="bad">ลายถูกยกเลิก</Pill>}
                        {d && d.status !== 'พร้อมใช้งาน' && d.status !== 'ยกเลิก' && <Pill tone="warn">สถานะลาย: {d.status || 'ไม่ระบุ'}</Pill>}
                        {lc?.errors.map(e => <Pill key={e} tone="bad">{e}</Pill>)}
                      </div>
                    </td>
                    <td className="p-2"><button type="button" className="text-sm text-red-700" onClick={() => setLines(ls => ls.filter(x => x.key !== l.key))}>ลบ</button></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 font-medium"><td colSpan={3} className="p-2 text-right">รวม</td><td className="p-2 text-right tabular-nums">{totalRolls.toLocaleString('th-TH')}</td><td colSpan={2} /></tr>
            </tfoot>
          </table>
        </div>
        <button type="button" className={btn.plain} onClick={() => setLines(ls => [...ls, { key: Math.max(0, ...ls.map(x => x.key)) + 1, lineNo: ls.length + 1, customerCode: '', designId: '', rollsOrdered: 0 }])}>+ เพิ่มลาย</button>
      </Card>

      <Card title="4. ข้อมูลหัวใบสั่งผลิต">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="เลขที่ PI"><input className={input} value={header.piNo ?? ''} onChange={e => setHeader({ ...header, piNo: e.target.value })} /></Field>
          <Field label="เลข MPI (ถ้ามี)"><input className={input} value={header.mpiRef ?? ''} onChange={e => setHeader({ ...header, mpiRef: e.target.value })} /></Field>
          <Field label="ตู้ที่"><input className={input} type="number" min={1} value={header.containerNo ?? ''} onChange={e => setHeader({ ...header, containerNo: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label="จากทั้งหมด (ตู้)"><input className={input} type="number" min={1} value={header.containerTotal ?? ''} onChange={e => setHeader({ ...header, containerTotal: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label="วันที่สั่งผลิต"><input className={input} type="date" value={header.orderDate ?? ''} onChange={e => setHeader({ ...header, orderDate: e.target.value || null })} /></Field>
          <Field label="วันที่ลูกค้าต้องการ (นัดส่ง)"><input className={input} type="date" value={header.requestedDueDate ?? ''} onChange={e => setHeader({ ...header, requestedDueDate: e.target.value || null })} /></Field>
          <Field label="Shipping mark"><input className={input} value={header.shippingMark ?? ''} onChange={e => setHeader({ ...header, shippingMark: e.target.value })} /></Field>
        </div>
        <Field label="หมายเหตุ (Packing, ตัวอย่างเข้าตู้, ค่าความหนา ฯลฯ)">
          <textarea className={`${input} min-h-28`} value={header.notes ?? ''} onChange={e => setHeader({ ...header, notes: e.target.value })} />
        </Field>
      </Card>

      {check && !check.ok && (
        <Note tone="bad">
          <p className="font-medium">ยังส่งให้วางแผนไม่ได้:</p>
          <ul className="list-disc pl-5">
            {check.orderErrors.map(e => <li key={e}>{e}</li>)}
            {check.lines.flatMap(l => l.errors.map(e => <li key={`${l.lineNo}-${e}`}>รายการที่ {l.lineNo}: {e}</li>))}
          </ul>
        </Note>
      )}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}

      <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50 py-3">
        <button type="button" className={btn.plain} disabled={pending} onClick={() => save()}>บันทึกร่าง</button>
        <button type="button" className={btn.primary} disabled={pending || (check !== undefined && !check.ok)} onClick={saveAndSubmit}>ส่งให้วางแผนยืนยันวัน</button>
        {orderId && (
          <button type="button" className={btn.danger} disabled={pending} onClick={() => {
            const reason = window.prompt('เหตุผลที่ยกเลิก');
            if (reason) start(async () => {
              const r = await cancelOrder(orderId, reason);
              if (!r.ok) setMsg({ tone: 'bad', text: r.error }); else router.refresh();
            });
          }}>ยกเลิกใบสั่ง</button>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm text-slate-600">{label}{children}</label>;
}

function FgBox({ item }: { item: FgCatalogItem }) {
  return (
    <div className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm">
      <span className="font-semibold">{item.code}</span>{' '}
      {item.widthInput}x{item.thicknessMm.toFixed(2)}x{item.length}{item.lengthUom} | {item.embossFront}/{item.embossBack} | แกน {item.coreSpec}
      <span className="block">{fgWeightsText(item)}</span>
      {item.refCustomers.length > 0 && <span className="block text-slate-500">ลูกค้าอ้างอิง: {item.refCustomers.join(', ')}</span>}
    </div>
  );
}
