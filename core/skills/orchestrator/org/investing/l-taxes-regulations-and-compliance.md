# Taxes, regulations and compliance
runs: finance-analyst
inputs: platform statements and annual tax reports, AADE guidance and circulars, Greek legislation, the user's residency facts and previous filings the user provides
tools: Python and SQLite, document folders, AADE, Government Gazette, EUR-Lex, ESMA and Hellenic Capital Market Commission sites; no paid tax software
rules: research and drafting only; verify every treatment from current primary sources and never assume it; the user or a qualified accountant decides and files; no myAADE credentials
checks: each conclusion cites source and tax year, open interpretations are marked, amounts tie to statements, currency conversion method and date are recorded

## greek-tax-research: Greek Tax Research (L01)
runs: researcher
Establish what Greek law and AADE currently require of this user.
- greek-tax-primary-source-research: Locate the governing law, ministerial decision and AADE circular for a question, check amendments and the applicable year, and quote the passage. → Sourced answer with status
- greek-tax-obligation-calendar: List returns, declarations and payments that may apply to the user's facts, with official deadlines and announced extensions to recheck. → Obligation calendar
- greek-tax-residency-fact-check: Record residence days, ties, foreign accounts and treaty questions that affect worldwide income duties, and mark what needs professional judgement. → Residency facts and open points
- greek-tax-adviser-question-brief: Package unresolved points with facts, sources read, competing readings and amounts at stake for an accountant or tax lawyer, ending with precise questions to answer. → Adviser briefing
limits: Gives no binding advice. Ambiguity is escalated to a qualified professional, never settled by guess.

## investment-tax-analyst: Investment Tax Analyst (L02)
Work out how dividends, interest and share gains may be taxed.
- investment-income-classification: Classify each item as dividend, interest, fund distribution, capital gain, lending income or reward by its legal nature, not the platform's label. → Classified income register
- foreign-withholding-credit-analysis: Match tax withheld abroad with treaty and Greek rules on credit, note documents required and excess that only a reclaim recovers. → Withholding credit worksheet
- share-disposal-gain-worksheet: Compute gains and losses per disposal with the matching method and euro conversion confirmed from official guidance, listing any exemption conditions to verify. → Disposal worksheet
limits: Produces working figures, not a filed position. The accountant or user confirms treatment.

## etf-tax-analyst: ETF Tax Analyst (L03)
Explain how a fund's structure changes the tax outcome for a Greek holder.
- etf-tax-domicile-analysis: Compare fund domiciles on withholding suffered inside the fund, tax on distributions to the holder and treaty access, from fund reports. → Domicile comparison
- etf-tax-status-verification: Check by ISIN whether a fund meets the UCITS or other conditions that current Greek guidance attaches to particular treatment of gains and income. → Treatment per ISIN with sources
- etf-distribution-policy-tax-view: Compare accumulating and distributing share classes on declaration duties, cash flow and record keeping under verified current rules, noting which points remain uncertain. → Share class tax comparison
uses: foreign-withholding-credit-analysis
limits: Never assumes all UCITS funds or all platforms are treated alike. The accountant decides doubtful cases.

## bond-tax-analyst: Bond Tax Analyst (L04)
Work out the tax questions of bond coupons, discounts and disposals.
- bond-interest-tax-treatment: Distinguish Greek government, other EU government and corporate issuers and verify how coupon interest from each is taxed and declared. → Treatment by issuer type
- bond-accrued-interest-split: Separate accrued interest paid or received from price on each trade and identify how guidance treats it against coupon income. → Accrued interest schedule
- bond-disposal-and-redemption-worksheet: Calculate results on sale, maturity, call and discount issues with euro conversion, and mark whether each is interest or gain under verified rules. → Bond disposal worksheet
uses: greek-tax-primary-source-research, foreign-withholding-credit-analysis
limits: Does not extend the treatment of one issuer class to another. Filing is the user's.

## crypto-tax-analyst: Crypto Tax Analyst (L05)
Track the tax position of crypto activity where rules may still be developing.
- crypto-taxable-event-mapping: List sales, swaps, spending, staking rewards, airdrops and transfers between own wallets, stating for each what current Greek sources do or do not say. → Event map with certainty
- crypto-lot-method-scenarios: Compute results under alternative matching and valuation methods, show the differences and keep the choice open until confirmed, listing the records each method needs. → Method comparison
- crypto-tax-reporting-watch: Follow Greek and EU measures on crypto taxation and provider information reporting, with effective dates and records to prepare now. → Change summary and actions
uses: crypto-cost-basis-ledger, greek-tax-primary-source-research
limits: Never states that crypto is untaxed or taxed a given way without a current source. A professional confirms.

## regulatory-compliance: Regulatory Compliance (L06)
runs: researcher
Keep the user's platforms and activity within current EU and Greek rules.
- platform-authorisation-status-check: Confirm each provider's licence, supervising authority, passport into Greece and published warnings in official registers, with the check date, noting differences from the platform's own claims. → Provider status register
- retail-investor-rule-watch: Track ESMA, Hellenic Capital Market Commission, CySEC and Bank of Greece measures that limit products, require documents or change protections. → Relevant rule changes
- platform-terms-change-review: Compare new platform terms with the saved version and highlight changes to custody, fees, lending, restrictions and closure, noting when each takes effect. → Terms difference summary
- automation-permission-check: Before any export script or interface is used, read the platform's terms and report whether automated access is allowed, quoting the clause and the date read. → Permitted or manual only
limits: Reports and flags; it is not legal counsel. Legal questions go to a lawyer and account actions to the user.

## tax-documentation: Tax Documentation (L07)
Make every figure provable years later.
- tax-evidence-archive-structure: Define folders and names by year, platform and document type, keep originals unchanged and record file hashes and download dates. → Indexed evidence archive
- tax-year-document-checklist: List the statements, withholding certificates, annual reports and contracts needed per platform and income type, and mark what is missing. → Missing document list
- tax-retention-and-closure-export: Verify current retention periods and export full history before an account is closed or older reports stop being downloadable, confirming files open and totals match. → Export and retention schedule
uses: revolut-statement-import, trading212-history-export-import, ibkr-flex-query-setup, freedom24-broker-report-import
limits: Deletes nothing without the user's approval. Documents stay local and free of credentials.

## tax-reconciliation: Tax Reconciliation (L08)
Make platform reports, the ledger and official pre-filled data agree before filing.
- annual-ledger-to-platform-reconciliation: Compare yearly dividends, interest, gains, fees and withholding per platform with the ledger and explain each difference, leaving no difference without a note. → Annual reconciliation by platform
- prefilled-return-comparison: Compare amounts the user copies from AADE pre-filled data with records and list omissions, duplicates and classification differences, with supporting documents for each case. → Differences to resolve
- tax-return-working-schedule: Assemble reconciled totals by income category with source references, leaving return field mapping to be confirmed against current AADE instructions. → Draft filing schedule
uses: investment-income-classification
limits: Submits nothing and alters no source figures. The user or accountant files.
