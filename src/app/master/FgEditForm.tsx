'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deriveFg } from '@/lib/bom/fg';
import { parseFgForm } from '@/lib/bom/fgForm';
import type { BomSettings, Formula, SfSpec } from '@/lib/bom/types';
import { createFgFromRequest, updateFg } from '@/lib/bom/actions';
import { btn, Card, input, Note, Pill } from '@/components/ui';

export interface FgEditProps {
  mode: { kind: 'edit'; code: string } | { kind: 'create'; requestId: string };
  initial: Record<string, string>;
  ctx: { settings: BomSettings; formulas: Formula[]; sf: SfSpec[] };
  canEdit: boolean;
}

const GROUPS: { title: string; fields: [string, string, ('select-uom' | 'select-formula-BK' | 'select-formula-CL' | 'select-sf-BK' | 'select-sf-CL' | 'check')?][] }[] = [
  { title: 'สเปคสินค้า', fields: [['width_input', 'หน้ากว้าง (นิ้ว หรือ M)'], ['thickness_mm', 'หนา (มม.)'], ['length', 'ยาว'], ['length_uom', 'หน่วย', 'select-uom'],
    ['set_length_yd', 'ยาวตั้ง (หลา รวมเผื่อ)'], ['emboss_front', 'EMBOSS หน้า'], ['emboss_back', 'EMBOSS หลัง'], ['core_spec', 'แกน (กว้าง*รู*หนา)']] },
  { title: 'น้ำหนักมาตรฐาน (กก./ม้วน)', fields: [['weight_min', 'MIN'], ['weight_std', 'เฉลี่ย'], ['weight_max', 'MAX']] },
  { title: 'พื้นหลัง', fields: [['backing_sf_code', 'รหัสพื้นหลัง (SF)', 'select-sf-BK'], ['backing_width_in', 'กว้าง (นิ้ว)'], ['backing_thickness_mm', 'หนา (มม.)'],
    ['backing_roll_yd', 'ยาว/ม้วน (หลา)'], ['backing_roll_kg', 'นน./ม้วน (กก.)'], ['bk_formula_code', 'สูตร BK', 'select-formula-BK']] },
  { title: 'พื้นพิมพ์และใสทับหน้า', fields: [['pf_thickness_mm', 'พื้นพิมพ์ หนา (มม.)'], ['cl_thickness_mm', 'ใสทับหน้า หนา (มม.)'],
    ['cl_sf_code', 'รหัสใสทับหน้า (SC)', 'select-sf-CL'], ['cl_formula_code', 'สูตร CL', 'select-formula-CL']] },
  { title: 'อื่น ๆ', fields: [['ref_customers', 'ลูกค้าอ้างอิง (คั่นด้วย ,)'], ['active', 'ใช้งาน', 'check']] },
];

export default function FgEditForm({ mode, initial, ctx, canEdit }: FgEditProps) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: 'bad' | 'info'; text: string } | null>(null);
  const [pending, start] = useTransition();
  const bomCtx = useMemo(() => ({ settings: ctx.settings, formulas: new Map(ctx.formulas.map(f => [f.code, f])), sf: new Map(ctx.sf.map(s => [s.code, s])) }), [ctx]);

  const preview = useMemo(() => {
    const p = parseFgForm(form);
    if (!p.ok) return null;
    const x = p.patch;
    return deriveFg({ code: '', widthInput: x.width_input, thicknessMm: x.thickness_mm, setLengthYd: x.set_length_yd, coreSpec: x.core_spec ?? '',
      weightStd: x.weight_std, backingWidthIn: x.backing_width_in, backingRollYd: x.backing_roll_yd, backingRollKg: x.backing_roll_kg,
      pfThicknessMm: x.pf_thickness_mm, clThicknessMm: x.cl_thickness_mm, bkFormula: x.bk_formula_code, clFormula: x.cl_formula_code,
      backingSfCode: x.backing_sf_code, clSfCode: x.cl_sf_code }, bomCtx);
  }, [form, bomCtx]);

  const set = (k: string, val: string) => { setForm(f => ({ ...f, [k]: val })); setErrors(e => ({ ...e, [k]: '' })); };
  const fmt = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('th-TH', { maximumFractionDigits: 2 }));

  function control(k: string, kind?: string) {
    const common = { className: input, disabled: !canEdit, value: form[k] ?? '', onChange: (e: { target: { value: string } }) => set(k, e.target.value) };
    if (kind === 'select-uom') return <select {...common}><option value="Y">Y (หลา)</option><option value="M">M (เมตร)</option></select>;
    if (kind?.startsWith('select-formula')) {
      const t = kind.split('-')[2];
      return <select {...common}><option value="">—</option>{ctx.formulas.filter(f => f.type === t).map(f => <option key={f.code} value={f.code}>{f.code}</option>)}</select>;
    }
    if (kind?.startsWith('select-sf')) {
      const t = kind.split('-')[2];
      return <select {...common}><option value="">— ไม่ผูกรหัส —</option>{ctx.sf.filter(s => s.type === t).map(s => <option key={s.code} value={s.code}>{`${s.code} · ${s.widthIn}" x ${s.thicknessMm} มม.${s.backPrint ? ` · ${s.backPrint}` : ''}`}</option>)}</select>;
    }
    if (kind === 'check') return <input type="checkbox" disabled={!canEdit} checked={form[k] === 'on'} onChange={e => set(k, e.target.checked ? 'on' : '')} className="h-5 w-5" />;
    return <input {...common} inputMode={/mm|_in|_yd|_kg|weight|length|thickness/.test(k) ? 'decimal' : undefined} />;
  }

  function submit() {
    setMsg(null);
    start(async () => {
      const r = mode.kind === 'edit' ? await updateFg(mode.code, form) : await createFgFromRequest(mode.requestId, form);
      if (!r.ok) {
        setErrors((r as { errors?: Record<string, string> }).errors ?? {});
        return setMsg({ tone: 'bad', text: r.error });
      }
      setMsg({ tone: 'info', text: mode.kind === 'edit' ? 'บันทึกแล้ว' : `สร้าง ${r.fgCode} แล้ว` });
      if (mode.kind === 'create') router.replace(`/master/fg/${r.fgCode}`); else router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title="สถานะ BOM (คำนวณจากค่าที่กรอกตอนนี้)">
        {preview ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Pill tone={preview.ok ? 'ok' : 'warn'}>{preview.status}</Pill>
            <span>Compound/ม้วน {fmt(preview.compoundKgPerRoll)} กก.</span>
            <span>นน.สุทธิคำนวณ {fmt(preview.netWeightCalc)} กก.</span>
            <span>ต่างจากเฉลี่ย {preview.weightDiffPct == null ? '–' : `${(preview.weightDiffPct * 100).toFixed(1)}%`}</span>
          </div>
        ) : <p className="text-sm text-slate-500">กรอกสเปคหลักให้ครบเพื่อดูสถานะ</p>}
      </Card>
      {GROUPS.map(g => (
        <Card key={g.title} title={g.title}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {g.fields.map(([k, label, kind]) => (
              <label key={k} className="flex flex-col gap-1 text-sm text-slate-600">
                {label}{control(k, kind)}
                {errors[k] && <span className="text-xs text-red-700">{errors[k]}</span>}
              </label>
            ))}
          </div>
        </Card>
      ))}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {canEdit && <div><button className={btn.primary} disabled={pending} onClick={submit}>{mode.kind === 'edit' ? 'บันทึก' : 'สร้าง FG'}</button></div>}
    </div>
  );
}
