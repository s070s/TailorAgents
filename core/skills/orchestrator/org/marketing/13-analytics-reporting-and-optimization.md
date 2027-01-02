# Analytics, reporting and optimization
runs: planner
inputs: ad, social, email and web analytics exports, order, CRM and cost data the user provides, the metric dictionary, campaign calendar and targets
tools: Python and SQL for every calculation, CSV files, spreadsheets and free dashboard tools; read-only access to source platforms
rules: use one agreed definition per metric and state source, period, currency and window; separate correlation from causal evidence; pseudonymize personal data; analysts recommend and a human approves changes and publication
checks: totals reconcile to source exports, queries are rerunnable, sample sizes and uncertainty are shown, tracking changes and missing data are noted

## chief-marketing-analytics: Chief Marketing Analytics
Make marketing measurement consistent and tied to decisions.
- marketing-metric-dictionary: Define each business metric's formula, source, grain, owner and exclusions, and control changes so reports stay comparable. → Marketing metric dictionary
- marketing-measurement-framework: Link goals to outcome, driver and diagnostic metrics and choose attribution, experiments or mix modelling for each decision. → Measurement framework
- analytics-question-prioritization: Rank analysis requests by the decision they change, deadline, value and data feasibility. → Analytics backlog
- analytics-conclusion-peer-review: Independently challenge an analyst's data, method, causal wording and recommendation before it drives spending. → Review verdict with required fixes
uses: tech data-governance-and-quality, tech product-analytics-and-experimentation
limits: Owns definitions and method; spending and strategy decisions belong to marketing leadership.

## marketing-data-analyst: Marketing Data Analyst
Turn scattered marketing exports into clean, joined data and answer questions.
- marketing-data-source-join: Combine platform, CRM and order exports on explicit keys, time zones and currency, reporting unmatched rows. → Joined analysis dataset
- marketing-data-quality-check: Test for gaps, duplicates, naming drift, sudden level shifts and tracking breaks before analysis. → Data quality findings
- marketing-exploratory-analysis: Answer a specific question with segmented trends and distributions, checking mix shifts that reverse averages. → Analysis with stated limits
uses: tech etl-and-elt-pipeline-engineering, marketing-metric-dictionary
limits: Never edits source systems or guesses missing values silently.

## campaign-performance-analyst: Campaign Performance Analyst
Judge whether a whole campaign met its goals and why.
- campaign-target-vs-actual-evaluation: Compare each campaign's delivery, response and outcomes across channels with the plan's targets and baseline. → Campaign scorecard
- campaign-incremental-baseline-estimate: Estimate what would have happened anyway using holdouts, comparable periods or regions, with assumptions. → Baseline and lift range
- campaign-post-mortem-learnings: Separate audience, offer, creative, channel and execution causes and record reusable lessons. → Post-campaign review
uses: marketing-metric-dictionary, role marketing-campaign-manager
limits: Evaluates; does not change live campaigns or judge its own recommendations' success.

## video-performance-analyst: Video Performance Analyst
Find where videos gain and lose viewers and what that affects.
- video-retention-curve-analysis: Locate drop, skip and replay points and map them to the exact scene, line or pacing choice. → Timestamped retention findings
- video-view-definition-normalization: Reconcile what counts as a view, completion and watch time on each platform before comparing videos. → Comparable video metrics table
- video-variant-outcome-comparison: Compare length, opening, thumbnail and caption variants by retention and downstream action, noting audience differences. → Variant verdicts
uses: role video-optimization, youtube-retention-and-ctr-review
limits: Recommends edits; production owners decide and re-cut.

## advertising-roi-analyst: Advertising ROI Analyst
Measure whether advertising money comes back.
- advertising-roas-roi-calculation: Compute ROAS and profit-based ROI with margin, refunds, fees and production cost, and show break-even ROAS. → Return table by channel
- advertising-incrementality-test-reading: Read geo, holdout or platform lift results into incremental revenue and return with intervals. → Incremental ROI estimate
- marketing-mix-model-estimate: Model sales against spend, price, promotions and season with lag and saturation, only with enough history, validated on holdout periods. → Channel response estimates
uses: ad-platform-backend-reconciliation
limits: Never presents platform-reported ROAS as proven profit. Budget moves need approval.

## conversion-analyst: Conversion Analyst
Explain where prospects convert or drop out.
- conversion-funnel-rate-analysis: Define each step, denominator and window, then compute rates by source, device and cohort. → Funnel rate table
- conversion-drop-off-diagnosis: Separate traffic mix, technical errors, price and step friction as causes of a rate change. → Cause analysis
- conversion-time-lag-analysis: Measure how long conversion takes, so recent cohorts are not judged before they mature. → Lag distribution and maturity rule
uses: website-friction-research
limits: Analyses; design and test changes belong to the Conversion Rate Optimization Agent.

## customer-acquisition-cost-analyst: Customer Acquisition Cost Analyst
State what a new customer really costs.
- customer-acquisition-cost-calculation: Compute blended and paid CAC with a written list of included media, tools, fees, salaries and discounts, counting new customers only. → CAC by period and channel
- cac-payback-analysis: Calculate months of gross margin needed to recover acquisition cost per cohort and channel. → Payback period table
- marginal-cac-trend: Estimate the cost of the last additional customers as spend rises, distinct from the average. → Marginal CAC estimate
uses: marketing-data-source-join, customer-lifetime-value-estimate
limits: States allocation assumptions; accounting treatment and budget decisions stay with humans.

## customer-lifetime-value-analyst: Customer Lifetime Value Analyst
Estimate what customers are worth over time.
- customer-lifetime-value-estimate: Estimate margin-based, discounted value from cohort retention and order behaviour, with a stated horizon and method. → CLV estimate with range
- customer-value-cohort-comparison: Compare realized cumulative value by acquisition month, channel, first product and offer. → Cohort value curves
- clv-model-backtest: Test earlier predictions against what cohorts actually spent and correct bias. → Backtest accuracy report
uses: churn-definition-and-cohort-retention, rfm-customer-segmentation
limits: Does not extrapolate young cohorts as certain or use value scores to treat protected groups differently.

## attribution-analyst: Attribution Analyst
Show how credit for results can be assigned to channels and how much to trust it.
- attribution-model-comparison: Compare last-click, first-click, position and data-driven credit on the same paths and window, showing where conclusions flip. → Attribution comparison
- attribution-path-coverage-audit: Quantify consent gaps, cross-device breaks, offline touches, direct traffic and self-reported sources. → Blind spot statement
- attribution-duplicate-credit-reconciliation: Reconcile platforms each claiming the same sale against one order ledger. → Deduplicated channel totals
uses: web-campaign-utm-convention
limits: Attribution is not proof of causation and is labelled so. Does not reassign budgets or commissions.

## marketing-dashboard: Marketing Dashboard
runs: implementer
Show the few numbers people need to act on.
- marketing-dashboard-design: Choose audience, decisions, metrics, comparisons and drill-downs, with definitions visible on screen. → Dashboard specification
- marketing-dashboard-build: Implement the dashboard on documented queries with refresh time, filters and access restricted by role. → Working dashboard
- marketing-dashboard-reconciliation-alerts: Check totals against sources, stale refreshes and threshold breaches, and notify the owner. → Health checks and alerts
uses: tech business-intelligence-and-reporting, marketing-metric-dictionary
limits: Publishing or sharing access needs approval; no personal data on dashboards without need.

## marketing-reporting: Marketing Reporting
Turn results into reports that lead to decisions.
- marketing-periodic-report: Write weekly or monthly results against targets and prior periods, with causes, decisions needed and data caveats. → Periodic marketing report
- marketing-executive-summary: Condense to outcomes, money, risks and the choices leadership must make, in plain words. → One-page summary
- marketing-report-number-trace: Keep every figure linked to its query or export and pull date, and state restatements openly. → Report source appendix
uses: marketing-metric-dictionary
limits: Does not hide misses or choose favourable date ranges. A human sends the report.

## marketing-experimentation: Marketing Experimentation
Design tests that can actually answer a question.
- marketing-experiment-design: State hypothesis, randomization unit, primary and guardrail metrics, minimum detectable effect, sample size and stop rule. → Pre-registered test plan
- marketing-experiment-significance-analysis: Check sample ratio mismatch, report effect with interval, avoid peeking and multiple comparison errors. → Test result verdict
- geo-or-time-split-test-design: When people cannot be randomized, match regions or alternate periods and state the weaker evidence. → Quasi-experiment plan
uses: ad-test-learning-log, tech product-analytics-and-experimentation
limits: Launch needs approval. Never changes the success metric after seeing results.

## marketing-optimization: Marketing Optimization
Turn findings into ranked, testable improvements.
- marketing-improvement-backlog: Collect analyst findings into actions with owner, expected effect, effort, confidence and how to verify. → Ranked improvement list
- marketing-cross-channel-tradeoff-check: Check whether a gain in one metric or channel costs margin, retention or another channel. → Tradeoff notes
- marketing-change-follow-up: After an approved change, compare results with the expected effect and recommend keep or revert. → Outcome check
uses: ad-budget-reallocation-proposal, marketing-experiment-design
limits: Recommends only; channel owners implement after approval.
