# Portfolio analytics and reporting
runs: finance-analyst
inputs: reconciled ledgers from all platforms and wallets, price and exchange rate history, debts and other assets the user declares, targets and policy
tools: Python and SQLite for calculations, CSV files and free spreadsheets or local HTML for reports; no paid analytics services
rules: report only reconciled or clearly labelled data; one fixed definition per metric; no trades or transfers; reports stay local because they hold private data
checks: report date, base currency and exchange rates are stated, totals equal their parts, restatements are noted, estimates and stale prices are marked

## net-worth-analyst: Net Worth Analyst (M01)
State what the user owns minus what the user owes, consistently over time.
- net-worth-statement: Value cash, investments, crypto, other declared assets and debts at one date with a stated valuation rule for each class. → Dated net worth statement
- net-worth-change-bridge: Split the period change into savings, market movement, currency, debt repayment and revaluations of property or other estimates, so the parts add to the total. → Change bridge in euros
- net-worth-liquid-view: Separate spendable, investable, locked and estimated values so illiquid or uncertain items do not flatter the total, stating the rule that placed each item. → Net worth by accessibility
uses: financial-position-consolidation
limits: Values that cannot be verified are labelled. It recommends no action.

## portfolio-performance-analyst: Portfolio Performance Analyst (M02)
Calculate returns that are correct despite deposits, withdrawals and currencies.
- portfolio-time-weighted-return: Chain subperiod returns around external flows across all platforms, treating internal transfers as neutral, to measure investment decisions, stating where valuations had to be estimated. → Time weighted return series
- portfolio-money-weighted-return: Solve the internal rate of return from dated contributions and ending value to show the user's own experience including timing. → Money weighted return
- portfolio-gain-decomposition: Separate realized and unrealized results, income, fees, taxes withheld and currency effect per asset and platform, checked against the change in total value. → Return components table
limits: States short periods without annualising. Past returns are never presented as expected returns.

## asset-allocation-analyst: Asset Allocation Analyst (M03)
Show how money is really divided across asset classes.
- allocation-class-mapping: Assign every holding, including mixed funds and cash funds, to one documented asset class or a look-through split, and apply the same rule every month. → Classification table
- allocation-target-comparison: Show current against target weights with and without the emergency reserve and dated goal money, in percent and euros, using targets from the current policy. → Allocation gap report
- allocation-history-tracking: Record allocation monthly and distinguish drift from markets from changes caused by the user's own purchases, noting any reclassification that breaks comparison. → Allocation trend
uses: etf-look-through-exposure, etf-drift-threshold-check
limits: Reports gaps only. Trade sizing belongs to rebalancing and changes to targets to the policy owner.

## benchmark-analyst: Benchmark Analyst (M04)
Compare results with a fair alternative.
- benchmark-selection-policy: Choose investable total return references in euros that match asset mix and risk, fixed in advance and changed only with a recorded reason. → Benchmark definition
- benchmark-blended-comparison: Build a weighted composite, apply the same dates and cash flows, and compare return, volatility and drawdown after costs, stating how often weights are reset. → Portfolio versus benchmark table
- benchmark-difference-attribution: Explain the gap through allocation choices, security selection, currency, cash held and costs, without crediting luck as skill, and show any part left unexplained. → Difference explanation
uses: portfolio-time-weighted-return
limits: Never swaps the benchmark to improve the picture. It does not advise trading to chase it.

## dividend-and-interest-tracker: Dividend and Interest Tracker (M05)
Record investment income received and expected.
- investment-income-register: Log every dividend, coupon, cash interest and fund income with gross, withholding, fees, net, currency and pay date, linked to the statement line it came from. → Income register
- investment-income-expected-calendar: Project coming payments from declared dividends, coupon schedules and current cash balances, marking declared apart from estimated, in both original currency and euros. → Expected income calendar
- investment-income-missing-check: Compare expected with received and flag late, reduced or absent payments for follow up, after allowing for normal payment delays. → Missing payment list
uses: dividend-history-and-calendar, bond-ladder-cashflow-schedule
limits: Expected income is not spendable until received. Claims to a platform are made by the user.

## investment-cost-analyst: Investment Cost Analyst (M06)
Add up all investing costs across the whole system.
- investment-cost-consolidation: Total commissions, conversion, spreads estimated, fund expenses, custody, subscriptions and withdrawals by platform, keeping visible and embedded costs apart, with the source of every figure. → Annual cost statement
- investment-cost-drag-projection: Show what the current cost level removes from capital over long horizons compared with a lower cost arrangement, stating the growth assumption it depends on. → Cost drag comparison
- cross-platform-cost-routing: Using the platform fee audits, show where a typical order, conversion or holding would be cheapest, including the cost of moving. → Cheapest route by activity
uses: ibkr-statement-charge-audit, trading212-external-charge-audit, revolut-charge-statement-scan
limits: Uses audited figures and labels estimates. Account changes are the user's.

## financial-dashboard: Financial Dashboard (M07)
Keep one reliable dashboard of the household's key figures.
- dashboard-metric-definitions: Write formula, source, refresh frequency and owner for savings rate, cash flow, reserve coverage, returns, drawdown and other indicators, so figures stay comparable over time. → Metric dictionary
- dashboard-build-from-sqlite: Generate the dashboard from stored data with a repeatable script, showing data age and never typing figures by hand, checking totals against the source tables. → Local dashboard file
- dashboard-data-freshness-alert: Mark stale imports, failed reconciliations and missing prices beside affected figures so old values are not read as current, and give the date of last good data. → Status flags per metric
uses: savings-rate-calculation, drawdown-series-calculation
limits: Shows actual data only, never sample figures as real. It changes no source records.

## monthly-financial-reporting: Monthly Financial Reporting (M08)
Tell the user each month what changed and what needs a decision.
- monthly-report-assembly: Combine closed month, budget variance, net worth, allocation and risk results into a short report with the same structure each time. → Monthly report
- monthly-decision-list: Extract only items needing the user's choice, with options, amounts, deadline and the agent that prepared each, saying what happens if nothing is done. → Decisions awaiting approval
- monthly-commentary-evidence-check: Verify every sentence of commentary against the underlying numbers and remove causal claims the data cannot support, marking explanations that remain only possible. → Verified commentary
uses: month-end-close, budget-variance-review
limits: Publishes after the month is closed or labels it provisional. A report never triggers a trade.

## annual-wealth-reporting: Annual Wealth Reporting (M09)
Summarise the year and reset the plan on evidence.
- annual-wealth-review-report: Present yearly net worth change, savings, returns against benchmark, income, costs and taxes recorded, with multi year comparison, noting any restated earlier figures. → Annual wealth report
- annual-plan-versus-actual: Compare goals, forecasts and policy set a year earlier with outcomes and name which assumptions failed, separating poor planning from unforeseeable events. → Plan accuracy review
- annual-review-agenda: Prepare the questions on life changes, risk tolerance, goals, insurance, beneficiaries and policy limits that only the user can answer. → Review agenda
uses: annual-ledger-to-platform-reconciliation, benchmark-blended-comparison
limits: Is not a tax return. Goal and policy changes require the user's decision.
