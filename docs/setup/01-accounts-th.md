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
| `SUPABASE_ACCESS_TOKEN` | https://supabase.com/dashboard/account/tokens → **Generate new token** ชื่อ `github-deploy`, อายุไม่เกิน 1 ปี, Resource access: **Project → art-erp-dev**, Permissions: Preset **Read-only** แล้วตั้ง **Database** และ **Migrations** เป็น **Read-write** → คัดลอก (โชว์ครั้งเดียว) |
| `SUPABASE_DB_PASSWORD` | รหัสผ่านฐานข้อมูลจากขั้นที่ 2 ข้อ 3 |
| `SUPABASE_PROJECT_REF` | Supabase → **Project Settings** → **General** → **Project ID** (ตัวอักษรหน้า `.supabase.co` ในลิงก์โปรเจกต์ ไม่ใช่ Organization slug) |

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
   - Build command: `npx opennextjs-cloudflare build` (แทนค่าเริ่มต้น `npm run build`)
   - Deploy command: `npx opennextjs-cloudflare deploy` (แทนค่าเริ่มต้น `npx wrangler deploy`)
   - ปิด **Enable Preview builds**
5. เปิด **Advanced settings** → **Build variables** เพิ่ม 2 ตัว:

   | ชื่อ | ค่า (หาได้ที่ Supabase → Project Settings → API Keys / Data API) |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL เช่น `https://xxxx.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Publishable key** (ขึ้นต้น `sb_publishable_`) หรือ anon key |

   > สองค่านี้เป็นค่าที่เปิดเผยได้ เพราะเว็บต้องใช้เชื่อมต่อจากเบราว์เซอร์ ระบบความปลอดภัยจริงอยู่ที่สิทธิ์ในฐานข้อมูล
   > แต่ **Secret key / service_role key ห้ามใส่ที่นี่และห้ามส่งในแชต**
6. กด **Deploy** รอประมาณ 3 นาที จะได้ลิงก์เว็บ เช่น `https://art-erp.<ชื่อบัญชี>.workers.dev`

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

4. ถ้า Run ซ้ำแล้วขึ้น `duplicate key` แปลว่ามีอยู่แล้ว ถ้าจะแก้ชื่อให้ใช้ `update core.profiles set display_name = '...' where id = '...';`
5. เปิดลิงก์เว็บจากขั้นที่ 5 → เข้าสู่ระบบ → กด **ข้อมูลสินค้า (FG)** ควรเห็น FG 182 รายการ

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

## ลืมรหัสเข้าเว็บ ERP

แอดมินตั้งรหัสใหม่ให้ได้ที่ Supabase → **SQL Editor** (รันแล้วลบคำสั่งทิ้ง ห้าม Save):

```sql
update auth.users
set encrypted_password = extensions.crypt('รหัสผ่านใหม่', extensions.gen_salt('bf'))
where email = 'อีเมลที่ใช้ล็อกอิน';
```

## หลังตั้งค่าเสร็จ: เปิดการยืนยันตัวตน 2 ชั้น (2FA)

เปิดให้ครบทั้ง GitHub, Supabase (ล็อกอินผ่าน GitHub) และ Cloudflare (Profile → Authentication) ใช้แอป Google Authenticator หรือ Microsoft Authenticator และเก็บ Recovery codes ไว้ในที่ปลอดภัย

## เพิ่มพนักงานและกำหนดบทบาท

1. Supabase → **Authentication → Users → Add user → Create new user** (ใส่อีเมล + รหัสผ่าน, ติ๊ก Auto Confirm) แล้วคัดลอก **User UID**
2. Supabase → **SQL Editor** วางคำสั่งนี้ แก้ 3 จุด แล้วกด Run:

```sql
insert into core.profiles (id, display_name, roles)
values ('UID ของพนักงาน', 'ชื่อที่จะแสดง', '{sales_export}');
```

ตัวอย่างบทบาท (ใส่ได้หลายบทบาท เช่น `'{planner,production}'`):

| ตำแหน่ง | ใส่ใน roles |
|---|---|
| พนักงานขาย ทีมส่งออก | `'{sales_export}'` |
| พนักงานขาย ทีมในประเทศ | `'{sales_domestic}'` |
| ผู้จัดการฝ่ายขาย (อนุมัติใบสั่งผลิต) | `'{sales_manager}'` |
| ฝ่ายวางแผน | `'{planner}'` |
| ผู้ดูแลข้อมูล BOM | `'{bom_admin}'` |

เปลี่ยนบทบาทภายหลัง: `update core.profiles set roles = '{planner}' where id = 'UID';`
ปิดการใช้งานพนักงานที่ลาออก: `update core.profiles set active = false where id = 'UID';` (เข้าระบบได้แต่ไม่เห็นข้อมูลใด ๆ)

## ตั้งรหัสลับฝั่งเซิร์ฟเวอร์ (จำเป็นตั้งแต่แผน 2)

สูตรการผลิตเปิดให้เฉพาะฝ่ายผลิตและฝ่ายวางแผน แต่ระบบยังต้องใช้สูตรตรวจใบสั่งผลิตของฝ่ายขาย จึงให้เว็บ (ฝั่งเซิร์ฟเวอร์เท่านั้น) อ่านสูตรด้วยรหัสลับของ Supabase รหัสนี้ไม่ถูกส่งไปที่เบราว์เซอร์ของผู้ใช้

1. Supabase → **Project Settings → API Keys** → ส่วน **Secret keys** → กด **Copy** ที่ secret key (ขึ้นต้น `sb_secret_`)
   ⚠️ ห้ามส่งในแชต ห้ามใส่ใน GitHub
2. Cloudflare → **Workers & Pages → art-erp → Settings → Variables and Secrets** → **Add**
   - Type: **Secret** (ต้องเลือก Secret เพื่อให้ค่าถูกเข้ารหัสและซ่อนไว้)
   - Variable name: `SUPABASE_SERVICE_ROLE_KEY`
   - Value: วาง secret key
   - กด **Deploy** (หรือ Save and deploy)
3. ถ้าไม่ได้ตั้งค่านี้ ฝ่ายขายจะบันทึกหรือส่งใบสั่งผลิตไม่ได้ และหน้าเว็บจะแจ้งว่า "ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY"
