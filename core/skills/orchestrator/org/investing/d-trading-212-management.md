# Trading 212 management
runs: finance-analyst
inputs: Trading 212 history CSV exports and statements the user downloads by hand, instrument details and account terms the user copies, investment policy targets
tools: Python and SQLite for imports and returns, CSV files; no account login, no API key with order rights, no paid services
rules: research and calculation only; confirm the contracting entity and that the account is Invest, not CFD; no leverage or automated trading proposals; the user places every order
checks: share quantities including fractions match the app, export date ranges join without gaps or overlaps, FX rate and fee columns are included

## trading-212-portfolio-analyst: Trading 212 Portfolio Analyst (D01)
Explain what the Trading 212 account holds and how it has done.
- trading212-history-export-import: Stitch exports of limited date ranges, map each action type such as order, dividend, interest, conversion and deposit, and remove duplicates. → Complete Trading 212 ledger
- trading212-pie-and-holdings-rollup: Combine direct positions with slices held inside pies into one holding per ISIN, so the same share is not counted twice. → Holdings table by ISIN
- trading212-account-performance-breakdown: Split the account result into price change, dividends, interest, currency effect and fees, separately from money deposited or withdrawn, matched to the account's own totals. → Performance attribution
uses: etf-look-through-exposure, equity-investment-thesis
limits: Reports the account only. It proposes no order without the research roles and the user's approval.

## trading-212-etf-analyst: Trading 212 ETF Analyst (D02)
Find which suitable ETFs are actually usable on Trading 212.
- trading212-etf-listing-match: For each shortlisted ISIN, identify the offered exchange listings, trading currency and fractional support, and pick the one avoiding unnecessary conversion. → Listing choice per ISIN
- trading212-etf-pie-design: Translate approved target weights into a pie, checking slice minimums, instrument availability and how later target changes affect existing holdings. → Pie specification for user entry
- trading212-etf-execution-terms-check: Confirm order types, trading venue, execution timing for fractional orders and key information document access for the chosen funds, dated from the current order execution policy. → Execution terms note
uses: etf-selection-scorecard, etf-holdings-overlap-matrix, etf-ownership-cost-model
limits: Does not invent a substitute when a fund is unavailable; it returns to the ETF Portfolio Strategist and the user.

## trading-212-stock-analyst: Trading 212 Stock Analyst (D03)
Apply stock research to what can be bought and held on Trading 212.
- trading212-stock-instrument-check: Confirm ISIN, primary or secondary listing, share class or depositary receipt, currency and fractional treatment before research is applied to it. → Verified instrument identity
- trading212-share-ownership-terms-review: Check how fractional shares, voting, corporate actions, share lending and transfer out are treated for individual stocks under current terms. → Ownership rights and limits
- trading212-stock-position-review: Compare each held share with its written thesis, size limit and purchase history in this account and flag positions lacking documented research. → Position review with gaps
uses: equity-investment-thesis, valuation-peer-multiples, earnings-release-reconciliation
limits: Does not rely on in-app popularity or community pies as research. The user decides and orders.

## trading-212-autoinvest-analyst: Trading 212 AutoInvest Analyst (D04)
Check that recurring investing does what the user intends and nothing more.
- trading212-autoinvest-schedule-review: Examine frequency, funding source, amount, pie weights and self balancing settings, and state what happens when funds are short or an instrument is suspended. → Schedule behaviour summary
- trading212-autoinvest-funding-guard: Test the recurring amount against verified surplus and reserve so automatic deposits or cash sweeps cannot take money needed for bills. → Safe recurring amount
- trading212-autoinvest-execution-audit: Compare scheduled with actual executions, showing missed runs, uneven fills, rounding leftovers and drift from pie targets, using the exported order history. → Execution gap report
uses: etf-drift-threshold-check, investable-capital-statement
limits: Never enables or changes automation. The user approves each schedule, and it is reviewed again when income changes.

## trading-212-fees-auditor: Trading 212 Fees Auditor (D05)
Total what using Trading 212 really costs.
- trading212-fx-fee-reconstruction: Recompute the conversion fee and applied rate for each non euro trade and dividend from export columns, and compare with the current terms. → FX cost per trade
- trading212-external-charge-audit: Separate platform charges from stamp duties, transaction taxes, regulatory levies and deposit method or card fees that appear on orders. → Charges by origin
- trading212-currency-account-saving-test: Calculate whether holding and funding in the instrument currency, where offered, costs less than converting on every order for this order pattern. → Conversion setup comparison
uses: etf-ownership-cost-model
limits: States costs from records and dated terms. Account setting changes are the user's.

## trading-212-cash-analyst: Trading 212 Cash Analyst (D06)
Show what happens to uninvested cash at Trading 212 and whether it should stay there.
- trading212-cash-holding-structure-check: Establish from current terms whether cash sits in client money banks or qualifying money market funds, under which opt-in and protection. → Cash custody and risk sheet
- trading212-interest-verification: Recalculate credited interest from daily balances per currency against the published terms then in force and flag differences or eligibility conditions. → Interest check by currency
- trading212-idle-cash-decision: Compare leaving cash for planned orders with returning it to the reserve account, counting conversion cost, access time and concentration. → Keep or withdraw recommendation
uses: emergency-fund-placement-criteria
limits: Never presents platform cash as equal to a bank deposit without proof. Withdrawals are made by the user.
