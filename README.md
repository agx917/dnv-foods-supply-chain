# DNV Inventory Intelligence & Supply Chain Dashboard

A static, client-side dashboard (React + TypeScript + Vite + Tailwind + Recharts) that reads the **DNV Instock Dump** workbook directly in the browser and calculates every KPI, chart and table from it. There is no backend and no hard-coded values.

## Run

```bash
npm install
cp "/path/to/DNV_Instock_Dump.xlsx" public/DNV_Instock_Dump.xlsx   # optional: loads automatically on start
npm run dev          # http://localhost:5173
npm run build        # static site in dist/ (serve with any static host)
npm run validate -- public/DNV_Instock_Dump.xlsx   # reconcile engine totals against raw sheet cells
```

If `public/DNV_Instock_Dump.xlsx` is missing, the app opens an upload screen. Use **Upload workbook** at any time to load a refreshed file in the same format; everything recalculates. Files are parsed locally and never sent anywhere.

> **Workbooks are git-ignored.** This repository is public, so the source workbook (internal business data) is deliberately not committed.

## Structure

```
src/data/        data engine (no UI): parser, metrics, rules, quality checks, export
src/state/       store: dataset, global filters, thresholds, navigation, drill-down stack
src/components/  layout, filter panel, data table, charts, drill-down drawer, KPI card
src/pages/       13 pages (Executive Overview … Data Quality & Source)
scripts/validate.ts  Node check of engine totals vs raw cells
```

## Calculation rules

| Metric | Formula |
|---|---|
| Hub-to-DS ATP gap | `ATP_Current − DS_atp` |
| Combined available inventory | `ATP_Current + DS_atp` (availability measure, not physical stock) |
| Dark Store Share of Combined ATP | `Σ DS_atp ÷ (Σ ATP_Current + Σ DS_atp) × 100` |
| Hub ATP share | `Σ ATP_Current ÷ (Σ ATP_Current + Σ DS_atp) × 100` |
| Weighted store instock % | `Σ Instock_DS_Count ÷ Σ Total_DS_Count × 100` |
| Store OOS % | `Σ OOS_DS_Count ÷ Σ Total_DS_Count × 100` |

* Ratios are computed as ratio of sums at the displayed level. Percentages and DOH values are never summed or averaged. A zero denominator shows **N/A**.
* QOH, ATP_Current, DS_atp and Open_PO are always reported separately.
* `Total_DS_Count` counts SKU-store **observations**. The workbook has no store IDs, so the number of unique stores is not shown.
* Primary key `City + FC_Code + FSN` is validated as unique. Sheet2 is matched on the same key and is **never** added to Sheet1 totals.
* `fallback_atp` equals the fallback FC's own `ATP_Current` row, so it is not summed (summing it would double-count).
* `National_excess`, `Zonal_excess` and `City_excess` repeat per FSN, FSN + Zone and FSN + City. The grain is detected automatically and each value is counted once per group.
* `DRR_7D` is validated as the mean of the last 7 `Sales_` columns. Aggregate demand uses `Sales_` columns directly; DRR and FDRR are never summed.
* DOH uses the workbook bucket fields. The only custom formula is *Observed DS cover* on the Sales page, labelled where it is used.

## Redistribution screening

Rules are checked in order and the first match wins. Every record shows the reason it got its category.

1. **Healthy** — store instock ≥ 80%
2. **Replenishment required** — ATP_Current ≤ 0
3. **Review required** — SH→DS movement already pending
4. Lowest ATP DOH bucket → **Review required** if DS share < 30% (conflicting signals), else **Replenishment required**
5. **Critical** — instock < 40%
6. **High** — DS share < 30%
7. **Medium** — all other records

The thresholds (80 / 40 / 30, plus the P75 demand cutoff) are analyst-defined, can be edited in the app, and are labelled as such. No transfer quantity is prescribed, because the workbook has no store-level stock, store-level demand, or transfer constraints, and its `Total_deficit` definition cannot be inferred.
