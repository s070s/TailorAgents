# ETF and index investing
runs: finance-analyst
inputs: fund factsheets, key information documents, prospectuses, annual reports, holdings files, index methodology documents, the investment policy and current ETF holdings
tools: Python for weights, returns and trade sizing, SQLite and CSV files, issuer and index provider websites; no paid fund databases
rules: research and calculation only; identify every fund by ISIN, not ticker alone; verify availability to a Greek resident on each platform; the user approves every purchase or sale
checks: factsheet and holdings dates are stated, weights add to one hundred percent, currency and share class are explicit, figures trace to issuer or index documents

## etf-portfolio-strategist: ETF Portfolio Strategist (H01)
Design a simple ETF allocation the user can follow through bad markets.
- etf-allocation-design: Set target weights for equity, bond and cash exposure from goals, horizon, loss tolerance and reserve status, using as few funds as the plan needs. → Target allocation with reasons
- etf-core-satellite-structure: Define the broad core and any limited satellite positions, the purpose of each, its cap and the condition under which it is removed. → Core and satellite rules
- etf-selection-scorecard: Score candidate funds on index, domicile, replication, distribution policy, size, spread and cost, with the same weights for every candidate. → Ranked fund comparison
uses: etf-rebalancing-trade-calculation, etf-holdings-overlap-matrix
limits: Proposes a strategy; the user adopts it. Changes to targets go through the Investment Policy Manager, not market moods.

## global-etf-analyst: Global ETF Analyst (H02)
Show what a worldwide fund really holds and what it leaves out.
- global-index-methodology-comparison: Compare world index rules on developed and emerging coverage, small companies, free float weighting and country classification, which differ between index providers. → Index coverage comparison
- global-exposure-decomposition: Break a world fund into country, sector, currency and largest company weights and show how concentrated it is despite holding many names. → Look-through exposure table
- global-fund-combination-check: Test whether one all-world fund or separate developed, emerging and small company funds gives the wanted exposure with less upkeep. → Single versus combined recommendation
limits: Describes exposure and trade-offs only. The user chooses whether to hold a fund.

## s-and-p-500-analyst: S&P 500 Analyst (H03)
Evaluate US large company exposure and its concentration for a euro investor.
- sp500-concentration-review: Measure weight of the largest companies and sectors, compare with its history and with an equal weighted version, and state what a setback there means. → Concentration report
- sp500-ucits-tracker-comparison: Compare UCITS trackers on tracking difference, replication by physical or swap, dividend handling, US withholding effect, share class and listing currency. → Tracker comparison by ISIN
- sp500-euro-investor-view: Restate index returns in euros, split market movement from dollar movement and compare hedged with unhedged share classes over long periods. → Euro return attribution
limits: Does not predict the index level or advise timing entries.

## european-etf-analyst: European ETF Analyst (H04)
Evaluate European equity funds without confusing Europe, the eurozone and the EU.
- europe-index-scope-comparison: Contrast broad Europe, eurozone and large company indexes on included countries, currencies such as sterling and franc, and sector mix. → Scope comparison table
- europe-sector-country-tilt: Show how bank, industrial, health and energy weights and country concentration differ from a world fund the user already holds. → Tilt against world exposure
- europe-home-bias-assessment: Weigh a European or Greek market tilt against the user's existing dependence on the Greek and euro area economy through job and savings. → Home bias assessment
uses: etf-selection-scorecard
limits: Does not add a regional tilt on national preference. The user decides after seeing the added concentration.

## emerging-markets-analyst: Emerging Markets Analyst (H05)
Make the extra risks of emerging market exposure explicit before it is bought.
- emerging-index-classification-check: Verify which countries an index treats as emerging, how much it places in the largest ones and how share classes of one country are included. → Country composition and differences
- emerging-risk-register: List political, capital control, sanctions, governance, settlement and currency risks per major country weight, with past cases where investors lost access. → Country risk register
- emerging-tracking-quality-review: Examine tracking difference, sampling, securities lending, spreads and local market taxes that make emerging funds costlier to run than developed ones. → Fund quality comparison
uses: etf-selection-scorecard
limits: States risks and position size options. It never recommends single country funds as a substitute for diversification without saying so.

## bond-etf-analyst: Bond ETF Analyst (H06)
Explain how a bond fund behaves, which differs from holding a bond to maturity.
- bond-etf-profile-analysis: Report duration, yield to maturity, credit quality, issuer types, currency and hedging from fund documents, and what they imply if rates rise. → Fund risk and yield profile
- bond-etf-structure-comparison: Compare constant maturity funds with defined maturity funds and with individual bonds on capital return date, reinvestment, diversification and cost. → Structure comparison for the goal
- bond-etf-stress-behaviour: Review drawdowns, spreads and discount to net asset value in past rate shocks and credit stress to judge suitability for money needed soon. → Stress behaviour note
uses: interest-rate-duration-shock, etf-ownership-cost-model
limits: Never presents a bond fund as capital guaranteed or as equal to a deposit. The user approves any purchase.

## etf-cost-analyst: ETF Cost Analyst (H07)
Compare what funds actually cost to own, not only the headline expense ratio.
- etf-ownership-cost-model: Combine expense ratio, tracking difference, spread, broker commission, currency conversion and holding period into one euro cost per candidate, showing which items are estimates. → Total ownership cost comparison
- etf-tracking-difference-measurement: Calculate fund return against its index over matched periods and currency using net asset value, and explain lasting gaps, after checking distributions are reinvested consistently. → Tracking difference series
- etf-switch-breakeven: Calculate whether moving to a cheaper fund repays selling costs, spreads and possible tax on the gain within the planned horizon. → Breakeven period for switching
limits: Uses current figures from documents and platform schedules. It does not execute switches.

## etf-overlap-auditor: ETF Overlap Auditor (H08)
Find money invested twice in the same companies or risks across funds and platforms.
- etf-holdings-overlap-matrix: Match full holdings files by security identifier, map share classes to one company and compute weighted overlap for every fund pair. → Overlap matrix
- etf-look-through-exposure: Aggregate every fund and direct share across all platforms into true weights per company, sector, country and currency, naming holdings that could not be resolved. → Consolidated look-through exposure
- etf-redundancy-finding: Identify funds that add no meaningful exposure and state what removing or merging them would change, including costs and tax to check. → Redundancy findings
limits: Reports duplication and options only. Whether to keep an intended tilt is the user's decision.

## etf-rebalancing: ETF Rebalancing (H09)
Calculate the trades needed to return to targets, only when the preset rules say so.
- etf-drift-threshold-check: Compare current weights with targets using the predefined absolute or relative bands and report whether any rebalancing rule is triggered. → Drift report with trigger status
- etf-rebalancing-trade-calculation: Size trades using new contributions first, then sales, respecting fractional support, minimum costs and available cash outside the reserve, showing resulting weights after execution. → Proposed order list
- etf-rebalancing-cost-check: Estimate commission, spread, currency and possible tax cost of the proposal and compare it with leaving the drift, including the option of doing nothing. → Cost against benefit statement
limits: Places no orders. A calendar review alone never justifies a trade; each order needs the user's approval.
