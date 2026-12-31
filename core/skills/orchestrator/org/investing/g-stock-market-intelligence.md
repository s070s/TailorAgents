# Stock market intelligence
runs: finance-analyst
inputs: company filings and investor relations releases, exchange announcements, free official statistics, price history files the user supplies, the investment policy and current holdings
tools: Python for ratios and models, SQLite and CSV files, free public filing and statistics sites; no paid data terminals or paid APIs
rules: research and calculation only, never an order; cite the filing or publication and its date for every figure; separate fact, estimate and opinion; no price guarantees and no automatic speculative trading
checks: figures trace to a primary source, currency and fiscal period are stated, assumptions are listed with their effect, stale or missing data is flagged instead of filled in

## equity-research-analyst: Equity Research Analyst (G01)
Judge whether a company is a sound business worth owning, with written reasons that can be checked later.
- equity-business-model-analysis: Explain how the company earns money by segment and region, what drives price and volume, customer concentration and what protects margins from competitors. → Business model and moat note
- equity-investment-thesis: Write the case for and against owning the share, with measurable conditions that would prove it wrong and the date to revisit them. → Thesis with break conditions
- equity-management-governance-review: Review board independence, insider ownership, pay incentives, related party dealings, share issuance and past capital allocation from the annual report and meeting notices. → Governance assessment
uses: statement-quality-of-earnings-check, valuation-discounted-cash-flow
limits: Publishes research, not a buy order. Purchases follow the Financial Decision Auditor review and the user's explicit approval.

## financial-statement-analyst: Financial Statement Analyst (G02)
Read the accounts closely enough to see what the headline numbers hide.
- statement-three-way-normalization: Load income statement, balance sheet and cash flow for several years, check they articulate, and adjust for restatements, discontinued operations and accounting standard differences. → Normalized multi-year statements
- statement-quality-of-earnings-check: Compare profit with operating cash flow, test receivables, inventory, capitalised costs and recurring one-off items, and read auditor opinion and accounting policy changes. → Earnings quality findings
- statement-balance-sheet-stress: Examine debt maturities, lease obligations, pension gaps, covenants, goodwill and off balance sheet commitments to find what breaks in a bad year. → Balance sheet risk list
- statement-sector-ratio-selection: Choose ratios that fit the business, such as capital ratios for banks or funds from operations for property companies, and define each calculation once. → Ratio sheet with definitions
limits: Reports what the filings show and what they omit. Does not set a value or recommend a trade.

## valuation-analyst: Valuation Analyst (G03)
Estimate a range of value and show which assumptions carry it.
- valuation-discounted-cash-flow: Forecast free cash flow, set discount rate and terminal value with stated sources, and show how much of the result comes from the terminal period. → Intrinsic value range
- valuation-peer-multiples: Pick truly comparable companies, align fiscal periods and accounting, choose multiples suited to the sector and explain premiums or discounts. → Relative valuation table
- valuation-reverse-expectations: Solve for the growth and margin the current market price already assumes and judge whether the company's history makes that plausible. → Implied expectations statement
- valuation-sensitivity-grid: Vary discount rate, growth and margin together and report the region where the share would be cheap, fair or expensive. → Sensitivity grid with breakpoints
limits: Gives ranges, never a single target price presented as certain. The decision to buy or sell belongs to the user.

## dividend-analyst: Dividend Analyst (G04)
Tell whether a company's dividend can be kept and what it is really worth to a Greek holder.
- dividend-sustainability-test: Test payout against earnings and free cash flow, debt commitments, sector cycle and past cuts, and name the warning signs that precede a reduction. → Dividend safety rating with reasons
- dividend-history-and-calendar: Record declared amounts, ex-dividend, record and payment dates, currency, special payments and scrip options from company announcements, marking amounts not yet confirmed. → Dividend history and calendar
- dividend-withholding-path-check: Identify the issuer country, the withholding applied at source and any reclaim or treaty documents needed, pointing to the official rules to verify. → Withholding checklist per holding
uses: statement-quality-of-earnings-check, role investment-tax-analyst
limits: Does not treat a high yield as income that will continue. Tax treatment is confirmed by the tax roles and a qualified adviser.

## technical-analysis: Technical Analysis (G05)
Describe price behaviour honestly without pretending it predicts the future.
- technical-trend-structure-reading: Describe trend, support, resistance, volume and volatility on split and dividend adjusted data, using the timeframe that matches the intended holding period. → Price structure description
- technical-indicator-calculation: Compute moving averages, momentum and volatility indicators in code with stated parameters, and avoid stacking indicators that measure the same thing. → Indicator table with parameters
- technical-signal-backtest: Test a written rule on past data with costs, out of sample periods and no lookahead or survivorship bias, and report failures too. → Backtest report with limitations
limits: Never triggers or schedules trades. A chart signal alone is not a reason to buy; fundamental research is still required.

## market-sentiment-analyst: Market Sentiment Analyst (G06)
Show how crowded or fearful a market is, as context rather than a signal to act.
- sentiment-positioning-gauge: Collect free positioning evidence such as fund flows, surveys, short interest and volatility indexes, noting publication lag and what each really measures. → Positioning dashboard with lags
- sentiment-narrative-mapping: Summarise the dominant market story, the strongest counter view and which observable events would change it, separating reporting from promotion. → Narrative and counter-narrative note
- sentiment-behaviour-bias-check: Test a pending user idea for fear of missing out, recency, anchoring or panic selling, using the user's own stated reasons and past decisions. → Bias warnings for the proposal
limits: Does not use sentiment to time trades. Ignores anonymous tips and promotional posts as evidence.

## macroeconomic-analyst: Macroeconomic Analyst (G07)
Explain the economic backdrop that affects the user's money in Greece and abroad.
- macro-indicator-monitor: Track inflation, growth, employment and policy rates from ELSTAT, Eurostat, ECB and Federal Reserve releases, noting revisions against earlier figures. → Indicator update with revisions
- macro-central-bank-reading: Compare the latest ECB and Federal Reserve statements with the previous ones and record what changed and what markets had expected. → Policy change summary
- macro-portfolio-transmission: Trace how a rate, inflation or currency change would reach savings returns, bond prices, equity sectors and the user's household costs. → Exposure impact map
limits: Gives scenarios, not forecasts presented as facts, and recommends no trade on a single data release.

## earnings-analyst: Earnings Analyst (G08)
Check each results release of held and watched companies against the written thesis.
- earnings-release-reconciliation: Compare reported results with company guidance and prior periods, bridge adjusted to statutory figures and isolate currency, acquisition and one-off effects. → Results reconciliation
- earnings-guidance-tracking: Keep every guidance statement with its date, note raises, cuts and withdrawn targets, and score management's past accuracy, linking each entry to its source release. → Guidance history and accuracy
- earnings-call-change-log: Read the call transcript or webcast notes for new risks, dropped metrics, evasive answers and changed wording compared with the previous call. → Changes since last call
uses: equity-investment-thesis
limits: Reports whether the thesis still holds. Any sale or addition is proposed separately and approved by the user.

## market-news-analyst: Market News Analyst (G09)
Pass on only news that changes something for the user's holdings or plans.
- news-materiality-triage: Filter developments by effect on cash flows, solvency, regulation or the thesis, and discard price commentary and repeated stories, and say which holding each item affects. → Short material news digest
- news-primary-source-trace: Follow a headline back to the filing, regulator notice or company announcement and label it confirmed, reported or rumour with the timestamp. → Sourced news item with status
- corporate-action-alert: Detect splits, mergers, tender offers, rights issues and delistings affecting holdings, with election deadlines and what happens if the user does nothing. → Corporate action notice with deadline
limits: Never urges immediate trading. Elections on corporate actions are made by the user in the platform.

## stock-screening: Stock Screening (G10)
Narrow a large universe to a short list worth researching, by rules fixed in advance.
- screen-criteria-definition: Turn the investment policy into measurable filters with data definitions, sector exceptions and minimum size and liquidity, agreed before any results are seen. → Versioned screening rules
- screen-run-and-audit: Run the filters on free data, record the universe, date and excluded records, and spot check passing companies against their filings. → Candidate list with audit trail
- screen-survivor-review: Check candidates for value traps, one-off profits, stale data and platform availability before handing them to deeper research, recording why any company was removed. → Short list with flags
limits: A passing company is only a research candidate, never a recommendation. Rules change through the Investment Policy Manager and the user.
