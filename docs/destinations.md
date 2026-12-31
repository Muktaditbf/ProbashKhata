# Destination data for Bangladeshi workers

The 2026-12-31 edition contains 23 destination profiles, 424 observations and 16 source entries. The date records the review, not a common observation date. The [source file](../backend/destinations.json) contains a URL and table or article reference for each source. GET /api/destinations returns the active edition. The user interface reads the same catalogue without sending offer text to any other site.

## Coverage and decisions

| Series | Rows | Period and unit | How to read it |
| --- | ---: | --- | --- |
| placements | 330 | 2000–2025 and 2026-H1, persons | People going abroad for employment. January–June 2026 is a partial period. Coverage varies by country. |
| remittances | 70 | FY 2021–22 through FY 2025–26, million USD | Country totals received in Bangladesh. Fiscal years and calendar years must remain separate. |
| cost, monthlyEarnings, costRatio | 15 | BBS 2020 survey, BDT, BDT/month, months | Historical recruitment cost, mean monthly earnings and SDG 10.7.1 ratio. Actual savings and payback depend on expenses. The UAE has no separate survey row. |
| basic, housing, food, hourly, daily4/5/6, ntsFixed | 9 | Dated local pay benchmarks | The snapshot date records review. Check legal scope, effective dates and subsequent changes before applying a rule. |

- BMET figures in Bangladesh Bank Annex 1 supply placements for 2000–2022 and January–June 2026. BBS §7.2 supplies 2023–2025. For 2025, [Bangladesh Bank Annex 1](https://www.bb.org.bd/pub/quaterly/remittance_earnings/remittance%20april-june%20fy26_final.pdf#page=12) reports 1,116,376 and [BBS §7.2](https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-bbs/2026/5/7ae37666-1a95-4407-aaeb-abbf742236d1.pdf#page=43) reports 1,132,519. The two published totals differ by 16,143. Two text extractions of the Bangladesh Bank Kuwait cell gave different values. The extraction showing 40,795 reconciles with its printed total. The earlier claim of an arithmetic error in the publication is withdrawn. The app uses the BBS series consistently across the three overlapping years. It covers more named destinations. The cause of the difference between the publications remains unresolved. Dashes remain absent, including Bahrain in 2024. Explicit zeros remain zero. Totals, percentages and Others are excluded.
- Remittances come from Bangladesh Bank Annex 2. The five latest full fiscal years are included. The earlier 2020–21 Gulf subtotal differs from its components by USD 3.67 million. Never divide remittances by new placements to estimate an individual salary.
- Qatar basic pay and the two conditional allowances are separate. Compare housing or food only if the benefit is missing. Malaysia daily rates depend on days per week. The Singapore amount applies to the NTS Occupation List route and fixed monthly pay. General Work Permits, Saudi Arabia and the UAE have no blanket benchmark in this dataset.
- The guide uses name and city aliases, so a mention can be incidental. Review the original offer. Multiple recognized destinations disable matching. Local pay recognition covers a single labelled amount with explicit currency and a named destination. Use the budget in USD, SAR, QAR, MYR, SGD or AED. Confirm the rate and monthly income yourself. The ±5% examples change only BDT per unit of pay and assume continuing income, fixed BDT expenses and any entered loan charges. No probability or predictive accuracy has been measured.

## Verification on 2026-12-31

All 424 numeric observations in the exported SQLite database and the migrated application test database matched the selected sources by destination, measure, period and value. The wage checks used the Qatar Government Communications Office summary, the Sarawak labour department FAQ and Singapore MOM’s NTS Occupation List. SQLite integrity and foreign key checks passed. The five priority countries account for 181 observations. This comparison checks transcription. It does not establish that every source is complete or that a forecast will be accurate.

## Updating and auditing

The SQLite startup migration and PostgreSQL owner job install three new tables in one transaction. Each source and profile is keyed by edition. Each observation is keyed by edition, country, metric and period. Existing rows are compared to the full reviewed edition, including units and provenance. A conflicting or incomplete nonempty table aborts the transaction. Keep previous editions. A correction requires a new reviewed edition date. No case, account, agency or permission row is used as a destination data source. The runtime PostgreSQL role receives SELECT only for these tables.

Before a new edition, compare every changed figure with the cited table, reconcile totals, review omissions and recheck labour rules in both languages. Update expected counts, date ranges and reconciliation tests. Run the migration twice on a disposable database and confirm that the API matches the reviewed file. The public export must contain only destination tables.

```sql
SELECT o.country, o.metric, o.period, o.value, o.unit, s.title, s.url
FROM destination_observations AS o
JOIN destination_sources AS s USING (edition, source_id)
WHERE o.edition = '2026-12-31' AND o.country IN ('SA', 'QA', 'MY', 'SG', 'AE')
ORDER BY o.country, o.metric, o.period;
```
