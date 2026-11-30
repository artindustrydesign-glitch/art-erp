# รูปลายในใบสั่งผลิต — Design (short)

## Intent
ตาราง "ลายและจำนวน" ของใบสั่งผลิตต้องแสดงรูปลายทุกแถว ทั้งบนหน้าจอและในใบพิมพ์ เพื่อให้คนอ่านใบสั่ง (ขาย, ผู้จัดการ, วางแผน, ผลิต) เห็นลายจริง ไม่ต้องอาศัยรหัสอย่างเดียว

## Goals / non-goals
- Goal: รูปลายในฟอร์มกรอกใบสั่ง (ขึ้นทันทีเมื่อกรอกรหัสลาย), หน้าดูใบสั่ง, หน้าพิมพ์ใบสั่ง
- Non-goal: อัปโหลด/แก้รูปในระบบ ERP (รูปยังดูแลที่ Design Master + Google Drive), ซิงก์ลายใหม่อัตโนมัติ (อยู่ใน Plan 4)
- Anti-goal: รูปเสียแล้วหน้า/ใบพิมพ์พัง หรือทำให้เปิด/พิมพ์ใบสั่งไม่ได้

## Constraints
- Design Master (Google Sheet `1nHIqvvpM4VGzdNv8uAVHfUrOhvB6qnglH4T_5ipXADw`, แผ่น `Desing Master`) คอลัมน์ M = `File_ID`, N = `Image_URL`; มีครบ 3,138 ลาย ไฟล์ตั้งเป็น "ทุกคนที่มีลิงก์ดูได้"
- ไม่มีค่าใช้จ่ายเพิ่ม

## Approaches
1. **ดึงรูปจาก Google Drive โดยตรง (เลือกแล้ว)** — เก็บแค่ `File_ID`, แสดงผ่าน `https://drive.google.com/thumbnail?id=<id>&sz=w<size>` ฟรี เห็นรูปใหม่ทันที เสี่ยงรูปหายถ้าเปลี่ยนสิทธิ์ไฟล์
2. คัดลอกรูปเข้า Supabase Storage — เสถียรกว่า แต่ ~240 MB ของโควตาฟรีและต้องซิงก์รูปเอง
ผู้ใช้เลือกทาง 1

## Decided
- รหัสลูกค้าคงไว้ กรอกเอง ไม่เติมอัตโนมัติ (ลูกค้าบางเจ้ากำหนดมาเอง) — ตรงกับระบบปัจจุบัน ไม่ต้องแก้
- ใบพิมพ์: คอลัมน์ ที่ | รูปลาย | รหัสลูกค้า | Pic Name | สั่งผลิต | ผลิตได้ รูปกว้างราว 3 ซม.

## Design (builder's calls, marked)
- DB: `core.designs.image_file_id text` (migration ใหม่) อ่านได้ตาม policy เดิมของ designs
- ข้อมูล: ไฟล์ `data/import/Design_รูป.csv` (ID, File_ID) ดึงจาก Design Master; import สร้าง seed ที่ `update ... set image_file_id = v.fid where image_file_id is distinct from v.fid` (ไม่แตะคอลัมน์อื่น) — my call
- Helper `designImageUrl(fileId, size)` ใน `src/lib/designs/image.ts` (unit test)
- UI: `<img>` ธรรมดา (ไม่ใช้ next/image เพื่อไม่ผ่านบริการปรับรูปที่อาจมีค่าใช้จ่าย) `loading="lazy"`, ไม่มีรหัสรูป/โหลดไม่ได้ → กล่อง "ไม่มีรูป"; คลิกรูปเปิดรูปใหญ่ในแท็บใหม่ — my call
- ฟอร์ม: thumbnail ~48px ข้างช่องลาย; หน้าดู: ~64px; ใบพิมพ์: ~3 ซม. ใช้ sz=w400 — my call
- หน้าพิมพ์รอให้รูปโหลดครบก่อนเปิดหน้าต่างพิมพ์ (ปุ่มพิมพ์) — my call

## Left to the builder
ขนาด thumbnail ที่แน่นอน, ข้อความ alt, การจัดคอลัมน์บนมือถือ
