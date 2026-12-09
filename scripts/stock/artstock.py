"""Build the new Art Stock workbook (.xlsx) from data/stock/out. Upload to Drive converted to Google Sheets, then set the
Summary formulas (see docs/superpowers/specs/2026-12-09-stock-codes-design.md). Usage: python3 -I scripts/stock/artstock.py <out.xlsx> data/stock/out"""
import csv, sys, datetime, openpyxl
from openpyxl.styles import Font, PatternFill
out, d = sys.argv[1], sys.argv[2]
wb = openpyxl.Workbook(); wb.remove(wb.active)
ITEM = ['code', 'category', 'name', 'width', 'thickness', 'unit', 'active', 'note']
def sheet(title, header):
    ws = wb.create_sheet(title); ws.append(header)
    for c in ws[1]: c.font = Font(bold=True)
    ws.freeze_panes = 'A2'; return ws
def rows(path): return list(csv.reader(open(path, encoding='utf-8')))[1:]

r = sheet('อ่านก่อน', ['Art Stock — สต๊อกรวม (รหัสตาม BOM)'])
r['A1'].font = Font(bold=True, size=14)
for line in [
  '', 'ไฟล์สต๊อกรวมไฟล์เดียว แทนไฟล์ Excel เดิม 4 ไฟล์ (สต๊อกพื้นหลังเสื่อ / พื้นพิมพ์สี / พื้นพิมพ์ลาย / ใสทับหน้า)',
  'รหัสทุกตัวยึดไฟล์ "BOM เสื่อน้ำมัน และ ใสสำเร็จรูป": พื้นหลัง SB-xxx · ใสทับหน้า SC-xxx · พื้นพิมพ์สี SP-xxx/Cxx · พื้นพิมพ์ลาย SP-xxx/<รหัสลาย>',
  '', 'วิธีบันทึก',
  '• ทุกการเคลื่อนไหวบันทึกในแท็บ Transactions หนึ่งแถวต่อหนึ่งครั้ง — แท็บ Summary คำนวณ รับเข้า / จ่ายออก / คงเหลือ ให้เอง (ห้ามพิมพ์ทับ)',
  '• type: ยกมา (ยอดตั้งต้น) · รับเข้า · จ่ายออก · ปรับยอด (+ เพิ่ม / − ลด จากการนับจริง)',
  '• docNo: จ่ายออก ต้องใส่เลขใบสั่งงาน เช่น WO-6911-0004-CD1 · รับเข้าจากการผลิต ใส่เลขใบสั่งงานที่ผลิต (ระบบ ERP ใช้ตัดยอดจอง)',
  '• code ต้องมีอยู่ในแท็บหมวด (พื้นหลังเสื่อ ฯลฯ) ก่อน — ของใหม่ให้เพิ่มแถวในแท็บหมวด ใช้รหัสจากไฟล์ BOM',
  '• หน่วย: ม้วนฟิล์ม = หลา · แกน = ชิ้น · วัตถุดิบ = กก. (ตามช่อง unit)',
  '', 'สถานะข้อมูลตั้งต้น',
]: r.append([line])
for line in open(f'{d}/report.txt', encoding='utf-8').read().splitlines(): r.append([line])
r.append(['รายการ "ต้องตรวจ" ยังไม่อยู่ในสต๊อก — ดูแท็บ แปลงรหัส (รอตรวจ) แล้วเพิ่มเข้าเมื่อเลือกรหัสแล้ว'])
r.column_dimensions['A'].width = 130

sheet('EditLog', ['time', 'editedBy', 'code', 'before', 'after'])
sheet('DeleteLog', ['time', 'deletedBy', 'code', 'row'])
sheet('Admins', ['email'])
for tab, f in [('พื้นพิมพ์ลาย', 'printed'), ('พื้นพิมพ์สี', 'pfcolor'), ('พื้นหลังเสื่อ', 'backing'), ('ใสทับหน้า', 'clear')]:
    ws = sheet(tab, ITEM)
    for x in rows(f'{d}/items_{f}.csv'):
        ws.append([x[0], x[1], x[2], float(x[3]) if x[3] else None, float(x[4]) if x[4] else None, x[5], x[6] == 'TRUE', x[7]])
for tab in ['แกนกระดาษ', 'วัตถุดิบ', 'สำเร็จรูป']:
    sheet(tab, ITEM)
t = sheet('Transactions', ['id', 'date', 'code', 'type', 'qty', 'note', 'user', 'createdAt', 'reason', 'docNo'])
for x in rows(f'{d}/opening.csv'):
    day = datetime.date.fromisoformat(x[1])
    t.append([x[0], day, x[2], x[3], float(x[4]), x[5], x[6], day, x[8], x[9]])
for c in t['B'][1:] + t['H'][1:]: c.number_format = 'yyyy-mm-dd'
sheet('Summary', ['รหัส', 'หมวด', 'รายการ', 'ขนาด (กว้าง x หนา)', 'รับเข้า', 'จ่ายออก', 'คงเหลือ'])
m = sheet('แปลงรหัส (รอตรวจ)', ['หมวด', 'รหัสเดิม', 'ชื่อเดิม', 'รหัสใหม่', 'สถานะ', 'เหตุผล', 'ตัวเลือก', 'ยอดคงเหลือ (หลา)'])
fills = {'ต้องตรวจ': 'FFF4CC', 'เสนอใหม่': 'FFE1DC'}
for x in rows(f'{d}/code_map.csv'):
    m.append(x[:7] + [float(x[7])])
    f = fills.get(x[4])
    if f:
        for c in m[m.max_row]: c.fill = PatternFill('solid', fgColor=f)
m.auto_filter.ref = m.dimensions
wb.save(out)
print({ws.title: ws.max_row for ws in wb.worksheets})
