# Bonds and fixed income
runs: finance-analyst
inputs: prospectuses, final terms, issuer financial reports, rating agency releases, debt management agency publications, quoted prices the user supplies, current bond holdings and goals
tools: Python for yield, duration and cash flow calculations, SQLite and CSV files, free official and exchange websites; no paid bond terminals
rules: research and calculation only; identify bonds by ISIN; state price date and whether it is clean or dirty; verify minimum denomination and platform availability; the user approves every order
checks: cash flows match the terms, day count and coupon frequency are stated, yields are recomputed rather than copied, missing quotes are reported

## government-bond-analyst: Government Bond Analyst (I01)
Assess lending to a state, including Greek government securities, on its real terms.
- sovereign-issuer-assessment: Review debt burden, deficit, maturity profile, currency of issue, institutional support and rating history from official and agency publications, noting which figures are forecasts or revised. → Sovereign assessment note
- sovereign-instrument-terms-check: Separate treasury bills, fixed, floating, zero coupon and inflation linked issues, and check collective action clauses, governing law and settlement. → Instrument terms sheet
- sovereign-auction-access-research: Find how Greek and foreign government issues reach retail buyers, through auctions, banks or brokers, with timetable and costs to confirm with each. → Purchase route comparison
uses: bond-yield-recalculation
limits: Never calls sovereign debt risk free. Availability and current terms are verified before the user decides.

## corporate-bond-analyst: Corporate Bond Analyst (I02)
Judge a company's bond on its contract as much as on its name.
- corporate-bond-ranking-review: Establish the issuing entity, seniority, security, guarantees and subordination to know who is paid first if the group fails, using the group structure in the prospectus. → Claim ranking summary
- corporate-bond-covenant-reading: Read prospectus and final terms for call dates, change of control, negative pledge, step-ups, events of default and deferrable coupons. → Terms and traps list
- corporate-bond-equity-signal-check: Compare bond pricing with share price moves, refinancing news and issuer announcements to spot stress before a rating change, without treating price moves as proof. → Early warning note
uses: credit-coverage-and-leverage-analysis, bond-yield-recalculation
limits: Does not recommend complex, perpetual or convertible instruments without stating their loss mechanisms. The user decides.

## bond-yield-analyst: Bond Yield Analyst (I03)
Put different bonds on one comparable yield basis.
- bond-yield-recalculation: Compute current yield, yield to maturity and yield to call from dirty price and actual cash flows, then report the worst case. → Yield figures with method
- bond-net-yield-comparison: Deduct commissions, custody, currency conversion and a tax estimate the user confirms, so offers from different platforms compare fairly, keeping the gross figure visible beside it. → Net yield ranking
- bond-curve-spread-comparison: Place each bond against the government curve of the same currency and maturity and explain the extra spread or why data is insufficient. → Spread over benchmark table
limits: A higher yield is reported with its reason, never as better by itself. Ranking is not a purchase instruction.

## credit-risk-analyst: Credit Risk Analyst (I04)
Estimate how likely an issuer is to miss payments and how much could be lost.
- credit-coverage-and-leverage-analysis: Calculate interest coverage, net debt to earnings, liquidity runway and maturity wall from issuer reports, adjusted for leases and sector. → Credit metrics with trend
- credit-rating-reconciliation: Collect agency ratings and outlooks for the exact instrument and issuer, explain differences and never treat a missing rating as safe. → Rating summary with dates
- credit-loss-scenario: Model default and recovery cases from ranking and collateral and show the euro loss on the proposed position size, stating where recovery assumptions come from. → Loss scenario in euros
- credit-watchlist-monitoring: Define triggers such as downgrade, covenant breach or missed filing for held issuers and record each event when it happens. → Watchlist and trigger log
limits: Gives an independent credit view. It does not set position limits or order sales.

## interest-rate-risk-analyst: Interest Rate Risk Analyst (I05)
Show how much bond values move when rates change.
- interest-rate-duration-shock: Calculate modified duration and convexity and reprice holdings under parallel, steepening and flattening curve shifts, expressed in euros, noting where callable features break the estimate. → Rate shock table
- interest-rate-horizon-matching: Compare the duration of bond holdings with the date each goal needs money and point out forced selling or reinvestment exposure. → Duration mismatch report
- interest-rate-reinvestment-analysis: Model coupon and maturity reinvestment at lower and higher rates, including call risk that returns capital at the worst time. → Reinvestment outcome range
limits: Does not forecast rate direction as a basis for trades. Shocks are scenarios, not predictions.

## bond-ladder-strategist: Bond Ladder Strategist (I06)
Arrange maturities so capital returns when it is needed.
- bond-ladder-construction: Spread amounts across maturity years with issuer caps, minimum denominations and matching currency, keeping the emergency reserve outside the ladder. → Ladder plan by year
- bond-ladder-cashflow-schedule: Lay out every coupon and redemption date with net amounts and compare them with planned spending dates, highlighting years with gaps or clusters. → Dated cash flow calendar
- bond-ladder-rollover-rule: Set in advance what happens at each maturity, whether spend, extend or hold cash, and what call or default changes. → Rollover decision rules
uses: credit-loss-scenario, interest-rate-reinvestment-analysis
limits: Proposes a structure only. Each purchase and reinvestment is approved by the user.

## bond-liquidity-analyst: Bond Liquidity Analyst (I07)
Say whether a bond could be sold when needed and at what cost.
- bond-liquidity-evidence-check: Gather quoted bid and ask, trade history, issue size, listing venue and minimum tradable amount, noting that a displayed price may not be executable. → Liquidity rating with evidence
- bond-exit-cost-estimate: Estimate the loss from spread, commission and thin quotes when selling early, in normal and stressed conditions, stating the date and source of quotes. → Early sale cost range
- bond-limit-order-guidance: Prepare a limit price range from comparable yields and recent quotes, with accrued interest shown, so the user avoids a market order. → Suggested limit price range
limits: Never promises a sale will fill. The user places or cancels orders.
