'use server';

import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '../supabase/server';
import { toRpcError, type ActionResult } from '../sales/workflow';
import { parseFgForm } from './fgForm';

type FormResult = ActionResult<{ errors?: Record<string, string>; fgCode?: string }>;

export async function updateFg(code: string, form: Record<string, string>): Promise<FormResult> {
  const parsed = parseFgForm(form);
  if (!parsed.ok) return { ok: false, error: 'กรุณาแก้ช่องที่มีข้อผิดพลาด', ...{ errors: parsed.errors } } as FormResult;
  const db = (await createServerSupabase()).schema('core');
  const { error, count } = await db.from('fg_master').update(parsed.patch, { count: 'exact' }).eq('fg_code', code);
  if (error) return { ok: false, error: fkMessage(error.message) };
  if (count === 0) return { ok: false, error: 'ไม่มีสิทธิ์แก้ไข FG (ต้องเป็นผู้ดูแล BOM)' };
  revalidatePath('/master/fg');
  return { ok: true, fgCode: code };
}

export async function createFgFromRequest(requestId: string, form: Record<string, string>): Promise<FormResult> {
  const parsed = parseFgForm(form);
  if (!parsed.ok) return { ok: false, error: 'กรุณาแก้ช่องที่มีข้อผิดพลาด', ...{ errors: parsed.errors } } as FormResult;
  const supa = await createServerSupabase();
  const db = supa.schema('core');
  const { data: code, error: codeErr } = await db.rpc('next_fg_code');
  if (codeErr) return { ok: false, error: toRpcError(codeErr) };
  const { error } = await db.from('fg_master').insert({ fg_code: code, ...parsed.patch });
  if (error) return { ok: false, error: fkMessage(error.message) };
  const { data: { user } } = await supa.auth.getUser();
  const upd = await db.from('fg_requests').update({ status: 'done', fg_code: code, resolved_by: user?.id, resolved_at: new Date().toISOString() }).eq('request_id', requestId);
  if (upd.error) return { ok: false, error: toRpcError(upd.error) };
  revalidatePath('/master/fg');
  revalidatePath('/master/fg-requests');
  return { ok: true, fgCode: code as string };
}

export async function rejectFgRequest(requestId: string, reason: string): Promise<ActionResult> {
  if (!reason.trim()) return { ok: false, error: 'ต้องระบุเหตุผล' };
  const supa = await createServerSupabase();
  const db = supa.schema('core');
  const { data: req } = await db.from('fg_requests').select('note').eq('request_id', requestId).maybeSingle();
  const { data: { user } } = await supa.auth.getUser();
  const note = [req?.note, `ไม่อนุมัติ: ${reason.trim()}`].filter(Boolean).join(' | ');
  const { error, count } = await db.from('fg_requests')
    .update({ status: 'rejected', note, resolved_by: user?.id, resolved_at: new Date().toISOString() }, { count: 'exact' }).eq('request_id', requestId);
  revalidatePath('/master/fg-requests');
  if (error) return { ok: false, error: toRpcError(error) };
  return count ? { ok: true } : { ok: false, error: 'ไม่มีสิทธิ์ตอบคำขอนี้ หรือไม่พบคำขอ' };
}

function fkMessage(msg: string): string {
  const m = /Key \((\w+)\)=\(([^)]*)\) is not present/.exec(msg);
  return m ? `ไม่พบรหัส ${m[2]} (${m[1]})` : toRpcError({ message: msg });
}
