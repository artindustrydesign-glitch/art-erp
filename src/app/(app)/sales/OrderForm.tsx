'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import DesignThumb from '@/components/DesignThumb';
import { fgWeightsText, matchFg, normalizeCustomer, specOptions, type FgCatalogItem, type SpecCriteria, type SpecField } from '@/lib/bom/matchFg';
import { addCustomer, cancelOrder, requestNewFg, saveDraft, submitOrder } from '@/lib/sales/actions';
import type { OrderCheck, OrderHeader, OrderLineInput } from '@/lib/sales/types';
import { btn, Card, input, label, Note, Pill } from '@/components/ui';

type Customer = { customerId: string; name: string };
type Design = { id: string; status: string; imageFileId: string | null };
type Line = OrderLineInput & { key: number };

export interface OrderFormProps {
  orderId?: string;
  customers: Customer[];
  catalog: FgCatalogItem[];
  designs: Design[];
  initial?: { customerId: string; fgCode: string; header: OrderHeader; lines: OrderLineInput[]; returnedReason: string | null };
  initialCheck?: OrderCheck;
}

const SPEC_STEPS: { field: SpecField; label: string; unit?: string }[] = [
  { field: 'widthInput', label: 'หน้ากว้าง', unit: 'นิ้ว / M' },
  { field: 'thicknessMm', label: 'ความหนา', unit: 'มม.' },
  { field: 'length', label: 'ความยาว' },
  { field: 'lengthUom', label: 'หน่วยความยาว' },
  { field: 'embossFront', label: 'EMBOSS หน้า' },
  { field: 'embossBack', label: 'EMBOSS หลัง' },
  { field: 'coreSpec', label: 'แกน', unit: 'กว้าง*รู*หนา' },
];
const NUMERIC: SpecField[] = ['thicknessMm', 'length'];
const emptyHeader: OrderHeader = { piNo: '', mpiRef: '', containerNo: null, containerTotal: null, orderDate: null, requestedDueDate: null, shippingMark: '', notes: '' };
const READY = 'พร้อมใช้งาน';

function specOf(item: FgCatalogItem): SpecCriteria {
  return { widthInput: item.widthInput, thicknessMm: item.thicknessMm, length: item.length, lengthUom: item.lengthUom,
    embossFront: item.embossFront ?? '', embossBack: item.embossBack ?? '', coreSpec: item.coreSpec };
}
const specLine = (i: FgCatalogItem) => `${i.widthInput}x${i.thicknessMm.toFixed(2)}x${i.length}${i.lengthUom} | ${i.embossFront}/${i.embossBack} | แกน ${i.coreSpec}`;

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
  const [msg, setMsg] = useState<{ tone: 'bad' | 'info' | 'ok'; text: string } | null>(null);
  const [showRequest, setShowRequest] = useState(false);
  const [req, setReq] = useState<Record<string, string>>({ lengthUom: 'M' });

  const customer = customers.find(c => c.customerId === customerId);
  const designByKey = useMemo(() => new Map(designs.map(d => [d.id.toLowerCase(), d])), [designs]);

  const complete = SPEC_STEPS.every(s => spec[s.field] !== undefined && spec[s.field] !== '');
  const match = complete ? matchFg(catalog, spec as Required<SpecCriteria>, customer?.name) : null;
  const fgCode = match?.kind === 'one' ? match.code : match?.kind === 'many' && match.codes.includes(pickedFg) ? pickedFg : '';
  const fgItem = catalog.find(c => c.code === fgCode);

  // Rows with a pattern, numbered the way the server numbers them (blank rows are dropped on save).
  const filled = lines.filter(l => l.designId.trim() !== '');
  const lineNoOf = (key: number) => filled.findIndex(l => l.key === key) + 1;
  const totalRolls = filled.reduce((a, l) => a + (Number.isInteger(l.rollsOrdered) && l.rollsOrdered > 0 ? l.rollsOrdered : 0), 0);
  const dirty = () => setCheck(undefined);

  function setSpecField(field: SpecField, raw: string | undefined) {
    const idx = SPEC_STEPS.findIndex(s => s.field === field);
    const next: SpecCriteria = {};
    SPEC_STEPS.slice(0, idx).forEach(s => { (next as Record<string, unknown>)[s.field] = spec[s.field]; });
    if (raw !== undefined) (next as Record<string, unknown>)[field] = NUMERIC.includes(field) ? Number(raw) : raw;
    setSpec(next);
    dirty();
  }
  const updateLine = (key: number, patch: Partial<Line>) => { setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l))); dirty(); };
  const canonicalDesign = (raw: string) => designByKey.get(raw.trim().toLowerCase())?.id ?? raw.trim();

  function save(then?: (id: string) => Promise<void>) {
    setMsg(null);
    if (!customerId) return setMsg({ tone: 'bad', text: 'กรุณาเลือกลูกค้า (ขั้นที่ 1)' });
    if (!fgCode) return setMsg({ tone: 'bad', text: 'กรุณาเลือกสเปคให้ครบจนระบบเลือก FG ได้ (ขั้นที่ 2)' });
    start(async () => {
      const r = await saveDraft({
        orderId, customerId, fgCode, header,
        lines: filled.map((l, i) => ({ lineNo: i + 1, customerCode: l.customerCode, designId: canonicalDesign(l.designId), rollsOrdered: Number(l.rollsOrdered) })),
      });
      if (!r.ok) return setMsg({ tone: 'bad', text: r.error });
      setCheck(r.check);
      if (then) return then(r.id!);
      setMsg({ tone: 'ok', text: 'บันทึกร่างแล้ว' });
      if (!orderId) router.replace(`/sales/${r.id}`); else router.refresh();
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

  const readiness = [
    { ok: !!customerId, text: 'เลือกลูกค้า' },
    { ok: !!fgCode, text: 'ระบบเลือก FG ได้' },
    { ok: filled.length > 0 && filled.every(l => Number.isInteger(l.rollsOrdered) && l.rollsOrdered > 0), text: 'มีลายและจำนวนม้วน' },
    { ok: check ? check.ok : undefined, text: check ? (check.ok ? 'ตรวจ BOM ผ่าน' : 'ตรวจ BOM ไม่ผ่าน') : 'บันทึกร่างเพื่อตรวจ BOM' },
  ];
  const checkErrors = check && !check.ok ? [...check.orderErrors, ...check.lines.flatMap(l => l.errors.map(e => `รายการที่ ${l.lineNo}: ${e}`))] : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-5">
        {initial?.returnedReason && <Note title="ใบนี้ถูกส่งกลับให้แก้ไข">{initial.returnedReason}</Note>}

        <Card step={1} title="ลูกค้า" description="พิมพ์ค้นหาชื่อ หรือเพิ่มลูกค้าใหม่">
          <CustomerPicker customers={customers} value={customerId} disabled={pending}
            onChange={id => { setCustomerId(id); dirty(); }}
            onAdd={name => start(async () => {
              const r = await addCustomer(name);
              if (!r.ok) return setMsg({ tone: 'bad', text: r.error });
              const c = { customerId: r.customerId!, name: name.trim().replace(/\s+/g, ' ') };
              setCustomers(cs => [...cs, c].sort((a, b) => a.name.localeCompare(b.name, 'th')));
              setCustomerId(c.customerId);
              setMsg({ tone: 'ok', text: `เพิ่มลูกค้า ${c.name} แล้ว` });
            })} />
        </Card>

        <Card step={2} title="สเปคสินค้า" description="กดเลือกทีละหัวข้อ ระบบจะเลือก FG ให้อัตโนมัติ · ★ = สเปคที่ลูกค้ารายนี้เคยสั่ง"
          actions={Object.keys(spec).length > 0 ? <button type="button" className={btn.ghost} onClick={() => setSpecField('widthInput', undefined)}>ล้าง</button> : undefined}>
          <div className="flex flex-col gap-3">
            {SPEC_STEPS.map((s, i) => {
              const ready = SPEC_STEPS.slice(0, i).every(p => spec[p.field] !== undefined);
              if (!ready) return null;
              const opts = specOptions(catalog, spec, s.field, customer?.name);
              const value = spec[s.field] === undefined ? undefined : String(spec[s.field]);
              return (
                <div key={s.field} className="grid gap-2 sm:grid-cols-[130px_1fr] sm:items-start">
                  <span className="pt-1.5 text-sm font-medium text-slate-700">{s.label}{s.unit && <span className="block text-xs font-normal text-slate-400">{s.unit}</span>}</span>
                  <div className="flex flex-wrap gap-2">
                    {opts.map(o => {
                      const on = value !== undefined && (NUMERIC.includes(s.field) ? Number(value) === Number(o.value) : value === o.value);
                      return (
                        <button key={o.value} type="button" onClick={() => setSpecField(s.field, on ? undefined : o.value)}
                          className={`rounded-xl border px-3 py-1.5 text-sm font-medium tabular-nums transition ${on ? 'border-brand-600 bg-brand-600 text-white shadow-sm' : o.usedByCustomer ? 'border-brand-200 bg-brand-50 text-brand-800 hover:border-brand-500' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
                          {o.usedByCustomer && !on && <span className="mr-1 text-brand-600">★</span>}{o.value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {match?.kind === 'one' && fgItem && <FgResult item={fgItem} />}
          {match?.kind === 'many' && (
            <div className="flex flex-col gap-2">
              <Note>สเปคนี้มี FG มากกว่า 1 รหัส กรุณาเลือก</Note>
              {match.codes.map(code => {
                const it = catalog.find(c => c.code === code)!;
                return (
                  <label key={code} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${pickedFg === code ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                    <input type="radio" name="fg" checked={pickedFg === code} onChange={() => { setPickedFg(code); dirty(); }} className="accent-brand-600" />
                    <span><b>{code}</b> <span className="text-slate-500">{it.refCustomers.join(', ')}</span></span>
                  </label>
                );
              })}
            </div>
          )}

          <button type="button" className="self-start text-sm font-medium text-brand-700 underline-offset-2 hover:underline" onClick={() => setShowRequest(v => !v)}>
            {showRequest ? 'ปิด' : 'สเปคที่ต้องการไม่มีในรายการ? ขอเปิด FG ใหม่'}
          </button>
          {showRequest && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-sm text-amber-900">กรอกสเปคที่ลูกค้าต้องการ ระบบจะส่งคำขอให้ผู้ดูแล BOM สร้าง FG ใหม่ เมื่อสร้างแล้วจะเลือกได้ในรายการด้านบน</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SPEC_STEPS.map(st => (
                  <label key={st.field} className={label}>{st.label}
                    {st.field === 'lengthUom'
                      ? <select className={input} value={req.lengthUom} onChange={e => setReq({ ...req, lengthUom: e.target.value })}><option value="M">M (เมตร)</option><option value="Y">Y (หลา)</option></select>
                      : <input className={input} value={req[st.field] ?? ''} placeholder={st.unit} onChange={e => setReq({ ...req, [st.field]: e.target.value })} />}
                  </label>
                ))}
                <label className={label}>หมายเหตุ<input className={input} value={req.note ?? ''} onChange={e => setReq({ ...req, note: e.target.value })} /></label>
              </div>
              <div className="flex items-center gap-3">
                <button type="button" className={btn.plain} disabled={pending || !customerId} onClick={() => start(async () => {
                  const t = Number(req.thicknessMm), len = Number(req.length);
                  if (!req.widthInput?.trim() || !(t > 0) || !(len > 0)) return setMsg({ tone: 'bad', text: 'กรุณากรอกหน้ากว้าง ความหนา และความยาวให้ถูกต้อง' });
                  const r = await requestNewFg({ widthInput: req.widthInput.trim(), thicknessMm: t, length: len, lengthUom: req.lengthUom as 'Y' | 'M',
                    embossFront: req.embossFront?.trim() ?? '', embossBack: req.embossBack?.trim() ?? '', coreSpec: req.coreSpec?.trim() ?? '', customerId, note: req.note });
                  if (r.ok) { setShowRequest(false); setReq({ lengthUom: 'M' }); }
                  setMsg(r.ok ? { tone: 'ok', text: 'ส่งคำขอเปิด FG ใหม่ให้ผู้ดูแล BOM แล้ว' } : { tone: 'bad', text: r.error });
                })}>ส่งคำขอเปิด FG ใหม่</button>
                {!customerId && <span className="text-xs text-amber-900">เลือกลูกค้าก่อน</span>}
              </div>
            </div>
          )}
        </Card>

        <Card step={3} title="ลายและจำนวน" description="พิมพ์รหัสลาย (Pic Name) เช่น A020-5 ระบบจะแนะนำรหัสให้">
          <datalist id="designs">{designs.map(d => <option key={d.id} value={d.id} />)}</datalist>
          <div className="flex flex-col gap-2">
            <div className="hidden grid-cols-[28px_1fr_1.3fr_110px_1fr_32px] gap-2 px-1 text-xs font-medium text-slate-500 sm:grid">
              <span>ที่</span><span>รหัสลูกค้า</span><span>ลาย (Pic Name)</span><span className="text-right">สั่งผลิต (ม้วน)</span><span>สถานะ</span><span />
            </div>
            {lines.map(l => {
              const n = lineNoOf(l.key);
              const d = designByKey.get(l.designId.trim().toLowerCase());
              const lc = n > 0 ? check?.lines.find(x => x.lineNo === n) : undefined;
              const rollsBad = l.designId.trim() !== '' && !(Number.isInteger(l.rollsOrdered) && l.rollsOrdered > 0);
              return (
                <div key={l.key} className="grid grid-cols-[28px_1fr_32px] items-start gap-2 rounded-xl border border-slate-200 p-2 sm:grid-cols-[28px_1fr_1.3fr_110px_1fr_32px] sm:border-0 sm:p-0">
                  <span className="pt-2.5 text-center text-sm font-medium text-slate-400">{n || '·'}</span>
                  <div className="col-span-1 grid grid-cols-2 gap-2 sm:contents">
                    <input className={`${input} col-span-2 sm:col-span-1`} placeholder="รหัสลูกค้า" value={l.customerCode} onChange={e => updateLine(l.key, { customerCode: e.target.value })} />
                    <div className="col-span-2 flex items-start gap-2 sm:col-span-1">
                      {d ? <DesignThumb fileId={d.imageFileId} designId={d.id} className="h-10 w-10" link />
                        : <span className="h-10 w-10 shrink-0 rounded-md bg-slate-50" aria-hidden />}
                      <input className={`${input} font-medium`} list="designs" placeholder="เช่น A020-5" value={l.designId}
                        onChange={e => updateLine(l.key, { designId: e.target.value })} onBlur={e => updateLine(l.key, { designId: canonicalDesign(e.target.value) })} />
                    </div>
                    <input className={`${input} text-right tabular-nums ${rollsBad ? 'border-red-400' : ''}`} type="number" min={1} step={1} inputMode="numeric" placeholder="ม้วน"
                      value={l.rollsOrdered || ''} onChange={e => updateLine(l.key, { rollsOrdered: Number(e.target.value) })} />
                    <div className="flex flex-wrap items-center gap-1 pt-1.5">
                      {l.designId.trim() && !d && <Pill tone="bad">ไม่พบรหัสลาย</Pill>}
                      {d?.status === READY && !lc?.errors.length && <Pill tone="ok" dot>พร้อมใช้งาน</Pill>}
                      {d && d.status === 'ยกเลิก' && <Pill tone="bad">ลายถูกยกเลิก</Pill>}
                      {d && d.status !== READY && d.status !== 'ยกเลิก' && <Pill tone="warn">{d.status || 'ไม่ระบุสถานะ'}</Pill>}
                      {lc?.errors.map(e => <Pill key={e} tone="bad">{e}</Pill>)}
                    </div>
                  </div>
                  <button type="button" aria-label="ลบแถว" className="mt-1.5 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => { setLines(ls => ls.length > 1 ? ls.filter(x => x.key !== l.key) : [{ ...ls[0], customerCode: '', designId: '', rollsOrdered: 0 }]); dirty(); }}>✕</button>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <button type="button" className={btn.plain}
              onClick={() => setLines(ls => [...ls, { key: Math.max(0, ...ls.map(x => x.key)) + 1, lineNo: ls.length + 1, customerCode: '', designId: '', rollsOrdered: 0 }])}>+ เพิ่มลาย</button>
            <span className="text-sm text-slate-500">รวม <b className="font-display text-lg text-ink tabular-nums">{totalRolls.toLocaleString('th-TH')}</b> ม้วน · {filled.length} ลาย</span>
          </div>
        </Card>

        <Card step={4} title="รายละเอียดใบสั่งผลิต" description="ข้อมูลหัวใบ FM-SA-04">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={label}>เลขที่ PI<input className={input} value={header.piNo ?? ''} placeholder="PI.2047" onChange={e => setHeader({ ...header, piNo: e.target.value })} /></label>
            <label className={label}>เลข MPI (ถ้ามี)<input className={input} value={header.mpiRef ?? ''} onChange={e => setHeader({ ...header, mpiRef: e.target.value })} /></label>
            <label className={label}>ตู้ที่<input className={input} type="number" min={1} value={header.containerNo ?? ''} onChange={e => setHeader({ ...header, containerNo: e.target.value ? Number(e.target.value) : null })} /></label>
            <label className={label}>จากทั้งหมด (ตู้)<input className={input} type="number" min={1} value={header.containerTotal ?? ''} onChange={e => setHeader({ ...header, containerTotal: e.target.value ? Number(e.target.value) : null })} /></label>
            <label className={label}>วันที่สั่งผลิต<input className={input} type="date" value={header.orderDate ?? ''} onChange={e => setHeader({ ...header, orderDate: e.target.value || null })} /></label>
            <label className={label}>วันที่ลูกค้าต้องการ<input className={input} type="date" value={header.requestedDueDate ?? ''} onChange={e => setHeader({ ...header, requestedDueDate: e.target.value || null })} /></label>
            <label className={`${label} sm:col-span-2`}>Shipping mark<input className={input} value={header.shippingMark ?? ''} onChange={e => setHeader({ ...header, shippingMark: e.target.value })} /></label>
          </div>
          {header.containerNo && header.containerTotal && header.containerNo > header.containerTotal && <Note tone="bad">ตู้ที่ มากกว่า จำนวนตู้ทั้งหมด</Note>}
          <label className={label}>หมายเหตุ
            <textarea className={`${input} min-h-28`} value={header.notes ?? ''} placeholder="Packing, ตัวอย่างเข้าตู้, ค่าความหนาที่ยอมรับ, น้ำหนักห้ามเกิน ฯลฯ" onChange={e => setHeader({ ...header, notes: e.target.value })} />
          </label>
        </Card>
      </div>

      {/* Summary: sticky side panel on desktop, bottom bar on mobile */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="hidden flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 lg:flex">
          <h2 className="font-display text-lg font-semibold">สรุปใบสั่งผลิต</h2>
          <dl className="flex flex-col gap-2 text-sm">
            <div><dt className="text-xs text-slate-500">ลูกค้า</dt><dd className="font-medium">{customer?.name ?? '–'}</dd></div>
            <div><dt className="text-xs text-slate-500">FG</dt><dd className="font-medium">{fgItem ? `${fgItem.code}` : '–'}</dd>{fgItem && <dd className="text-xs text-slate-500">{specLine(fgItem)}</dd>}</div>
            <div><dt className="text-xs text-slate-500">รวม</dt><dd className="font-display text-2xl font-semibold tabular-nums">{totalRolls.toLocaleString('th-TH')} <span className="font-sans text-sm font-normal text-slate-500">ม้วน · {filled.length} ลาย</span></dd></div>
          </dl>
          <ul className="flex flex-col gap-1.5 border-t border-slate-100 pt-3 text-sm">
            {readiness.map(r => (
              <li key={r.text} className="flex items-center gap-2">
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${r.ok === true ? 'bg-emerald-500 text-white' : r.ok === false ? 'bg-red-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{r.ok === true ? '✓' : r.ok === false ? '!' : '·'}</span>
                <span className={r.ok === false ? 'text-red-700' : 'text-slate-700'}>{r.text}</span>
              </li>
            ))}
          </ul>
          {checkErrors.length > 0 && <Note tone="bad" title="ยังส่งให้วางแผนไม่ได้"><ul className="mt-1 list-disc pl-4">{checkErrors.map(e => <li key={e}>{e}</li>)}</ul></Note>}
          {msg && <Note tone={msg.tone}>{msg.text}</Note>}
          <Actions />
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden">
          {checkErrors.length > 0 && <p className="text-xs text-red-700">ส่งไม่ได้: {checkErrors[0]}{checkErrors.length > 1 ? ` (+${checkErrors.length - 1})` : ''}</p>}
          {msg && <p className={`text-xs ${msg.tone === 'bad' ? 'text-red-700' : 'text-emerald-700'}`}>{msg.text}</p>}
          <div className="flex items-center gap-2">
            <span className="mr-auto text-sm"><b className="font-display text-lg tabular-nums">{totalRolls.toLocaleString('th-TH')}</b> ม้วน</span>
            <button type="button" className={btn.plain} disabled={pending} onClick={() => save()}>บันทึกร่าง</button>
            <button type="button" className={btn.primary} disabled={pending || (check !== undefined && !check.ok)} onClick={saveAndSubmit}>ส่งให้วางแผน</button>
          </div>
        </div>
      </aside>
    </div>
  );

  function Actions() {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" className={btn.primary} disabled={pending || (check !== undefined && !check.ok)} onClick={saveAndSubmit}>
          {pending ? 'กำลังดำเนินการ…' : 'ส่งให้วางแผนยืนยันวัน'}
        </button>
        <button type="button" className={btn.plain} disabled={pending} onClick={() => save()}>บันทึกร่าง</button>
        {orderId && (
          <button type="button" className={btn.ghost} disabled={pending} onClick={() => {
            const reason = window.prompt('เหตุผลที่ยกเลิกใบสั่งผลิต');
            if (reason) start(async () => {
              const r = await cancelOrder(orderId, reason);
              if (!r.ok) setMsg({ tone: 'bad', text: r.error }); else router.refresh();
            });
          }}>ยกเลิกใบสั่งนี้</button>
        )}
      </div>
    );
  }
}

function FgResult({ item }: { item: FgCatalogItem }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-500 text-sm font-bold text-white">✓</span>
      <div className="text-sm">
        <p className="font-display text-lg font-semibold text-emerald-900">{item.code}</p>
        <p className="font-medium text-emerald-900">{specLine(item)}</p>
        <p className="text-emerald-800">{fgWeightsText(item)}</p>
        {item.refCustomers.length > 0 && <p className="text-emerald-700/80">ลูกค้าอ้างอิง: {item.refCustomers.join(', ')}</p>}
      </div>
    </div>
  );
}

function CustomerPicker({ customers, value, onChange, onAdd, disabled }: {
  customers: Customer[]; value: string; onChange: (id: string) => void; onAdd: (name: string) => void; disabled?: boolean;
}) {
  const selected = customers.find(c => c.customerId === value);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const key = normalizeCustomer(q);
  const hits = q.trim() ? customers.filter(c => normalizeCustomer(c.name).includes(key)) : customers;
  const exact = customers.some(c => normalizeCustomer(c.name) === key);

  if (selected && !open) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <span className="font-display text-lg font-semibold">{selected.name}</span>
        <button type="button" className={btn.ghost} disabled={disabled} onClick={() => { setQ(''); setOpen(true); }}>เปลี่ยน</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input autoFocus={open} className={input} placeholder="พิมพ์ชื่อลูกค้า…" value={q} disabled={disabled}
        onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && (
        <div className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {hits.slice(0, 50).map(c => (
            <button key={c.customerId} type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50"
              onClick={() => { onChange(c.customerId); setOpen(false); setQ(''); }}>{c.name}</button>
          ))}
          {hits.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">ไม่พบลูกค้าชื่อนี้</p>}
          {q.trim() && !exact && (
            <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
              onClick={() => { onAdd(q); setOpen(false); setQ(''); }}>+ เพิ่ม &quot;{q.trim()}&quot; เป็นลูกค้าใหม่</button>
          )}
          {selected && <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50" onClick={() => setOpen(false)}>ยกเลิก</button>}
        </div>
      )}
    </div>
  );
}
