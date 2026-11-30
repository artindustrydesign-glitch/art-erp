# คู่มือตั้งค่าบัญชี ART ERP (ทำครั้งเดียว)

ใช้เวลาประมาณ 1 ชั่วโมง ทุกขั้นตอนในคู่มือนี้ **ไม่มีค่าใช้จ่าย** ถ้าหน้าจอไหนขอบัตรเครดิตหรือให้เลือกแผนที่มีราคา ให้หยุดแล้วถาม Claude ก่อน

> ⚠️ **กฎข้อเดียวที่สำคัญที่สุด:** รหัสผ่าน, Token และ Key ทุกตัว **ห้ามวางในแชตกับ Claude** ให้ใส่เฉพาะในช่องตั้งค่าของ GitHub หรือ Cloudflare ตามที่คู่มือบอกเท่านั้น
> เก็บไว้ในโปรแกรมจัดการรหัสผ่าน (เช่น Google Password Manager หรือ Bitwarden)

หน้าจอของแต่ละเว็บอาจเปลี่ยนชื่อเมนูเล็กน้อย ถ้าหาเมนูไม่เจอ ถาม Claude ได้เลย

---

## ขั้นที่ 1: GitHub (ที่เก็บโค้ด)

ค่าใช้จ่าย: ฟรี

1. ไปที่ https://github.com กด **Sign up** แล้วสมัครด้วยอีเมลของบริษัท
2. หลังเข้าสู่ระบบ กดปุ่ม **+** มุมขวาบน → **New repository**
3. ตั้งค่า:
   - Repository name: `art-erp`
   - เลือก **Private** (สำคัญ: โค้ดจะได้ไม่เปิดสาธารณะ)
   - ไม่ต้องติ๊กสร้าง README
4. กด **Create repository**
5. **บอก Claude ในแชตว่า** "สร้าง repo แล้ว ชื่อ `<ชื่อผู้ใช้ GitHub>/art-erp`" ชื่อ repo ไม่ใช่ความลับ ส่งในแชตได้

## ขั้นที่ 2: Supabase (ฐานข้อมูล)

ค่าใช้จ่าย: ฟรี (แผน Free)

1. ไปที่ https://supabase.com กด **Start your project** แล้วเลือก **Continue with GitHub** (ใช้บัญชีจากขั้นที่ 1)
2. สร้าง Organization:
   - Name: `ART Industry`
   - Plan: **Free** ⚠️ อย่าเลือก Pro
3. สร้าง Project:
   - Name: `art-erp-dev`
   - Database Password: กด **Generate a password** → **คัดลอกไปเก็บในโปรแกรมจัดการรหัสผ่าน** (ใช้ในขั้นที่ 3)
   - Region: **Southeast Asia (Singapore)**
   - กด **Create new project** รอประมาณ 2 นาที
4. ปิดการสมัครสมาชิกเอง (ให้แอดมินเป็นคนสร้างบัญชีให้พนักงานเท่านั้น):
   - เมนูซ้าย **Authentication** → **Sign In / Providers**
   - ปิด **Allow new users to sign up**
   - กด **Save**

## ขั้นที่ 3: ใส่รหัสลับให้ GitHub (เพื่อให้ GitHub ติดตั้งฐานข้อมูลให้อัตโนมัติ)

ค่าใช้จ่าย: ฟรี

ต้องเตรียมค่า 3 ตัว:

| ชื่อ | หาได้ที่ไหน |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase → รูปโปรไฟล์มุมขวาบน → **Account preferences** → **Access Tokens** → **Generate new token** ตั้งชื่อ `github-deploy` แล้วคัดลอก (โชว์ครั้งเดียว) |
| `SUPABASE_DB_PASSWORD` | รหัสผ่านฐานข้อมูลจากขั้นที่ 2 ข้อ 3 |
| `SUPABASE_PROJECT_REF` | Supabase → **Project Settings** → **General** → **Project ID** (ตัวอักษรประมาณ 20 ตัว) |

วิธีใส่:
1. GitHub → เปิด repo `art-erp` → **Settings** → **Secrets and variables** → **Actions**
2. กด **New repository secret** ทีละตัว ใส่ Name และ Secret ตามตารางด้านบน
3. ครบ 3 ตัวแล้ว **บอก Claude ว่า "ใส่ secret ครบแล้ว"** (บอกแค่นี้ ห้ามส่งค่า)

## ขั้นที่ 4: ติดตั้งฐานข้อมูลและข้อมูล BOM

ค่าใช้จ่าย: ฟรี (ใช้นาทีฟรีของ GitHub Actions ครั้งละประมาณ 2 นาที จากโควตาฟรี 2,000 นาที/เดือน)

ทำขั้นนี้หลังจาก Claude แจ้งว่า "ส่งโค้ดขึ้น GitHub แล้ว"

1. GitHub → repo `art-erp` → แท็บ **Actions**
2. เลือก **Deploy database** ทางซ้าย
3. กด **Run workflow** → ติ๊ก **Load BOM master data (seed)** → กด **Run workflow** สีเขียว
4. รอจนขึ้นเครื่องหมาย ✅ สีเขียว ถ้าขึ้น ❌ ให้บอก Claude
5. เปิดการเข้าถึงตารางของระบบ (ทำหลังข้อ 4 เพราะตารางต้องถูกสร้างก่อน):
   - Supabase → เมนูซ้าย **Project Settings** → **Data API**
   - ช่อง **Exposed schemas** เพิ่ม `core`, `sales`, `planning` (ของเดิม `public` ให้คงไว้)
   - กด **Save**

> การโหลดข้อมูล BOM (seed) จะเพิ่มเฉพาะรายการที่ยังไม่มีในระบบ ข้อมูลที่แก้ในแอปแล้วจะไม่ถูกเขียนทับ ถ้าการนำเข้าเจอข้อผิดพลาดในไฟล์ ระบบจะหยุดทั้งหมดและไม่โหลดอะไรเลย (ดูรายละเอียดใน `docs/import-report-th.md`)

## ขั้นที่ 5: Cloudflare (ตัวเว็บ)

ค่าใช้จ่าย: ฟรี (แผน Workers Free)

1. ไปที่ https://dash.cloudflare.com/sign-up สมัครด้วยอีเมลบริษัท
2. เมนูซ้าย **Compute (Workers)** หรือ **Workers & Pages** → **Create** → **Import a repository**
3. เชื่อมบัญชี GitHub แล้วเลือก repo `art-erp`
4. ตั้งค่า:
   - Project name: `art-erp`
   - Build command: `npx opennextjs-cloudflare build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
5. เปิด **Advanced settings** → **Build variables** เพิ่ม 2 ตัว:

   | ชื่อ | ค่า (หาได้ที่ Supabase → Project Settings → API Keys / Data API) |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL เช่น `https://xxxx.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Publishable key** (ขึ้นต้น `sb_publishable_`) หรือ anon key |

   > สองค่านี้เป็นค่าที่เปิดเผยได้ เพราะเว็บต้องใช้เชื่อมต่อจากเบราว์เซอร์ ระบบความปลอดภัยจริงอยู่ที่สิทธิ์ในฐานข้อมูล
   > แต่ **Secret key / service_role key ห้ามใส่ที่นี่และห้ามส่งในแชต**
6. กด **Deploy** รอประมาณ 3 นาที จะได้ลิงก์เว็บ เช่น `https://art-erp.<ชื่อบัญชี>.workers.dev`
7. ในหน้าตั้งค่าเดียวกัน → **Variables and Secrets** (Runtime) ใส่ 2 ค่าเดียวกันอีกครั้ง แล้วกด Deploy ใหม่

## ขั้นที่ 6: สร้างบัญชีแอดมินคนแรก (ตัวคุณเอง)

ค่าใช้จ่าย: ฟรี

1. Supabase → **Authentication** → **Users** → **Add user** → **Create new user**
   - ใส่อีเมลและรหัสผ่านของคุณ
   - ติ๊ก **Auto Confirm User**
2. คัดลอก **User UID** ของบัญชีที่เพิ่งสร้าง
3. Supabase → **SQL Editor** → **New query** วางคำสั่งนี้ (แก้ 2 จุดในวงเล็บ) แล้วกด **Run**

```sql
insert into core.profiles (id, display_name, roles)
values ('<User UID ที่คัดลอกมา>', '<ชื่อที่จะแสดง>', '{admin}');
```

4. เปิดลิงก์เว็บจากขั้นที่ 5 → เข้าสู่ระบบ → กด **ข้อมูลสินค้า (FG)** ควรเห็น FG 182 รายการ

### บทบาทที่ใช้ได้ (สำหรับเพิ่มพนักงานภายหลัง)

| รหัสบทบาท | ใคร |
|---|---|
| `sales_export` / `sales_domestic` | พนักงานขาย ทีมส่งออก / ในประเทศ |
| `sales_manager` | ผู้จัดการฝ่ายขาย |
| `planner` | ฝ่ายวางแผน |
| `production` | ฝ่ายผลิต / หัวหน้าเครื่อง |
| `bom_admin` | ผู้ดูแลข้อมูล BOM |
| `executive` | ผู้บริหาร (ดูอย่างเดียว) |
| `admin` | ผู้ดูแลระบบ |

---

## 💰 จุดที่อาจเริ่มมีค่าใช้จ่าย (Claude จะถามก่อนทุกครั้ง)

| บริการ | เมื่อไหร่ | ราคาโดยประมาณ |
|---|---|---|
| Supabase Pro | ตอนเริ่มใช้งานจริง เพื่อให้มีสำรองข้อมูลรายวันและฐานข้อมูลไม่หยุดเองเมื่อไม่มีคนใช้ 1 สัปดาห์ | ~$25/เดือน |
| Cloudflare Workers Paid | ถ้าผู้ใช้เกิน 100,000 ครั้ง/วัน (ไม่น่าเกินสำหรับ 10 คน) | $5/เดือน |
| GitHub Actions | ถ้าเกิน 2,000 นาที/เดือน (ไม่น่าเกิน) | ตามใช้ |

**ข้อควรรู้ของแผนฟรี:** Supabase Free จะหยุดฐานข้อมูลเองถ้าไม่มีคนใช้ 7 วัน (กด Restore ในหน้า Supabase ได้ ข้อมูลไม่หาย) และไม่มีสำรองข้อมูลอัตโนมัติ จึงเหมาะกับช่วงทดลองเท่านั้น
