# รูปลายในใบสั่งผลิต Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แสดงรูปลาย (จาก Google Drive) ในฟอร์มใบสั่ง หน้าดูใบสั่ง ใบพิมพ์ และหน้า WO ฝ่ายวางแผน

**Architecture:** เก็บ `image_file_id` ใน `core.designs` (นำเข้าจาก `data/import/Design_รูป.csv`), helper สร้าง URL thumbnail ของ Drive, คอมโพเนนต์ `DesignThumb` (client) แสดงรูป/กรอบ "ไม่มีรูป"

**Tech Stack:** Supabase Postgres migration, import scripts (TS), Next.js 15, Vitest

**Spec:** `docs/superpowers/specs/2026-11-30-design-images-design.md`

## Global Constraints
- URL: `https://drive.google.com/thumbnail?id=<fileId>&sz=w<size>`
- ใช้ `<img>` ธรรมดา ไม่ใช้ next/image; `loading="lazy"` ยกเว้นใบพิมพ์ (eager)
- รูปเสีย/ไม่มีรหัส → กรอบ "ไม่มีรูป" ห้ามทำให้หน้าใช้ไม่ได้
- seed ต้องไม่แตะคอลัมน์อื่นของ designs นอกจาก `image_file_id`
- รหัสลูกค้า: ไม่เปลี่ยนพฤติกรรม (กรอกเอง)

## Review Focus
- ลายที่ไม่มี File_ID (ลายเพิ่มใหม่ภายหลัง) → "ไม่มีรูป" (test ใน Task 2)
- File_ID มีอักขระแปลก → ต้อง encode ใน URL (test ใน Task 2)
- ไฟล์ Design_รูป.csv ไม่มี → import ยังสร้าง seed ได้ ไม่ error (test ใน Task 1)
- รหัสลายในใบสั่งพิมพ์ตัวเล็ก/ใหญ่ไม่ตรง → ใบสั่งเก็บรหัส canonical อยู่แล้ว ใช้ lookup ตรง
- ใบพิมพ์มีหลายสิบแถว → รูปไม่ทำให้แถวแตกข้ามหน้า (`break-inside: avoid` ต่อแถว)

---

### Task 1: ข้อมูลรหัสรูป (DB + import)

**Files:**
- Create: `supabase/migrations/20261210000001_design_images.sql` — `alter table core.designs add column image_file_id text;`
- Create: `data/import/Design_รูป.csv` (ID, File_ID — ดึงจาก Design Master แล้ว)
- Modify: `scripts/import/build.ts` (HEADERS `'Design_รูป': [[0,'ID'],[1,'File_ID']]`, `DesignRow.imageFileId: string | null`), `scripts/import/seedSql.ts`
- Test: `scripts/import/__tests__/build.test.ts`, `scripts/import/__tests__/report.test.ts`, `tests/db/designImages.test.ts`

**Interfaces:** Produces `core.designs.image_file_id`, `DesignRow.imageFileId`

- [ ] build test: `Design_รูป` row `['A001-1','abc123XYZ_-']` → `designs[0].imageFileId === 'abc123XYZ_-'`; ไม่มีชีต `Design_รูป` → `imageFileId === null` และไม่มี issue error ของ `Design_รูป`
- [ ] seed test: SQL มี `insert into core.designs (design_id, pattern_code, color_no, design_status, print_color_raw, image_file_id)` และ `update core.designs d set image_file_id = v.image_file_id from (values ('A001-1', 'abc')) v(design_id, image_file_id) where d.design_id = v.design_id and d.image_file_id is distinct from v.image_file_id;`
- [ ] db test: active user อ่าน `image_file_id` ได้; seed update ไม่เปลี่ยน `design_status` ที่แก้ไว้
- [ ] implement, run unit+db, commit

### Task 2: helper + DesignThumb

**Files:**
- Create: `src/lib/designs/image.ts` — `designImageUrl(fileId: string | null | undefined, width?: number /* default 400 */): string | null`
- Create: `src/components/DesignThumb.tsx` (client) — props `{ fileId: string | null | undefined; designId: string; className?: string; eager?: boolean; link?: boolean }`; onError → กรอบ "ไม่มีรูป"; `link` → `<a href={designImageUrl(id,1600)} target="_blank">`
- Test: `src/lib/designs/__tests__/image.test.ts`

- [ ] tests: null/''/'  ' → null; `'abc'` → `https://drive.google.com/thumbnail?id=abc&sz=w400`; width 1600; `'a&b'` → `id=a%26b`
- [ ] implement, run, commit

### Task 3: แสดงรูปในหน้าจอและใบพิมพ์

**Files:**
- Modify: `src/lib/sales/loaders.ts` — `loadDesignList` คืน `{ id, status, imageFileId }`; `loadOrder` lines มี `imageFileId: string | null` (query `core.designs` ด้วย `.in('design_id', ids)`)
- Modify: `src/app/(app)/sales/OrderForm.tsx` — thumbnail 48px ในแถวลาย (link)
- Modify: `src/app/(app)/sales/[id]/OrderView.tsx` — คอลัมน์ "รูป" 64px (link)
- Modify: `src/app/(app)/sales/[id]/print/page.tsx` — คอลัมน์ "รูปลาย" กว้าง 30mm สูง 20mm (`object-contain`, eager), แถว `break-inside: avoid`
- Modify: `src/app/(app)/sales/[id]/print/PrintButton.tsx` — รอ `img.complete` ทุกภาพ (สูงสุด 5 วินาที) แล้วจึง `window.print()`
- Modify: `src/app/(app)/planning/wo/[id]/page.tsx` — คอลัมน์รูป 48px

- [ ] typecheck/lint/unit ผ่าน
- [ ] ตรวจด้วย Playwright กับ Supabase local: ฟอร์ม, หน้าดู, ใบพิมพ์ มีรูป; ลายไม่มีรหัส → "ไม่มีรูป"
- [ ] commit
