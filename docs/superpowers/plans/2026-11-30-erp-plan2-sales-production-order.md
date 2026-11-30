# ART ERP — Plan 2: Sales Production Order → WO — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sales staff open a production order by picking a customer and a spec. The system picks the FG, sales add patterns and rolls, planning confirms a preliminary due date, and the sales manager approves. Approval issues a `WO-YYMM-NNNN` number, stores a frozen BOM snapshot, locks the order and drops it into the planning inbox.

**Architecture:**
- **New tables:** `sales` schema tables plus `core.customers`, `core.designs` and `core.fg_requests`.
- **Status changes:** go only through `security definer` SQL functions. RLS lets sales edit only their own team's drafts, and nobody edits a non-draft row directly.
- **BOM snapshot:** computed by the Plan 1 TypeScript engine in a server action and passed to `sales.approve_order`. That function assigns the WO number and writes snapshot, status and event in one transaction.

**Tech Stack:** as Plan 1 (Next.js 15 App Router + server actions, Supabase/Postgres RLS, Vitest, local PG16 test harness).

**Spec:** `docs/superpowers/specs/2026-11-30-erp-sales-planning-design.md` §3, §4.1, §4.2, §5. Plan 1 code is the base; read `src/lib/bom/*`, `tests/db/harness.ts` and `supabase/migrations/*` first.

**Deliberately NOT in this plan (scope rulings, tell the user):**
- **Full PI / deposit / container module from v0.1:** only the header fields the paper form FM-SA-04 carries are stored on the order.
- **FM-SA-11 revisions:** they need planning re-approval, so they come in Plan 3. In Plan 2, an order can be cancelled while it is a draft or before approval.
- **Live Design Master sync:** Plan 4. Here designs are imported from `data/import/Design_ลิงก์.csv` with the same import pipeline.

## Global Constraints

- **No paid service without asking first.** Everything runs on the existing free tiers.
- **Secrets never in chat, repo or logs.**
- **Text and dates:** UI text is Thai. Dates are stored as ISO `date`/`timestamptz` and shown as พ.ศ. via `src/lib/thaiDate.ts`.
- **WO number:** `WO-YYMM-NNNN`, where YY is the 2-digit พ.ศ. year (`toThaiYY`), MM is the month and NNNN restarts at 0001 each month. Month and year come from the approval time in **Asia/Bangkok**.
- **1 production order = 1 FG = 1 WO** (user-confirmed).
- **What sales see:** sales roles (`sales_export`, `sales_domestic`, `sales_manager`) never see formulas, compound kg or RM kg (spec §4.1.7). The BOM snapshot is readable only by `planner`, `production`, `bom_admin`, `executive` and `admin`.
- **Before approval** (spec §4.2):
  - the FG BOM status is OK (`deriveFg(...).ok`)
  - there is at least one line and every line's `checkStatus === 'OK'`
  - planning has confirmed a preliminary due date
- **Once approved:** nothing about the order or its lines can be changed by direct UPDATE. Later changes go only through Plan 3 functions.
- **Every table:** has RLS on, an audit trigger (`core.audit_row`), and reads gated by `core.is_active_user()`.
- **Paging:** all list queries go through `fetchAll` (Task 1), so PostgREST's 1000-row cap never truncates silently. There are 3,138 designs.
- **Exact Thai status labels:**

  | status | label |
  |---|---|
  | `draft` | `ร่าง` |
  | `awaiting_due` | `รอวางแผนยืนยันวัน` |
  | `awaiting_approval` | `รออนุมัติ` |
  | `released` | `ส่งวางแผนแล้ว` |
  | `cancelled` | `ยกเลิก` |

## Review Focus

1. **Two managers approving at the same moment, and approval just after midnight Bangkok time on the 1st.**
   - Expected: distinct, consecutive numbers, and the new month restarts at 0001.
   - Test: Task 4 `concurrent approvals get distinct numbers` and `month taken in Asia/Bangkok`.
2. **FG or formula edited after approval.**
   - Expected: the WO's stored BOM does not change.
   - Test: Task 4 `snapshot unchanged after fg edit`.
3. **A salesperson from the other team editing a draft through the API.**
   - Expected: 0 rows changed. They can still read it.
   - Test: Task 4 `other team cannot edit draft`.
4. **Design status not "พร้อมใช้งาน".**
   - Expected:
     - "มีตำหนิ…", "รอซ่อม", "ยังไม่ได้ตรวจสอบ" or an empty status → a warning, but the line may proceed
     - "ยกเลิก" or an unknown ID → blocks the line
   - Test: Task 5 `design warnings do not block`.
5. **The same design entered twice on one order, or rolls of 0, negative or not a whole number.**
   - Expected: a clear Thai error, and the order cannot be submitted.
   - Test: Task 5 `duplicate design blocked`, `rolls must be positive integer`.

---

## File Structure

```
supabase/migrations/
  20261205000001_core_customers_designs.sql   # customers, designs, fg_requests, next_fg_code()
  20261205000002_sales_orders.sql             # sales tables, doc_sequences, events, RLS
  20261205000003_sales_functions.sql          # submit/confirm_due/approve/return/cancel functions
src/lib/supabase/fetchAll.ts                  # paged select helper
src/lib/bom/matchFg.ts                        # spec options + FG auto-select
src/lib/sales/
  types.ts  status.ts  validate.ts  snapshot.ts  loaders.ts  actions.ts
src/app/sales/
  page.tsx                     # list
  new/page.tsx  [id]/page.tsx  # create/edit + detail (status-dependent)
  [id]/print/page.tsx          # FM-SA-04 print view
src/app/planning/inbox/page.tsx      # due-date confirmation + released WOs (minimal)
src/app/master/fg/[code]/page.tsx    # bom_admin edit
src/app/master/fg-requests/page.tsx  # new-FG requests
scripts/import/build.ts, seedSql.ts  # + customers, designs
tests/db/sales.test.ts  tests/db/customers.test.ts
```

---

### Task 1: Customers, designs, FG requests, and paged fetch

**Files:**
- Create: `supabase/migrations/20261205000001_core_customers_designs.sql`, `src/lib/supabase/fetchAll.ts`, `src/lib/supabase/__tests__/fetchAll.test.ts`, `tests/db/customers.test.ts`
- Modify: `scripts/import/build.ts`, `scripts/import/seedSql.ts`, `scripts/import/__tests__/*`, `.gitignore`

**Interfaces:**
- Produces (SQL):
  - `core.customers(customer_id uuid pk default gen_random_uuid(), name text not null unique, team text check (team in ('export','domestic')), active boolean default true, note text)`
    - RLS: active users read.
    - Insert/update: `has_role('sales_export') or has_role('sales_domestic') or has_role('sales_manager')`.
  - `core.designs(design_id text pk, pattern_code text, color_no text, design_status text, print_color_raw text, synced_at timestamptz default now())`
    - RLS: active users read; `bom_admin` writes.
  - `core.fg_requests(request_id uuid pk default gen_random_uuid(), customer_id uuid fk, width_input text, thickness_mm numeric, length numeric, length_uom text check in ('Y','M'), emboss_front text, emboss_back text, core_spec text, note text, status text check in ('open','done','rejected') default 'open', fg_code text fk null, requested_by uuid default auth.uid(), created_at timestamptz default now(), resolved_by uuid, resolved_at timestamptz)`
    - RLS: active users read.
    - Insert: sales roles.
    - Update: `bom_admin`.
  - `core.next_fg_code() returns text`
    - `security definer`; takes `pg_advisory_xact_lock(hashtext('fg_code'))`.
    - Returns `'FG-' || lpad(max+1, 4, '0')` from `fg_master`.
  - Audit triggers on all three tables.
- Produces (TS):
  - `fetchAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, pageSize = 1000): Promise<T[]>`
  - Import adds:
    - `MasterData.customers: { name: string }[]`: the distinct trimmed `refCustomers` across FG, case-insensitively de-duplicated (first spelling wins)
    - `MasterData.designs: DesignRow[]`, from `Design_ลิงก์.csv` (`ID, ลาย, สี, สถานะ, สีพื้นพิมพ์`)

- [ ] **Step 1: Write failing tests.**
  - `fetchAll.test.ts`:
    - `fetchAll pages until a short page`: a fake query returns pages of 1000, 1000 and 3 → 2003 rows, and it was called with ranges (0,999), (1000,1999), (2000,2999)
    - `fetchAll throws Thai error on error`
  - Import tests:
    - `customers de-duplicated case-insensitively` (`'S.K.J.'` and `'s.k.j.'` → 1)
    - `designs imported with status, empty status kept as null`
    - `design header drift is error`
  - `tests/db/customers.test.ts`:
    - `sales can add customer, planner cannot`
    - `next_fg_code returns FG-0183 after seed of FG-0001..FG-0182`
    - `bom_admin resolves fg_request`

- [ ] **Step 2:** Run `npm run test && npm run test:db`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement.**
  - Migration
  - `fetchAll`
  - Import changes: header check for `Design_ลิงก์` `[[0,'ID'],[1,'ลาย'],[2,'สี'],[3,'สถานะ'],[4,'สีพื้นพิมพ์']]`; `#N/A` cells → empty, as today
  - `toSeedSql`: insert-only for `customers` (on conflict (name) do nothing) and `designs`
  - Add `!.env.example`, `supabase/.temp/` and `supabase/.branches/` to `.gitignore`. Untrack the two committed CLI state files with `git rm --cached`. These are deferred minors from Plan 1.

- [ ] **Step 4:** Run all suites, then `npm run import:seed`. Expected: PASS; the seed contains 3,138 designs.

- [ ] **Step 5:** Commit `feat: customers, designs, FG requests and paged fetch`

---

### Task 2: FG matching (customer + spec → FG)

**Files:**
- Create: `src/lib/bom/matchFg.ts`, `src/lib/bom/__tests__/matchFg.test.ts`

**Interfaces:**
- Produces:
```ts
export interface FgCatalogItem { code: string; refCustomers: string[]; widthInput: string; thicknessMm: number; length: number;
  lengthUom: 'Y' | 'M'; embossFront: string | null; embossBack: string | null; coreSpec: string; active: boolean }
export interface SpecCriteria { widthInput?: string; thicknessMm?: number; length?: number; lengthUom?: 'Y' | 'M';
  embossFront?: string; embossBack?: string; coreSpec?: string }
export type SpecField = keyof SpecCriteria;
export function normalizeCustomer(name: string): string               // trim, collapse spaces, upper-case, drop spaces around . and ,
export function specOptions(items: FgCatalogItem[], c: SpecCriteria, field: SpecField, customer?: string):
  { value: string; usedByCustomer: boolean }[]                          // distinct values among active items matching c; customer's first, then sorted
export function matchFg(items: FgCatalogItem[], c: Required<SpecCriteria>, customer?: string):
  { kind: 'one'; code: string } | { kind: 'many'; codes: string[] } | { kind: 'none' }
```
- Comparison rules:
  - `widthInput`, `embossFront`, `embossBack` and `coreSpec` compare trimmed and case-insensitively.
  - `thicknessMm` and `length` compare numerically within 1e-6.
  - Only `active` items count.
  - In `many`, the customer's own FGs (`normalizeCustomer` match against `refCustomers`) are listed first.

- [ ] **Step 1: Write failing tests.**
  - `matches FG-0050 for NANCHEONG 72x0.35x20M CM001/008 73*2.7*4` → `{kind:'one', code:'FG-0050'}`
  - `FG-0143 and FG-0144 give many` (identical specs)
  - `unknown spec gives none`
  - `inactive FG ignored`
  - `specOptions thickness for width 72 lists customer's values first`
  - `normalizeCustomer('Mr. Milly , AHMED') === 'MR.MILLY,AHMED'`

  Fixtures are inline items copied from FG_Master rows FG-0050, FG-0051, FG-0143 and FG-0144.

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(bom): FG auto-selection from customer and spec`

---

### Task 3: Sales schema, team RLS, document numbers

**Files:**
- Create: `supabase/migrations/20261205000002_sales_orders.sql`
- Test: `tests/db/sales.test.ts` (RLS part)

**Interfaces:**
- Produces (SQL):
  - Type `sales.order_status` enum: `'draft','awaiting_due','awaiting_approval','released','cancelled'`
  - `sales.production_orders`:
    - Identity and team: `order_id uuid pk default gen_random_uuid()`, `team text not null check (team in ('export','domestic'))`
    - Customer and FG: `customer_id uuid not null fk core.customers`, `fg_code text not null fk core.fg_master`
    - Header fields from the paper form:
      - `pi_no text`, `mpi_ref text`
      - `container_no int`, `container_total int`
      - `order_date date not null default (now() at time zone 'Asia/Bangkok')::date`, `requested_due_date date`
      - `shipping_mark text`, `notes text`
    - Status: `status sales.order_status not null default 'draft'`
    - Due date and approval: `prelim_due_date date`, `prelim_due_by uuid`, `wo_no text unique`, `approved_by uuid`, `approved_at timestamptz`
    - Return and cancel: `returned_reason text`, `cancelled_reason text`
    - Tracking: `created_by uuid not null default auth.uid()`, `created_at timestamptz default now()`, `updated_at timestamptz default now()`
  - `sales.production_order_lines`:
    - `order_id uuid fk on delete cascade`, `line_no int`, primary key `(order_id, line_no)`
    - `customer_code text`, `design_id text not null fk core.designs`
    - `rolls_ordered int not null check (rolls_ordered > 0)`, `rolls_produced int not null default 0`
    - `unique(order_id, design_id)`
  - `sales.wo_bom_snapshots(order_id uuid pk fk, wo_no text not null, snapshot jsonb not null, created_by uuid, created_at timestamptz default now())`
  - `core.doc_sequences(seq_key text pk, last_no int not null)`
  - `core.events(event_id bigserial pk, event_type text not null, payload jsonb not null, created_at timestamptz default now(), consumed_at timestamptz)`
  - `core.my_sales_team() returns text`, `security definer`:
    - `'export'` if the caller has `sales_export`
    - `'domestic'` if the caller has `sales_domestic`
    - otherwise null
- RLS:
  - **Orders and lines — read:**
    - sales roles read all
    - `planner`, `production`, `executive` and `admin` read where `status <> 'draft'`
  - **Orders — insert:** sales roles, with `team = core.my_sales_team()` and `status = 'draft'`.
  - **Orders — update/delete:** only when `status = 'draft' and team = core.my_sales_team()`. Same rule in `with check`.
  - **Lines — insert/update/delete:** only when the parent order meets that same condition (checked via `exists`).
  - **Snapshots:** select for `planner`, `production`, `bom_admin`, `executive` and `admin`. No direct writes.
  - **`doc_sequences` and `events`:** no direct access, except select on `events` for `planner` and `admin`.
  - Audit triggers on orders and lines.

- [ ] **Step 1: Write failing tests** in `tests/db/sales.test.ts` with users `exp` (`sales_export`), `dom` (`sales_domestic`), `mgr` (`sales_manager`) and `plan` (`planner`):
  - `export sales creates draft for own team only`: an insert with `team='domestic'` is rejected
  - `other team cannot edit draft`: `dom` updates `exp`'s draft → `rowCount` 0, and can still select it
  - `planner cannot see drafts`
  - `sales cannot read wo_bom_snapshots`
  - `duplicate design on one order rejected` (unique violation)
  - `rolls must be positive` (check violation for 0)

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): sales production orders with team RLS`

---

### Task 4: Status functions and WO numbering

**Files:**
- Create: `supabase/migrations/20261205000003_sales_functions.sql`
- Test: `tests/db/sales.test.ts` (functions part)

**Interfaces:**
- Produces. All functions are `security definer set search_path = ''`, executable by `authenticated`, check roles inside, and raise Thai `exception` messages:
  - `sales.submit_order(p_order uuid) returns void`
    - caller's team owns the draft
    - at least one line
    - sets `awaiting_due` and clears `returned_reason`
  - `sales.confirm_due(p_order uuid, p_due date) returns void`
    - `has_role('planner')`; status `awaiting_due`; `p_due >= current_date`
    - sets `prelim_due_date`, `prelim_due_by` and status `awaiting_approval`
  - `sales.return_to_draft(p_order uuid, p_reason text) returns void`
    - planner (from `awaiting_due`) or manager (from `awaiting_approval`)
    - reason required
    - sets `draft` and `returned_reason`
  - `sales.cancel_order(p_order uuid, p_reason text) returns void`
    - owner team in `draft`/`awaiting_due`, or manager in any pre-release status
    - sets `cancelled`
  - `core.next_doc_no(p_prefix text, p_at timestamptz) returns text`
    - Bangkok local time: `yymm = lpad(((extract(year from l)::int + 543) % 100)::text,2,'0') || to_char(l,'MM')`
    - Key `p_prefix || '-' || yymm`
    - `insert … on conflict do update set last_no = last_no + 1 returning last_no` (row lock, so concurrency-safe)
    - Returns `p_prefix || '-' || yymm || '-' || lpad(n,4,'0')`
  - `sales.approve_order(p_order uuid, p_snapshot jsonb) returns text`
    - `has_role('sales_manager')`; status `awaiting_approval`; `prelim_due_date` not null
    - `jsonb_array_length(p_snapshot->'lines') = count of order lines`
    - `p_snapshot->>'fgCode' = fg_code`
    - Then:
      1. `wo_no := core.next_doc_no('WO', now())`
      2. insert the snapshot
      3. set `released`, `approved_by`, `approved_at`
      4. insert event `production_order.released` with payload `{order_id, wo_no, fg_code}`
      5. return `wo_no`

- [ ] **Step 1: Write failing tests:**
  - `happy path draft → released`: submit → confirm_due → approve returns a value matching `^WO-\d{4}-0001$` and the order is `released` with `approved_by` = mgr (approval time is real `now()`; exact month is covered by the next tests)
  - `month taken in Asia/Bangkok`: `next_doc_no('WO','2026-11-30T17:30:00Z')` = `'WO-6912-0001'`, and the next call for `'2026-11-30T16:59:00Z'` = `'WO-6911-0001'`
  - `numbers continue within month`: second call → `-0002`
  - `concurrent approvals get distinct numbers`: 5 parallel `next_doc_no` calls from separate pool clients → 5 distinct values, max suffix `0005`
  - `cannot approve without due date / wrong role / mismatched line count` → Thai exception text contains `ไม่สามารถอนุมัติ`
  - `released order cannot be updated by anyone directly`: even mgr update → `rowCount` 0
  - `snapshot unchanged after fg edit`: approve, then a bom_admin updates `fg_master.weight_std` → the snapshot jsonb is byte-equal to before
  - `release emits one event`
  - `return_to_draft requires reason`

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Write the migration.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): order status functions and WO numbering`

---

### Task 5: Order validation and BOM snapshot builder (pure TS)

**Files:**
- Create: `src/lib/sales/types.ts`, `status.ts`, `validate.ts`, `snapshot.ts`, `__tests__/validate.test.ts`, `__tests__/snapshot.test.ts`

**Interfaces:**
- Consumes: `deriveFg`, `computeWoLineBom`, `explodeRm`, `BomContext`, `ColorContext` (Plan 1)
- Produces:
```ts
export type OrderStatus = 'draft' | 'awaiting_due' | 'awaiting_approval' | 'released' | 'cancelled';
export const STATUS_LABEL: Record<OrderStatus, string>;   // exact Thai labels from Global Constraints
export interface OrderLineInput { lineNo: number; customerCode: string; designId: string; rollsOrdered: number }
export interface LineCheck { lineNo: number; errors: string[]; warnings: string[] }
export interface OrderCheck { ok: boolean; orderErrors: string[]; lines: LineCheck[]; totalRolls: number }
export function validateOrder(fg: FgSpec, lines: OrderLineInput[], ctx: BomContext & ColorContext): OrderCheck
export interface WoSnapshot { version: 1; fgCode: string; fgStatus: string; settings: BomSettings;
  lines: { lineNo: number; designId: string; customerCode: string; rollsOrdered: number; bom: WoLineBom }[];
  layerTotals: LayerKg[]; rmTotals: { rmCode: string; kg: number }[]; coreQty: number }
export function buildSnapshot(fg: FgSpec, lines: OrderLineInput[], ctx: BomContext & ColorContext): WoSnapshot  // throws if !validateOrder(...).ok
```
- Rules for `validateOrder`. Messages are exact.
  - **Order errors:**
    - FG not ok → `FG ยังคำนวณ BOM ไม่ได้: <fg status>`
    - No lines → `ต้องมีอย่างน้อย 1 ลาย`
  - **Line errors:**
    - `rollsOrdered` not a positive integer → `จำนวนม้วนต้องเป็นจำนวนเต็มมากกว่า 0`
    - Duplicate `designId` (trimmed, case-insensitive) → `ลายซ้ำกับรายการที่ <n>` on the later line
    - `computeWoLineBom(...).checkStatus !== 'OK'` → that status text
  - **Line warnings** (not blocking): design status not in `['พร้อมใช้งาน']` and not `'ยกเลิก'` → `สถานะลาย: <status or 'ไม่ระบุ'>`
  - `totalRolls` = sum of valid `rollsOrdered`
- `buildSnapshot`:
  - `layerTotals` = layers summed by `(layer, formulaCode)` across lines
  - `rmTotals` = `explodeRm(all line layers)`
  - `coreQty` = total rolls

- [ ] **Step 1: Write failing tests:**
  - `duplicate design blocked`
  - `rolls must be positive integer` (0, −1 and 2.5 each give the message)
  - `design warnings do not block`: status `'มีตำหนิ รอส่งซ่อม'` → `ok` true with a warning; `''` → the warning `สถานะลาย: ไม่ระบุ`
  - `cancelled design blocks` → `'ลายถูกยกเลิก'`
  - `FG not ok blocks whole order`
  - `snapshot totals equal sum of lines`: 2 lines → `layerTotals` BK equals the sum of the line BK; `rmTotals` equals `explodeRm` of the concatenated layers; `coreQty` = 220
  - `buildSnapshot throws on invalid order`

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(sales): order validation and frozen BOM snapshot`

---

### Task 6: Sales UI — list, create/edit, submit, cancel

**Files:**
- Create: `src/lib/sales/loaders.ts`, `src/lib/sales/actions.ts`, `src/app/sales/page.tsx`, `src/app/sales/new/page.tsx`, `src/app/sales/[id]/page.tsx`, `src/app/sales/OrderForm.tsx` (client), `src/lib/sales/__tests__/actions.test.ts`
- Modify: `src/app/page.tsx` (role-based links)

**Interfaces:**
- Consumes: Tasks 1–5
- Produces (server actions in `actions.ts`, each returning `{ ok: true, id?: string } | { ok: false, error: string }` with a Thai `error`):
  - `saveDraft(input: { orderId?: string; customerId: string; fgCode: string; header: OrderHeader; lines: OrderLineInput[] })`
    - replaces all lines of a draft in one RPC-free sequence: delete lines, then insert
    - RLS guarantees ownership
  - `submitOrder(orderId: string)`
    - re-runs `validateOrder` server-side
    - refuses with the first error, otherwise calls `sales.submit_order`
  - `cancelOrder(orderId: string, reason: string)`
  - `addCustomer(name: string)`
  - `requestNewFg(spec: SpecCriteria & { customerId: string; note?: string })`
- Helpers:
  - `loadBomAndColorContext(db): Promise<BomContext & ColorContext>` in `loaders.ts`, using `fetchAll` for designs
  - `toRpcError(e): string` maps Postgres exception messages to the Thai text that follows `ERROR:`
- UI behaviour:
  - **List `/sales`:**
    - status chips with counts
    - team filter: own team by default, "ทั้งหมด" option
    - columns: WO/เลขที่, ลูกค้า, PI, FG spec text, total rolls, นัดส่ง, status label
  - **Form, top to bottom:**
    1. Customer combobox with search, plus "+ เพิ่มลูกค้า"
    2. Spec selectors cascading through `specOptions`, in the order: หน้ากว้าง → หนา → ยาว+หน่วย → EMBOSS หน้า/หลัง → แกน
    3. Result box:
       - `one` → FG code, spec text and weight min/std/max; FG status shown if not ok
       - `many` → radio list
       - `none` → button "ขอเปิด FG ใหม่"
    4. Lines table: ลำดับ, รหัสลูกค้า, ลาย (searchable from designs), สั่งผลิต (ม้วน), status/warnings per line; add/remove row; รวม
    5. Header fields
    6. Buttons: "บันทึกร่าง", "ส่งให้วางแผนยืนยันวัน" (disabled with reason list while `!ok`), "ยกเลิกใบสั่ง"
  - **Detail page:**
    - read-only when not draft
    - shows `returned_reason` in an amber box when present
    - sales roles see no kg anywhere

- [ ] **Step 1: Write failing tests** in `actions.test.ts`, testing the pure parts:
  - `toRpcError extracts Thai message from pg error`
  - `submit refuses when validation fails without calling rpc`: inject a fake rpc and assert it was not called
- [ ] **Step 2:** Run (FAIL). Implement. Run (PASS).
- [ ] **Step 3: Manual check on local Supabase** (`npx supabase@2 start …` as in Plan 1, seed, users `exp`/`mgr`/`plan`):
  - create an order for NANCHEONG 72×0.35×20M → FG-0050 auto-selected
  - FG-0050 is not OK in real data, so the submit button is disabled and shows `FG ยังคำนวณ BOM ไม่ได้: รอกรอกความหนาพื้นพิมพ์/ใส`
  - then as bom_admin set FG-0050 `pf_thickness_mm=0.06` via SQL → submit enabled
  - add a duplicate design → error shown
  - Screenshots to `docs/screenshots/sales-*.png`
- [ ] **Step 4:** Commit `feat(sales): production order list, form, submit and cancel`

---

### Task 7: Planning due-date confirmation, manager approval, print view

**Files:**
- Create: `src/app/planning/inbox/page.tsx`, `src/app/sales/[id]/approve` (section inside the detail page), `src/app/sales/[id]/print/page.tsx`
- Modify: `src/lib/sales/actions.ts`

**Interfaces:**
- Produces:
  - `confirmDue(orderId: string, dueIso: string)`
  - `returnToDraft(orderId: string, reason: string)`
  - `approveOrder(orderId: string): Promise<{ ok: true; woNo: string } | { ok: false; error: string }>`
    - server-side: load the order, lines and context → `validateOrder` → `buildSnapshot` → rpc `sales.approve_order(order, snapshot)`
- UI behaviour:
  - **Planning inbox `/planning/inbox`, two lists:**
    - **รอยืนยันวันนัด** (`awaiting_due`), with a date picker, "ยืนยันวัน" and "ส่งกลับ" + reason
    - **ใบสั่งผลิตที่ส่งมาแล้ว** (`released`): WO no, FG, total rolls, due date, and a link to the WO BOM view (layer totals + RM totals from the snapshot, read-only)
  - **Manager on the detail page** when `awaiting_approval`:
    - checklist (FG OK ✓, lines OK ✓, วันนัดเบื้องต้น ✓)
    - "อนุมัติและออกเลข WO", "ส่งกลับแก้ไข" + reason
    - after approval, show `WO-…` prominently
  - **Print `/sales/[id]/print`:**
    - A4 layout mirroring FM-SA-04: header (WO no, PI/MPI, customer, dates, container x/y, spec text with emboss and core, shipping mark, notes)
    - two-column pattern table (ที่, รหัสลูกค้า, Pic Name, สั่งผลิต, ผลิตได้), รวม
    - signature lines show approver name and time instead of blank lines
    - print CSS `@page { size: A4 }`

- [ ] **Step 1: Write failing test** `approveOrder builds snapshot then calls rpc with it`: fake db/rpc capture; assert `p_snapshot.lines.length === lines` and `fgCode` matches.
- [ ] **Step 2:** Run (FAIL). Implement. Run (PASS).
- [ ] **Step 3: Manual check on local Supabase:**
  - as `plan` confirm the due date
  - as `mgr` approve → WO-69MM-0001 shown
  - as `plan` the inbox lists the WO and its BOM view shows RM totals
  - as `exp`:
    - cannot see kg
    - cannot edit
    - print page matches the FM-SA-04 layout
  - Screenshots
- [ ] **Step 4:** Commit `feat: planning due-date confirmation, manager approval, WO print`

---

### Task 8: FG maintenance for bom_admin and new-FG requests

**Files:**
- Create: `src/app/master/fg/[code]/page.tsx`, `src/app/master/fg-requests/page.tsx`, `src/lib/bom/actions.ts`, `src/lib/bom/__tests__/fgForm.test.ts`
- Modify: `src/app/master/fg/page.tsx` (row links; "แก้ไข" visible to bom_admin)

**Interfaces:**
- Produces:
  - `parseFgForm(form: Record<string, string>): { ok: true; patch: Partial<FgDbRow> } | { ok: false; errors: Record<string, string> }`
    - numbers > 0
    - thickness fields ≤ 5
    - `length_uom` is Y or M
    - FK codes must exist; checked in the action
  - `updateFg(code: string, form: Record<string,string>)`
  - `createFgFromRequest(requestId: string, form: Record<string,string>)`: uses `core.next_fg_code()`, inserts the FG, marks the request `done` with `fg_code`
  - `rejectFgRequest(requestId: string, reason: string)`
- UI:
  - **Edit page:**
    - live BOM status preview (`deriveFg` on the unsaved values) so the bom_admin sees "OK" before saving
    - editable: weights, backing fields, `pf_thickness_mm`, `cl_thickness_mm`, formula codes, `backing_sf_code`, `cl_sf_code` (selects), `ref_customers`, `active`
  - **Requests page:** open requests with the requested spec and customer; "สร้าง FG" prefills the edit form

- [ ] **Step 1: Write failing tests:**
  - `parseFgForm rejects negative thickness with Thai message`
  - `parseFgForm accepts blank optional fields as null`
  - `parseFgForm keeps width like 1.5M as text`
- [ ] **Step 2:** Run (FAIL). Implement. Run (PASS).
- [ ] **Step 3: Manual check:** as bom_admin set FG-0050 pf 0.06 / cl SC code → the list shows OK; sales can now submit FG-0050 orders.
- [ ] **Step 4:** Commit `feat(master): FG maintenance and new-FG requests`

---

### Task 9: Ship to dev

- [ ] **Step 1:** `npm run lint && npx tsc --noEmit && npm run test && npm run test:db` all pass. `npm run import:seed` succeeds.
- [ ] **Step 2:** Push the branch, then fast-forward main **after asking the user**. Pushing migrations to main triggers "Deploy database" automatically. Then run it once with seed=true to load customers and designs; the seed is insert-only and safe.
- [ ] **Step 3:** Ask the user to:
  - create test users for one export salesperson, the sales manager and a planner (Supabase → Users), and set their roles with the SQL from the guide
  - walk one real order end-to-end on the dev site
- [ ] **Step 4:** Update `docs/setup/01-accounts-th.md` with the role-assignment SQL for multiple roles (`'{sales_export}'`, `'{sales_manager}'`, `'{planner}'`).

## Done when

- A salesperson creates an order for a real customer and spec, and the FG is auto-selected.
- Planning confirms the due date, and the manager approves to get `WO-69MM-NNNN`.
- The planning inbox shows the WO with its frozen BOM.
- Sales never see kg.
- All suites pass in CI, and the dev site works end-to-end.
- No paid plan was activated.
