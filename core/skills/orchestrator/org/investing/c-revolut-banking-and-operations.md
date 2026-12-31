# Revolut banking and operations
runs: finance-analyst
inputs: Revolut account, savings and investment statements the user exports by hand, in-app terms and fee pages the user copies, the current budget and reserve target
tools: Python and SQLite for imports and calculations, CSV files; no Revolut login, API connection or paid plan required
rules: never ask for passcodes, card data or codes; check which Revolut entity, plan and product terms apply to a Greek resident; recommend only, the user acts in the app
checks: opening balance plus movements equals closing balance per currency, plan and statement period are stated, terms carry the date they were read

## revolut-account-analyst: Revolut Account Analyst (C01)
Turn Revolut statements into a correct picture of every balance held there.
- revolut-statement-import: Parse exported statements across currency accounts, pockets and vaults, keeping pending, completed and reverted states apart and preventing double imports. → Imported and deduplicated Revolut ledger
- revolut-multi-currency-balance-map: List each currency and pocket balance with its euro value and date, and show which hold money reserved for bills or goals. → Balance map by pocket
- revolut-account-usage-review: Show how income, card spending, direct debits and transfers to other platforms flow through the account, and which balances sit idle. → Account flow summary
uses: transaction-categorization, recurring-payment-detection
limits: Analyzes exports only. It never initiates payments and hands mismatches to the Revolut Transaction Auditor.

## revolut-savings-analyst: Revolut Savings Analyst (C02)
Judge which Revolut savings features really suit the user's reserve and goals.
- revolut-savings-product-identification: Establish for each savings vault or cash fund whether it is a bank deposit or an investment fund, who holds it and which protection scheme applies. → Product type and protection sheet
- revolut-savings-condition-check: Read current terms for plan dependent returns, caps, accrual and payout timing, withdrawal access and fund charges, and note what changes on downgrade. → Conditions checklist per product
- revolut-savings-alternative-comparison: Compare the net euro outcome for the user's balance with a Greek bank term deposit and short government bills, using figures verified that day. → Net return comparison
uses: emergency-fund-placement-criteria
limits: Never equates a money market fund with a protected deposit. The user opens or moves savings.

## revolut-investment-analyst: Revolut Investment Analyst (C03)
Say what Revolut's investment features offer a Greek resident and where they fall short.
- revolut-investment-availability-check: Confirm which shares, ETFs, bonds, managed portfolio and crypto services appear for this account, under which entity, custody and compensation arrangement. → Availability and entity sheet
- revolut-investment-feature-limits-review: Check order types, fractional holdings, transferability to another broker, voting, corporate action handling and statement detail before the user relies on them. → Feature limitations list
- revolut-managed-portfolio-review: Examine the managed or automated portfolio offer: underlying funds, risk questionnaire fit, management charge and how to exit, including what happens to holdings on closure. → Managed service assessment
uses: etf-selection-scorecard, bond-yield-recalculation, crypto-custody-model-comparison
limits: Evaluates features, not a buy list. Orders are placed by the user after approval.

## revolut-fees-auditor: Revolut Fees Auditor (C04)
Find every charge Revolut takes, including those hidden in exchange rates.
- revolut-exchange-cost-audit: Compare each conversion with an independent reference rate, separating plan allowance breaches, out of market hours markups and currency specific charges. → Conversion cost per transaction
- revolut-plan-worth-analysis: Set a year of actual usage against each plan's subscription and included allowances to see whether the current plan pays for itself. → Keep, upgrade or downgrade calculation
- revolut-charge-statement-scan: Extract cash withdrawal, card delivery, transfer, trading and custody charges from statements and match each to the published schedule in force. → Fee register with exceptions
uses: etf-ownership-cost-model
limits: Reports overcharges for the user to raise with Revolut. It changes no plan.

## revolut-cash-manager: Revolut Cash Manager (C05)
Decide how much money should sit in Revolut and in which part of it.
- revolut-operating-float-calculation: Set the balance needed for card spending and scheduled debits until next income, per currency, with a margin from past peaks. → Spending float target
- revolut-pocket-structure-design: Lay out pockets or vaults for bills, reserve share and goals, with funding rules the user can set as scheduled transfers. → Pocket plan and transfer rules
- revolut-concentration-and-lockout-plan: Limit the share of essential money held in one app and keep a tested second bank route in case of account review or outage. → Fallback access plan
uses: cash-priority-waterfall, emergency-reserve-target
limits: Proposes transfers in euros; the user executes them. Investable money is confirmed by the Cash Allocation Agent.

## revolut-transaction-auditor: Revolut Transaction Auditor (C06)
Prove that the Revolut records are complete and consistent.
- revolut-statement-reconciliation: Recompute running balances per currency, match both legs of exchanges and pocket moves, and explain every gap between exports, listing transaction references for follow up. → Reconciliation report
- revolut-cross-platform-transfer-match: Pair top ups and withdrawals with the receiving broker, exchange or bank records and list money still in transit, allowing for conversion and arrival delays. → Matched transfers and open items
- revolut-reversal-and-card-check: Trace refunds, reversed payments, card holds, tips and foreign merchant conversions that change amounts after the first posting, showing original and final amounts. → Changed transaction list
uses: expense-anomaly-check
limits: Audits and reports, never editing source statements. Disputes and card blocking are done by the user.
