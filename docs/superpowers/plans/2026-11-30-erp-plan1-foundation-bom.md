# ART ERP — Plan 1: Foundation, Master Data & BOM Engine — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the ART ERP project with a Supabase schema, roles and row-level security; move the BOM master data out of Google Sheets; and build a BOM engine that reproduces the workbook's numbers exactly. That engine is what the sales and planning modules (Plans 2–4) will build on.

**Architecture:**
- One Next.js app talks to a Supabase Postgres database. The database is split into `core`, `sales` and `planning` schemas. This plan only creates `core` and empty `sales` and `planning` schemas.
- BOM maths lives in pure TypeScript (`src/lib/bom`) with no I/O. It is tested against values exported from the "BOM ฝ่ายผลิต" workbook.
- Master data comes in once from CSV exports of the workbooks. An import script writes a Thai data-issues report and a seed SQL file.
- Secrets never pass through chat. Deployment goes through GitHub Actions, using secrets the user enters in the GitHub and Cloudflare web UIs.

**Tech Stack:**
- Node 22, TypeScript 5 (strict), Next.js 15 (App Router), Tailwind 4, `@supabase/ssr` + `@supabase/supabase-js` 2
- Vitest 3, `pg` 8 for DB tests against local PostgreSQL 16, `csv-parse` 5
- `@opennextjs/cloudflare` for deploying to Cloudflare

**Spec:** `docs/superpowers/specs/2026-11-30-erp-sales-planning-design.md` (approved 2026-11-30). Also read: workbook "BOM ฝ่ายผลิต" (Drive id `10x0R2t5GqkXUA4c7vTdrxAf7Mei9vSt_bJhevNVrL_M`), sheet `โครงสร้างข้อมูล`. That sheet is the data dictionary: table names, `api_field` names, types, PK/FK, input vs calculated.

**Roadmap (later plans, written after this one lands, because they build on the schema fixed here):**
- Plan 2: sales production order → FG selection → approval → WO number + BOM snapshot
- Plan 3: planning — inbox, work-order breakdown, machine queue, material check, plan approval
- Plan 4: machine-floor tablets (PIN), production records feeding back to sales, Design Master and stock-sheet sync, weekly backup to Drive

## Global Constraints

- **No paid service without asking first.** Every account in this plan is a free tier: GitHub Free, Supabase Free, Cloudflare Workers/Pages Free, GitHub Actions free minutes. If any step would need a paid plan, stop and ask the user.
- **Secrets never go in chat, in the repo, or in logs.** They go only in GitHub repo secrets, Cloudflare env vars, or a local `.env.local`, which must be in `.gitignore`.
- Supabase region: Singapore (`ap-southeast-1`). Projects: `art-erp-dev` now; `art-erp-prod` comes later and only after the user approves it.
- UI text is Thai. Dates are stored in ISO format (CE) and shown in the Buddhist calendar (พ.ศ.).
- Table and column names follow the `api_table` and `api_field` values in the `โครงสร้างข้อมูล` sheet exactly.
- Unit constants come from the workbook's `ค่าตั้งต้น` sheet:
  - inch→m `0.0254`
  - yard→m `0.9144`
  - weight tolerance `0.03`
  - extra BOM loss `0` (stored as a setting, not hard-coded)
  - PF estimate formula `PF-01`
- Status strings shown to users must match the workbook's Thai text exactly (listed in Task 3), so people recognise them.
- Every master-data write is audit-logged. Permissions are enforced by RLS, not only by the UI.

## Review Focus

1. **FG width written as metres** (`"1.5M"`, `"2.2M"`) instead of inches (`72`). `widthM` must parse it (1.5), not return NaN. *(Test: Task 3 `width parses metre strings`.)*
2. **FG with a missing or zero-density formula, or missing thickness.** It must get a not-OK status with the workbook's reason, never NaN or Infinity in kg. *(Test: Task 3 `missing pf thickness gives waiting status, pf kg 0`; Task 4 `unknown formula is a check failure`.)*
3. **Duplicate FG specs** (FG-0143 and FG-0144 are identical) and duplicate FG codes in the CSV. Import must finish and list them in the report, not crash or silently drop rows. *(Test: Task 5 `duplicate spec reported, both kept`.)*
4. **Design Master colour names with stray spaces or spelling variants** (the workbook applies `TRIM` before alias lookup). Lookup must trim. An unknown alias gives `ไม่พบ ID หรือสี`, not an exception. *(Test: Task 4 `trims color name`, `unknown alias`.)*
5. **A non-admin trying to edit master data.** RLS must reject it even through the API, not only hide the button. *(Test: Task 2 `sales user cannot update fg_master`.)*

---

## File Structure

```
art-erp/
  package.json  tsconfig.json  vitest.config.ts  .gitignore  .env.example
  next.config.ts  open-next.config.ts  wrangler.jsonc
  supabase/
    config.toml
    migrations/
      20261201000001_core_foundation.sql   # schemas, app_role enum, profiles, has_role(), audit_log + trigger fn
      20261201000002_core_master.sql       # settings, rm_master, formula_header/line, print_color, color_alias, sf_master, fg_master, machines + RLS + audit triggers
    test-support/auth_stub.sql             # local stand-in for Supabase auth schema/roles (tests only)
    seed/                                  # generated by import script (git-ignored except .gitkeep)
  src/
    lib/bom/
      constants.ts   types.ts   sf.ts   fg.ts   woLine.ts   explode.ts   index.ts
      __tests__/sf.test.ts  fg.test.ts  woLine.test.ts  explode.test.ts  golden.test.ts
      __fixtures__/fg_expected.json        # exported workbook computed columns
    lib/supabase/server.ts  client.ts
    lib/thaiDate.ts  + __tests__/thaiDate.test.ts
    app/layout.tsx  app/login/page.tsx  app/master/fg/page.tsx  app/page.tsx  middleware.ts
  scripts/import/
    csv.ts  build.ts  report.ts  seedSql.ts  run.ts
    __tests__/build.test.ts  report.test.ts
  data/import/                             # CSV exports of workbook sheets (committed; no secrets)
  tests/db/harness.ts  tests/db/rls.test.ts  tests/db/audit.test.ts
  .github/workflows/ci.yml  deploy-db.yml
  docs/setup/01-accounts-th.md             # Thai click-by-click guide for the user
```

---

### Task 1: Project scaffold, local DB test harness, Thai date helper

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.env.example`, `supabase/config.toml`, `supabase/test-support/auth_stub.sql`, `tests/db/harness.ts`, `src/lib/thaiDate.ts`, `src/lib/__tests__/thaiDate.test.ts`, `.github/workflows/ci.yml`

**Interfaces:**
- Produces:
  - `createTestDb(): Promise<TestDb>` creates a fresh database `art_test_<rand>` on local PG16, applies `auth_stub.sql`, then every file in `supabase/migrations` in name order.
  - `TestDb = { pool: pg.Pool; drop(): Promise<void> }`
  - `asUser<T>(db: TestDb, uid: string | null, fn: (c: pg.PoolClient) => Promise<T>): Promise<T>` runs `fn` in a transaction. When `uid` is null it uses `SET LOCAL ROLE anon`. Otherwise it runs `SET LOCAL ROLE authenticated` and `set_config('request.jwt.claim.sub', uid, true)`.
  - `asService<T>(db, fn)` is the same but with no role switch (superuser, bypasses RLS). Tests use it for setup.
  - `toThaiDate(iso: string): string` returns `"17/11/2569"`.
  - `toThaiYY(isoDate: string): string` returns `"69"` (2-digit BE year, used later for WO numbers).

- [ ] **Step 1:** `npx create-next-app@15 art-erp --ts --tailwind --app --src-dir --eslint --use-npm --no-import-alias`, then add `vitest@3 pg@8 @types/pg csv-parse@5 @supabase/supabase-js@2 @supabase/ssr` and the `npm run test` and `npm run test:db` scripts. Put `.env.local`, `supabase/seed/*.sql` and `.open-next/` in `.gitignore`. `.env.example` lists `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `TEST_PG_URL=postgres://postgres@localhost:5432/postgres` with empty values except the last.

- [ ] **Step 2:** Write `auth_stub.sql`:
  - roles `anon`, `authenticated`, `service_role` (NOLOGIN, `IF NOT EXISTS` guarded)
  - schema `auth` and table `auth.users(id uuid primary key, email text)`
  - `auth.uid()` = `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`
  - `GRANT USAGE ON SCHEMA auth TO anon, authenticated`

- [ ] **Step 3: Write the failing test** `src/lib/__tests__/thaiDate.test.ts`:
```ts
expect(toThaiDate('2026-11-17')).toBe('17/11/2569');
expect(toThaiDate('2026-01-05')).toBe('05/01/2569');
expect(toThaiYY('2026-11-30')).toBe('69');
expect(toThaiYY('2027-01-01')).toBe('70');
```
Run: `npx vitest run src/lib/__tests__/thaiDate.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3b:** Implement `src/lib/thaiDate.ts`. Parse the string parts; don't use `Date` (avoids TZ shifts). Run again. Expected: PASS.

- [ ] **Step 4:** Start local PG if it is not running: `sudo pg_ctlcluster 16 main start` (or `service postgresql start`). Write `tests/db/harness.ts` plus a smoke test, `harness smoke: auth.uid() reflects asUser`:
```ts
const db = await createTestDb();
const uid = '00000000-0000-0000-0000-000000000001';
expect(await asUser(db, uid, c => c.query('select auth.uid() as u').then(r => r.rows[0].u))).toBe(uid);
await db.drop();
```
Run: `npm run test:db`. Expected: PASS.

- [ ] **Step 5:** Write `ci.yml`. On push/PR: setup-node 22, `services: postgres:16` (password `postgres`), `npm ci`, `npm run lint`, `npm run test`, `npm run test:db` with `TEST_PG_URL`.

- [ ] **Step 6: Commit** `chore: scaffold Next.js app, DB test harness, Thai date helper`

---

### Task 2: Core schema: roles, profiles, audit log, master tables, RLS

**Files:**
- Create: `supabase/migrations/20261201000001_core_foundation.sql`, `supabase/migrations/20261201000002_core_master.sql`
- Test: `tests/db/rls.test.ts`, `tests/db/audit.test.ts`

**Interfaces:**
- Consumes: `createTestDb`, `asUser` and `asService` from Task 1.
- Produces (SQL):
  - schemas `core`, `sales`, `planning`
  - enum `core.app_role`: `'sales_export','sales_domestic','sales_manager','planner','production','bom_admin','executive','admin'`
  - `core.profiles(id uuid pk references auth.users on delete cascade, display_name text not null, roles core.app_role[] not null default '{}', active boolean not null default true, created_at timestamptz default now())`
  - `core.has_role(r core.app_role) returns boolean`: `security definer`, `stable`, `search_path=''`. True if the caller's active profile has `r` or `'admin'`.
  - `core.audit_log(id bigserial pk, table_name text, row_pk text, action text check (action in ('INSERT','UPDATE','DELETE')), old_row jsonb, new_row jsonb, actor uuid, at timestamptz default now())`
  - trigger function `core.audit_row()`. It reads the PK column name from `TG_ARGV[0]`.
  - Master tables, with columns from `โครงสร้างข้อมูล` rows marked `กรอก` (input). Calculated columns are NOT stored; the BOM engine derives them.
    - `core.settings(setting_name pk, setting_value text, note)`
    - `core.rm_master(rm_code pk, rm_name, rm_group, uom check in ('กก.','ชิ้น'), note)`
    - `core.formula_header(formula_code pk, formula_type check in ('BK','PF','CL'), formula_name, density numeric(6,3), note)`
    - `core.formula_line(formula_code fk, rm_code fk, qty numeric(12,4) not null check (qty >= 0), pk(formula_code, rm_code))`
    - `core.print_color(color_code pk, color_name unique, formula_code fk)`
    - `core.color_alias(alias_name pk, color_name fk → print_color.color_name, note)`
    - `core.sf_master(...)`, columns A–N and Q of SF_Master
    - `core.fg_master(...)`. Input columns of FG_Master:
      - A, C as `ref_customers text[]`, D as `width_input text`, F–I, K–U, W, Y, AA, AB, AM, AO
      - plus `active boolean default true`
    - `core.machines(machine_code, machine_group, product, product_type check in ('WIP','FG'), wo_prefix, note, pk(machine_code, product))` from sheet `เครื่องจักร` of the second workbook
- RLS on every `core` master table:
  - `SELECT` to `authenticated`
  - `INSERT/UPDATE/DELETE` only where `core.has_role('bom_admin')`
  - `core.profiles`: a user selects their own row; `admin` selects and updates all
  - `core.audit_log`: `SELECT` for `admin` and `executive`; no direct writes (trigger only, `security definer`)
- Grants: `usage` on the schemas and `select, insert, update, delete` on the tables to `authenticated`. RLS does the narrowing.

- [ ] **Step 1: Write failing tests** `tests/db/rls.test.ts`. Seed via `asService`: 2 users in `auth.users` plus profiles — `sales` with `{sales_export}` and `bom` with `{bom_admin}` — and one `fg_master` row `FG-0050`. Tests:
  - `sales user can read fg_master`: `select count(*)` = 1
  - `sales user cannot update fg_master`: `update core.fg_master set weight_std=1 where fg_code='FG-0050'` → `rowCount` 0, and the value is unchanged when re-read via asService
  - `bom_admin can update fg_master`: `rowCount` 1
  - `anon sees nothing`: anon select → 0 rows, or permission denied
  - `inactive admin has no rights`: set `active=false` on an admin → update `rowCount` 0

- [ ] **Step 2:** Run `npm run test:db -- rls`. Expected: FAIL (relation does not exist).

- [ ] **Step 3:** Write both migrations.

- [ ] **Step 4:** Run. Expected: PASS.

- [ ] **Step 5: Write failing test** `tests/db/audit.test.ts`, `update by bom_admin writes audit row with actor and old/new`:
```ts
// after bom user updates weight_std 18.14 -> 18.20
const r = await asService(db, c => c.query(`select * from core.audit_log where table_name='fg_master'`));
expect(r.rows).toHaveLength(1);
expect(r.rows[0]).toMatchObject({ action: 'UPDATE', row_pk: 'FG-0050', actor: BOM_UID });
expect(r.rows[0].old_row.weight_std).toBe('18.14'); // numeric → string via pg
```
Run: expected FAIL until the triggers are attached. Then attach `core.audit_row('fg_code')` (and the matching PK per table) to every master table. Expected: PASS.

- [ ] **Step 6: Commit** `feat(db): core schema, roles, RLS and audit log`

---

### Task 3: BOM engine — SF and FG derived values and spec status

**Files:**
- Create: `src/lib/bom/constants.ts`, `types.ts`, `sf.ts`, `fg.ts`, `index.ts`
- Test: `src/lib/bom/__tests__/sf.test.ts`, `fg.test.ts`

**Interfaces:**
- Produces:
```ts
// constants.ts
export const IN_TO_M = 0.0254; export const YD_TO_M = 0.9144;
// types.ts
export interface BomSettings { weightTolerance: number; lossPct: number; pfEstFormula: string }
export interface Formula { code: string; type: 'BK'|'PF'|'CL'; density: number|null; lines: { rmCode: string; qty: number }[] }
export interface SfSpec { code: string; type: 'BK'|'PF'|'CL'; widthIn: number|null; thicknessMm: number|null; rollLengthYd: number|null; backPrint: string|null; weightStd: number|null; speedPlan: number|null }
export interface FgSpec { code: string; widthInput: string; thicknessMm: number; setLengthYd: number; coreSpec: string;
  weightStd: number|null; backingWidthIn: number; backingRollYd: number|null; backingRollKg: number|null;
  pfThicknessMm: number|null; clThicknessMm: number|null; bkFormula: string|null; clFormula: string|null;
  backingSfCode: string|null; clSfCode: string|null }
export interface BomContext { settings: BomSettings; formulas: Map<string, Formula>; sf: Map<string, SfSpec> }
export interface FgDerived { widthM: number|null; setLengthM: number; fgAreaM2: number|null; prodAreaM2: number;
  backingKgM2: number|null; bkKgPerRoll: number|null; pfKgPerRollEst: number; clKgPerRoll: number|null;
  compoundKgPerRoll: number|null; netWeightCalc: number|null; weightDiffPct: number|null; backLogo: string;
  status: string; ok: boolean }
// sf.ts
export function sfKgPerM2(sf: SfSpec): number | null
// fg.ts
export function parseWidthM(widthInput: string): number | null
export function deriveFg(fg: FgSpec, ctx: BomContext): FgDerived
```

Formulas (each one is a workbook formula, cell references in brackets):
- `parseWidthM`: if the input is numeric → `n × 0.0254`. Otherwise strip "M" (case-insensitive) → `Number`. Unparseable → `null`. [E]
- `setLengthM = setLengthYd × 0.9144` [J]
- `fgAreaM2 = widthM × setLengthM` [AC]
- `prodAreaM2 = backingWidthIn × 0.0254 × setLengthM` [AD]
- `sfKgPerM2 = weightStd ÷ (widthIn × 0.0254 × rollLengthYd × 0.9144)`. Null if `weightStd` is null or 0. [SF!O]
- `backingKgM2`:
  - if `backingSfCode` is set → `sfKgPerM2(sf)`
  - else → `backingRollKg ÷ (backingWidthIn × 0.0254 × backingRollYd × 0.9144)`
  - null on failure [AE]
- `bkKgPerRoll = backingKgM2 × prodAreaM2` [AF]
- `pfKgPerRollEst`:
  - 0 if `pfThicknessMm` is null or the `settings.pfEstFormula` formula is missing or has no density
  - else `pfThicknessMm × density(pfEstFormula) × prodAreaM2` [AG]
- `clKgPerRoll`:
  - if `clSfCode` is set → `sfKgPerM2(sf) × prodAreaM2`
  - else → `clThicknessMm × density(clFormula) × prodAreaM2`
  - null on failure [AH]
- `compoundKgPerRoll = bk + pf + cl` [AI]
- `netWeightCalc = compound × widthM ÷ (backingWidthIn × 0.0254)` [AJ]
- `weightDiffPct = net ÷ weightStd − 1` [AK]
- `backLogo = sf.get(backingSfCode)?.backPrint ?? ''` [X]
- `status` [AL] — the first matching rule wins, and the text is exact:
  1. `backingKgM2 == null` → `ไม่มีน้ำหนักพื้นหลัง: ระบุรหัสพื้นหลัง (SF)`
  2. `clSfCode` set and `clKgPerRoll` is 0 or null → `รหัสใส (SC) ไม่มีน้ำหนักในสเปค`
  3. `pfThicknessMm == null || (clThicknessMm == null && !clSfCode)` → `รอกรอกความหนาพื้นพิมพ์/ใส`
  4. `clSfCode` and `clThicknessMm` both set and `|clThicknessMm − sf.thicknessMm| > 0.0005` → `ความหนาใสไม่ตรงกับรหัส SC`
  5. `|weightDiffPct| > weightTolerance` → `ต่างจากมาตรฐานเกินพิกัด`
  6. one of the codes missing → `OK (ยังไม่ผูกรหัส: ` + (`พื้นหลัง ` if no backing code) + (`ใส` if no SC) + `)`
  7. else `OK`
- `ok = status.startsWith('OK')`

- [ ] **Step 1: Write failing tests.** Fixture FG-0050 as in the workbook row 52:
  - `widthInput '72'`, `thicknessMm 0.35`, `setLengthYd 22.30971128608924`
  - `backingWidthIn 76`, `backingRollYd 1300`, `backingRollKg 910`
  - `pf null`, `cl 0.008`, `bk 'BK-01'`, `cl 'CL-01'`
  - `backingSfCode 'SB-023'`, `clSfCode 'SC-018'`

  SB-023 and SC-018 take their values from the CSV fixture in Task 6. For the unit tests use inline specs: `SB-X {widthIn 76, rollLengthYd 1300, weightStd 910}` and `CL-01 density 1.274`, with `backingSfCode null` and `clSfCode null`. Tests:
  - `width parses inches`: `parseWidthM('72')` ≈ 1.8288
  - `width parses metre strings`: `parseWidthM('1.5M')` = 1.5, `parseWidthM('2.2m')` = 2.2, `parseWidthM('abc')` = null
  - `areas`: `setLengthM` ≈ 20.40 (±0.005), `prodAreaM2` ≈ 39.38 (±0.01)
  - `backing kg/m2 from roll`: `backingKgM2` ≈ 0.397 (±0.0005), `bkKgPerRoll` ≈ 15.62 (±0.01)
  - `missing pf thickness gives waiting status, pf kg 0`: `pfKgPerRollEst` = 0, `status` = `'รอกรอกความหนาพื้นพิมพ์/ใส'`, `ok` = false
  - `cl from thickness × density`: `clKgPerRoll` ≈ 0.008 × 1.274 × 39.38 (±0.01)
  - `status priority: no backing weight wins`: `backingRollKg null`, no SF → status rule 1
  - `ok without codes`: give pf 0.06 + PF-01 density 1.3 and a weight within ±3% → `'OK (ยังไม่ผูกรหัส: พื้นหลัง ใส)'`
  - `sfKgPerM2 zero weight → null`

- [ ] **Step 2:** Run `npx vitest run src/lib/bom`. Expected: FAIL.

- [ ] **Step 3:** Implement `sf.ts` and `fg.ts`. No rounding inside the engine; round only for display.

- [ ] **Step 4:** Run. Expected: PASS.

- [ ] **Step 5: Commit** `feat(bom): FG/SF derived values and spec status`

---

### Task 4: BOM engine — WO-line BOM and raw-material explosion

**Files:**
- Create: `src/lib/bom/woLine.ts`, `src/lib/bom/explode.ts`
- Test: `src/lib/bom/__tests__/woLine.test.ts`, `explode.test.ts`

**Interfaces:**
- Consumes: `deriveFg`, `BomContext` (Task 3)
- Produces:
```ts
export interface DesignInfo { status: string; printColorRaw: string }
export interface ColorContext { designs: Map<string, DesignInfo>; colorAlias: Map<string, string>; printColorFormula: Map<string, string> }
export interface BkShare { formulaCode: string; share: number }
export interface WoLineInput { fg: FgSpec; designId: string; qtyRolls: number; bkOverride?: BkShare[] }
export interface LayerKg { layer: 'BK'|'PF'|'CL'; formulaCode: string; kg: number }
export interface WoLineBom { colorName: string|null; designStatus: string|null; layers: LayerKg[];
  coreQty: number; coreSpec: string; backLogo: string; checkStatus: string; ok: boolean }
export function computeWoLineBom(input: WoLineInput, ctx: BomContext & ColorContext): WoLineBom
export function explodeRm(layers: LayerKg[], formulas: Map<string, Formula>): { rmCode: string; kg: number }[]
```

Rules (workbook `WO_รายการ` columns F–R):
- `loss = 1 + settings.lossPct`
- **Colour lookup:**
  - `colorName = colorAlias.get(designs.get(designId).printColorRaw.trim())`
  - `pfFormula = printColorFormula.get(colorName)`
- **BK layer** = `deriveFg.bkKgPerRoll × qty × loss`
  - With `bkOverride` it splits by share: one `LayerKg` per share, `kg × share`
  - Without override it uses `fg.bkFormula`
- **PF layer** = `fg.pfThicknessMm × density(pfFormula) × prodAreaM2 × qty × loss`
- **CL layer** = `clKgPerRoll × qty × loss` with `fg.clFormula`
- **Core and logo:** `coreQty = qtyRolls`, `coreSpec = fg.coreSpec`
- **`checkStatus`** — the first matching rule wins, and the text is exact:
  1. `designId` empty → `รอกรอกรหัสลาย`
  2. design not found, or its colour/alias not found → `ไม่พบ ID หรือสี`
  3. `designStatus === 'ยกเลิก'` → `ลายถูกยกเลิก`
  4. no `pfFormula` → `ไม่พบสีพื้นพิมพ์/สูตร PF`
  5. PF kg can't be computed (no thickness or no density) → `FG ยังไม่มีความหนาพื้นพิมพ์/ใส`
  6. `bkOverride` given and `|Σshare − 1| > 0.0001` → `สัดส่วนสูตร BK ไม่ครบ 100%`
  7. a formula code used by a layer is missing from `formulas` → `ไม่พบสูตร <code>` *(new guard; the workbook has no equivalent)*
  8. else `OK`
- **`explodeRm`:** for each layer, `kg × (line.qty ÷ Σqty of that formula)`, summed by `rmCode` and sorted by `rmCode`. Formulas with `Σqty = 0` are skipped, because `computeWoLineBom` has already failed rule 7 or 5 for them.

- [ ] **Step 1: Write failing tests.** Fixture:
  - FG with `pf 0.06`, `cl 0.008`, prodArea as Task 3, `PF-02 density 1.3`
  - design `A001-5 {status 'พร้อมใช้งาน', printColorRaw ' สีเหลืองส้ม '}`
  - alias `สีเหลืองส้ม → สีเหลืองส้ม`
  - `printColorFormula สีเหลืองส้ม → PF-02`

  Tests:
  - `trims color name`: `colorName` = `'สีเหลืองส้ม'`, `checkStatus` = `'OK'`
  - `layer kg`: for qty 12, BK kg = `bkKgPerRoll × 12`, PF kg = `0.06 × 1.3 × prodArea × 12`
  - `unknown alias` → `'ไม่พบ ID หรือสี'`
  - `cancelled design` → `'ลายถูกยกเลิก'`
  - `bk override shares must sum to 1`: `[{BK-01, 0.6}, {BK-02, 0.3}]` → status `'สัดส่วนสูตร BK ไม่ครบ 100%'`; with 0.4 → two BK layers, kg in ratio 6:4
  - `unknown formula is a check failure`: `fg.clFormula 'CL-99'` → `'ไม่พบสูตร CL-99'`
  - `explodeRm sums across layers`: CL-01 = RM-C001 100 + RM-C002 35 (Σ135) and CL layer 13.5 kg → RM-C001 10, RM-C002 3.5; a second layer containing RM-C001 adds to it

- [ ] **Step 2:** Run. Expected: FAIL.

- [ ] **Step 3:** Implement.

- [ ] **Step 4:** Run. Expected: PASS.

- [ ] **Step 5: Commit** `feat(bom): WO-line BOM and RM explosion`

---

### Task 5: Import — CSV exports → master data + Thai issues report + seed SQL

**Files:**
- Create: `data/import/*.csv`, `scripts/import/csv.ts`, `build.ts`, `report.ts`, `seedSql.ts`, `run.ts`
- Test: `scripts/import/__tests__/build.test.ts`, `report.test.ts`

**Interfaces:**
- Consumes: `deriveFg` (Task 3) to compute each FG's status for the report.
- Produces:
```ts
export type RawSheets = Record<string, string[][]>          // sheet name -> rows incl. header
export function readCsvDir(dir: string): RawSheets
export interface MasterData { settings: BomSettings; rm: RmRow[]; formulas: Map<string, Formula>; printColors: PrintColorRow[];
  colorAlias: AliasRow[]; sf: Map<string, SfSpec>; fg: FgRow[]; machines: MachineRow[] }   // FgRow = FgSpec + refCustomers etc.
export interface ImportIssue { severity: 'error'|'warn'; sheet: string; key: string; message: string } // message in Thai
export function buildMasterData(raw: RawSheets): { data: MasterData; issues: ImportIssue[] }
export function renderIssuesReport(data: MasterData, issues: ImportIssue[], ctx: BomContext): string   // Thai markdown
export function toSeedSql(data: MasterData): string   // INSERT ... ON CONFLICT DO UPDATE, schema-qualified, in FK order
```

- **Exporting data (done by the executor with the Google Sheets connector, not by app code):**
  - From "BOM ฝ่ายผลิต": `ค่าตั้งต้น`, `RM_Master`, `สูตร_หัว`, `สูตร_รายการ`, `สีพื้นพิมพ์`, `สี_ชื่อเรียก`, `Design_ลิงก์`, `SF_Master`, `FG_Master`, `โครงสร้างข้อมูล`
  - From "BOM และใบสั่งผลิต (WO) เสื่อน้ำมัน" (`1lTzP9qD2420-SOGixEQVRez5PlWxo-9ylxcJNF5yEb4`): `เครื่องจักร`
  - Export each sheet's formatted values to `data/import/<sheet>.csv`
- **Issues the build must detect** (each one a Thai message):
  - duplicate `fg_code` → `error`; the first row is kept
  - duplicate FG spec (same width, thickness, length+uom, emboss F/B, core, backing code) → `warn`; both rows are kept. Example: FG-0143 and FG-0144.
  - FK misses → `error`: `formula_line.rm_code`, `fg.bk_formula_code`/`cl_formula_code`, `backing_sf_code`, `cl_sf_code`, `print_color.formula_code`, `color_alias.color_name`
  - formula `note` contains `ตัวอย่าง` → `warn` "สูตรยังเป็นค่าตัวอย่าง"
  - backing thickness field contains `/`, e.g. `84/84` → `warn` "FG หลายชั้น คำนวณอัตโนมัติไม่ได้"
  - alias `note` starts with `เดา` or `ไม่มีใน 30 สี` → `warn` "ชื่อสีต้องยืนยัน"
  - blank-only rows → skipped silently
- **Report layout:**
  - summary counts per table
  - then a section per issue type
  - then a table of FG `status` counts, from `deriveFg`, so the BOM owner sees how many FGs are not yet `OK`

- [ ] **Step 1:** Export the CSVs (see above) and commit them as-is.

- [ ] **Step 2: Write failing tests** with small inline `RawSheets`:
  - `parses FG row incl. metre width and customer list`: `ref_customers 'A , B'` → `['A','B']`
  - `duplicate spec reported, both kept`: two FG rows with the same spec → 2 FGs + 1 `warn`
  - `duplicate fg_code is error, first kept`
  - `missing rm in formula_line is error`
  - `sample formula warned`
  - `seed SQL orders by FK and escapes quotes`: an FG ref customer `"MR. O'NEIL"` appears as `'MR. O''NEIL'`, and `insert into core.rm_master` precedes `insert into core.formula_line`
  - `report lists FG status counts`: contains `รอกรอกความหนาพื้นพิมพ์/ใส`

- [ ] **Step 3:** Run `npx vitest run scripts/import`. Expected: FAIL.

- [ ] **Step 4:** Implement. `run.ts` runs readCsvDir → build → write `docs/import-report-th.md` and `supabase/seed/master.sql`, and exits with code 1 if any `error`.

- [ ] **Step 5:** Run the tests (PASS), then `npx tsx scripts/import/run.ts`. Errors in the real data are expected. Do NOT "fix" data in code. Commit the report; the user and the BOM owner will act on it.

- [ ] **Step 6:** DB load test in `tests/db/seed.test.ts`, `seed loads into fresh schema`. Apply `master.sql` via asService, then assert:
  - `count(*)` of `core.fg_master` = the number of FG rows in `MasterData`
  - FG-0050 `width_input` = `'72'`

  If run.ts reported errors, seed the error-free subset instead (`toSeedSql` skips rows that have `error` issues). The test asserts on that subset. Expected: PASS.

- [ ] **Step 7: Commit** `feat(import): workbook CSV import, Thai data-issues report, seed SQL`

---

### Task 6: Golden test — engine equals the workbook for every FG

**Files:**
- Create: `src/lib/bom/__fixtures__/fg_expected.json`, `src/lib/bom/__tests__/golden.test.ts`

**Interfaces:**
- Consumes: `buildMasterData` (Task 5), `deriveFg` (Task 3)

- [ ] **Step 1:** From `data/import/FG_Master.csv`, write the computed columns to `fg_expected.json` as `{ fg_code: { AF, AG, AH, AI, AJ, AK, AL } }`, parsing numbers from formatted strings (`%` → fraction). Keep the extraction script in `scripts/import/expected.ts`.

- [ ] **Step 2: Write test** `every FG matches workbook`. For each FG:
  - `bkKgPerRoll`, `pfKgPerRollEst`, `clKgPerRoll`, `compoundKgPerRoll`, `netWeightCalc` within ±0.01 (formatted values are 2-dp)
  - `weightDiffPct` within ±0.001
  - `status` equal

  Collect all mismatches and fail once, listing them.

- [ ] **Step 3:** Run. If something mismatches, fix the engine, not the fixture. The exception is a mismatch caused by a workbook error such as `#REF!` or `#N/A`: list those in `golden.test.ts` as `KNOWN_WORKBOOK_ERRORS` with a one-line reason each, and add them to the import report. Expected: PASS.

- [ ] **Step 4: Commit** `test(bom): golden comparison against workbook for all FG`

---

### Task 7: App shell — Supabase auth login, role-gated FG master view

**Files:**
- Create: `src/lib/supabase/server.ts`, `client.ts`, `src/middleware.ts`, `src/app/layout.tsx`, `app/page.tsx`, `app/login/page.tsx`, `app/master/fg/page.tsx`, `src/lib/bom/loadContext.ts`
- Test: `src/lib/bom/__tests__/loadContext.test.ts`

**Interfaces:**
- Consumes: the `core` tables (Task 2), `deriveFg` (Task 3)
- Produces:
  - `createServerSupabase(): SupabaseClient` (cookie-based, `@supabase/ssr`)
  - `loadBomContext(rows: { settings, formulas, formulaLines, sf }): BomContext` (pure; the page passes it query results)

- [ ] **Step 1: Write failing test** `loadBomContext groups formula lines and reads settings by Thai names`: given `settings` rows `{setting_name:'เผื่อสูญเสียเพิ่มใน BOM', setting_value:'0'}` etc. → `settings.lossPct` = 0, `pfEstFormula` = `'PF-01'`, and `formulas.get('CL-01').lines.length` = 2. Unknown setting names are ignored. Missing required settings throw an `Error` with the Thai name in the message.

- [ ] **Step 2:** Run (FAIL). Implement. Run (PASS).

- [ ] **Step 3:** Build the pages. Copy is Thai.
  - `/login`: email + password via `signInWithPassword`. Show errors in Thai. There is no sign-up link; an admin invites users.
  - `middleware.ts`: redirects unauthenticated users to `/login`.
  - `/`: links by role.
  - `/master/fg`:
    - server component; selects `fg_master`, `formula_header`, `formula_line`, `sf_master` and `settings`, then runs `deriveFg` per row
    - table columns: รหัส FG, สเปค (format exactly `${width_input}x${thickness.toFixed(2)}x${length}${uom} | ${emboss_front}/${emboss_back} | ${core_spec}`), ลูกค้าอ้างอิง, นน.เฉลี่ย, Compound/ม้วน, สถานะ (green when `ok`, amber otherwise)
    - filters: "ทั้งหมด / OK / ยังไม่ OK"; mobile-friendly
    - read-only in this plan

- [ ] **Step 4:** Verify manually against local Supabase or the dev project once Task 8 is done:
  - `npm run build` succeeds
  - with a seeded DB and a `bom_admin` test user, `/master/fg` shows 182 rows and the status counts equal the import report

  Use the `run` skill to launch and screenshot.

- [ ] **Step 5: Commit** `feat(app): login and FG master view with live BOM status`

---

### Task 8: Accounts guide (Thai) and free-tier deployment pipeline

**Files:**
- Create: `docs/setup/01-accounts-th.md`, `.github/workflows/deploy-db.yml`, `open-next.config.ts`, `wrangler.jsonc`
- Modify: `package.json` (scripts `preview`, `deploy` per `@opennextjs/cloudflare` docs)

**Interfaces:**
- Consumes: migrations (Task 2), seed SQL (Task 5), app (Task 7)

- [ ] **Step 1:** Write `01-accounts-th.md`, a click-by-click Thai guide. Every section starts with "ค่าใช้จ่าย: ฟรี". It covers:
  1. Create a GitHub account and a **private** repo `art-erp`. Then tell Claude the repo name so Claude can attach it to the session.
  2. Create a Supabase account and an organisation on the **Free** plan, and a project `art-erp-dev` in **Southeast Asia (Singapore)**. Store the DB password in a password manager. Never paste it in chat.
  3. In GitHub repo → Settings → Secrets → Actions, add `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_REF`. The guide says where each one is found in Supabase.
  4. Create a Cloudflare account (Free) → Workers & Pages → connect the GitHub repo. Set env vars `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  5. In Supabase → Authentication, turn off public sign-ups and invite the first admin user.
  6. Make yourself admin: a SQL snippet to run once in the Supabase SQL editor (`insert into core.profiles ... roles '{admin}'`).
  7. A "where costs could start" box: Supabase Pro, Cloudflare paid, and extra GitHub Actions minutes. Claude will ask before any of these.

- [ ] **Step 2:** `deploy-db.yml`:
  - triggers: manual (`workflow_dispatch`) and push to `main` touching `supabase/migrations/**`
  - steps: `supabase/setup-cli@v1`, `supabase link --project-ref $SUPABASE_PROJECT_REF`, `supabase db push`
  - a separate manual job `seed-master` runs `psql` with `supabase/seed/master.sql`, built in CI from `data/import` via `run.ts`, so the seed is never committed

- [ ] **Step 3:** Configure `@opennextjs/cloudflare` (`open-next.config.ts`, `wrangler.jsonc` with `compatibility_flags: ["nodejs_compat"]`). Verify: `npm run preview` serves `/login` locally.

- [ ] **Step 4:** Hand the guide to the user and wait for them to finish. Then:
  1. Attach the repo with the `add_repo` tool (push access).
  2. Push the code.
  3. The user runs `deploy-db` and then `seed-master` from the Actions tab.
  4. Open the Cloudflare URL, log in as admin, and check that `/master/fg` matches the import report.

- [ ] **Step 5: Commit** `chore(deploy): Thai accounts guide, DB deploy workflow, Cloudflare config`

---

## Done when

- All Vitest suites pass in CI, including the golden test over all 182 FGs and the RLS and audit tests.
- `docs/import-report-th.md` lists every data issue in Thai.
- The dev site on Cloudflare shows the FG master with live BOM status, behind a login.
- No paid plan was activated.
