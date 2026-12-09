# Stock data in BOM codes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the 4 old stock Excel ledgers into Art-stock-shaped item lists, opening balances and an old→new code map, all in BOM codes.

**Architecture:** `extract.py` reduces each ledger to `code,name,balance,last_move` CSV. A pure TS matcher (`match.ts`) maps each old row to a BOM code using the BOM spec/colour/design tables exported to CSV. `run.ts` writes the output CSVs + a totals report; the CSVs are then loaded into a new Google Sheet.

**Tech Stack:** Python 3 + openpyxl (extract only), TypeScript + Vitest (matcher), existing `scripts/import/csv.ts` reader.

**Spec:** `docs/superpowers/specs/2026-12-09-stock-codes-design.md`

## Global Constraints
- New codes: backing `SB-nnn`, clear overlay `SC-nnn`, colour base `SP-nnn/Cnn`, printed `SP-nnn/<design id with ->` (e.g. `SP-019/A020-5`)
- Item columns exactly: `code,category,name,width,thickness,unit,active,note`; unit `หลา`; note `รหัสเดิม: <old>`
- Opening-balance columns exactly Art stock Transactions: `id,date,code,type,qty,note,user,createdAt,reason,docNo`; type `ยกมา`; docNo `ยกมา-<YYYY-MM-DD>`
- Map statuses: `ตรง`, `เสนอใหม่`, `ต้องตรวจ`
- Never guess: >1 candidate ⇒ `ต้องตรวจ`; 0 candidates ⇒ `เสนอใหม่` with next free number (`SB-102…`, `C31…`)
- Per-category total yards before = after (report fails loudly otherwise)
- Inactive = balance 0 and last movement older than 90 days before the cut-over date

## Review Focus
- Stock thickness written 3 vs 4 digits (`050` = 0.50 mm backing, `0008` = 0.008 mm clear) → parse from the NAME `(WW''xT.TTmm.)`, not the code
- Design written `A020/5` in stock vs `A020-5` in Design Master; trailing letters (`A020/5A`) are different designs
- Colour names spelled differently (`ครีมแก่ NO.3` vs `สีครีมแก่ N0.3`, O vs 0) → normalise before matching
- Duplicate BOM specs with same width+thickness (SC-007/SC-019, SC-010/SC-011) → `ต้องตรวจ`
- Several old codes collapsing to one new code → balances summed, one item row

---

### Task 1: Inputs on disk

**Files:** Create `data/stock/bom/sf_specs.csv` (สเปคชั้น_SF A:I), `data/stock/bom/colors.csv` (สีพื้นพิมพ์ A:C), `data/stock/source/{backing,pfcolor,printed,clear}.xlsx`, `scripts/stock/extract.py`, outputs `data/stock/source/*.csv`.

- [ ] Export the two BOM tables via the Sheets connector to CSV; copy the 4 downloaded xlsx.
- [ ] `extract.py <xlsx> <csv>`: row 1 = dates (every 3rd col), row 2 = เข้า/ออก/คงเหลือ; output `old_code,name,balance,last_move` where balance = last non-empty คงเหลือ cell (blank ⇒ 0) and last_move = latest date with a non-empty เข้า or ออก; also print the ledger's last date.
- [ ] Run on all 4; check row counts 91 / 166 / 1620 / 23. Commit.

### Task 2: Matcher (TDD)

**Files:** Create `scripts/stock/match.ts`, test `scripts/stock/__tests__/match.test.ts`.

**Interfaces:** Produces
`type Cat = 'backing'|'pfcolor'|'printed'|'clear'`;
`parseOld(cat: Cat, oldCode: string, name: string): { width: number; thickness: number; emboss?: string; backPrint?: string; colorName?: string; design?: string } | null`;
`matchRow(cat, parsed, ref: Ref): { code: string | null; status: 'ตรง'|'เสนอใหม่'|'ต้องตรวจ'; reason: string; candidates: string[] }`;
`Ref = { specs: Spec[]; colors: {code,name}[]; designs: Set<string> }`.

- [ ] Tests (values from real rows):
  - backing `PC0858022LAP` / `008(58''x0.22mm.) สีเทา พิมพ์หลัง ART PREMIUM` → `SB-003`, ตรง
  - backing `PC0858022L…` plain 58×0.22 no back print → `SB-001`
  - clear `PT760008TC` / `TR (76''x0.008mm.) ใสทับหน้าเสื่อ สีใส` → `SC-018`
  - clear 76×0.014 → ต้องตรวจ, candidates `['SC-007','SC-019']`
  - pfcolor `PC770040C3M` / `(77''x0.040mm.) ครีมแก่ NO.3 พื้นพิมพ์เสื่อ` → `SP-019/C03`
  - printed `PM770040A020/5` / `หน้า A020/5 (77''x0.040mm.)` → `SP-019/A020-5`; `A020/5A` → `SP-019/A020-5A`
  - printed design not in Design Master → ต้องตรวจ with reason `ไม่พบลายใน Design Master`
  - pfcolor with no SP for width/thickness → เสนอใหม่, reason names the missing spec
- [ ] Implement; colour match = normalised name equality (strip `สี`, spaces, `.`, map `N0`→`NO`, upper-case). Commit.

### Task 3: Run, totals, outputs

**Files:** Create `scripts/stock/run.ts` (npm script `stock:build`), outputs under `data/stock/out/`: `items_<cat>.csv`, `opening.csv`, `code_map.csv`, `report.txt`; test `scripts/stock/__tests__/run.test.ts` for `assignProposals` and `buildOutputs`.

**Interfaces:** Consumes Task 2. Produces
`assignProposals(rows, ref): rows` (gives `เสนอใหม่` rows next free numbers, one per distinct new spec/colour);
`buildOutputs(rows, cutover: string): { items: Record<Cat, Item[]>; opening: Txn[]; map: MapRow[]; totals: Record<Cat, {before: number; after: number}> }`.

- [ ] Tests: two old codes → same new code ⇒ one item, summed qty; `ต้องตรวจ` rows excluded from items/opening but kept in map; totals before = after + ต้องตรวจ qty; inactive rule (0 balance, last move 2026-08-01, cutover 2026-12-09 ⇒ active FALSE).
- [ ] Run with cutover = ledger last date; read report. Commit outputs + code.

### Task 4: Google Sheet

- [ ] Create a Google Sheet "Art stock — ข้อมูลตั้งต้น (รหัสตาม BOM)" via the Drive connector; tabs พื้นหลังเสื่อ, พื้นพิมพ์สี, พื้นพิมพ์ลาย, ใสทับหน้า, ยอดยกมา, แปลงรหัส, สรุป; write CSVs with the Sheets connector.
- [ ] Report link + numbers to the user.
