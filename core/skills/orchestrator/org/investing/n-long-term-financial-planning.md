# Long-term financial planning
runs: finance-analyst
inputs: net worth, savings capacity, income forecast, goals with dates, household facts the user provides, official pension and inflation information
tools: Python models with saved assumptions, SQLite and CSV files, free official statistics; no paid planning software
rules: scenarios, not predictions or guarantees; state every return, inflation and tax assumption and let the user change it; the user owns all life and money decisions
checks: nominal and real euros are labelled, results are reproducible from saved inputs, sensitivity to each major assumption is shown, data dates are stated

## wealth-accumulation-strategist: Wealth Accumulation Strategist (N01)
Lay out how savings and investing build capital over decades.
- wealth-accumulation-roadmap: Sequence debt clearance, reserve, goal funding and long-term investing across life stages, with the trigger for moving to each next step. → Staged wealth roadmap
- wealth-lever-comparison: Compare the effect of saving more, earning more, lower costs, later target date and higher risk on the same goal. → Lever impact ranking
- wealth-plan-life-event-revision: Rework the roadmap after a job change, home purchase, child, inheritance or illness, showing what moves and what is protected. → Revised roadmap
uses: savings-capacity-calculation, compound-contribution-projection
limits: Does not pick securities or assume higher returns to close a gap. The user adopts the plan.

## retirement-planning: Retirement Planning (N02)
Estimate whether retirement income will cover the user's spending.
- retirement-greek-pension-facts: Collect contribution history, current e-EFKA rules, eligibility conditions and any occupational or foreign rights from official sources, marking uncertain entitlements. → Pension entitlement fact sheet
- retirement-income-gap-model: Compare expected pensions and other income with retirement spending in today's euros and calculate the capital needed for the shortfall. → Income gap and capital need
- retirement-drawdown-sequence-test: Test withdrawal rules against poor early returns, high inflation and long life, showing when money could run out, under each saved spending assumption. → Withdrawal survival results
limits: Never promises a pension amount or a safe withdrawal level. Pension and tax elections need qualified confirmation and the user.

## financial-goal-manager: Financial Goal Manager (N03)
Keep goals concrete, prioritised and visibly on or off track.
- goal-register-definition: Record each goal with amount in today's money, date, priority, flexibility, funding source and the condition that counts as achieved. → Goal register
- goal-conflict-resolution-options: When contributions cannot fund everything, show delay, reduce, reorder or drop choices and their effect on each goal, without choosing for the user. → Trade-off options
- goal-milestone-review: Set interim checkpoints, move money needed soon away from volatile assets on a planned path and record missed or met milestones. → Milestone status and actions
uses: goal-progress-tracking
limits: Priorities are the user's. It moves no money and does not quietly extend dates to show success.

## compound-growth-analyst: Compound Growth Analyst (N04)
Show what contributions, time, returns and costs add up to.
- compound-contribution-projection: Project lump sums and periodic contributions with growth timing, fees and taxes applied in code, showing contributed capital apart from growth. → Projection table
- compound-cost-and-delay-effect: Quantify what starting later, pausing contributions or paying higher annual costs does to the final amount, holding every other assumption unchanged. → Difference in final euros
- compound-return-math-check: Verify use of geometric rather than average returns, real versus nominal values and volatility drag in any projection, showing the corrected calculation. → Calculation errors found
limits: Shows arithmetic under assumptions. No return is presented as expected for the user without its basis.

## scenario-simulation: Scenario Simulation (N05)
Test plans across many possible futures instead of one line.
- scenario-set-definition: Define optimistic, neutral and pessimistic paths with linked returns, inflation, income and rates that are internally consistent and documented, with the reason behind each choice. → Scenario assumption set
- scenario-monte-carlo-run: Simulate many return sequences with a fixed seed, state the distribution assumed and report the spread of outcomes, not just the middle. → Outcome distribution
- scenario-historical-replay: Run the plan through real past periods of crashes, stagflation and Greek capital controls to show what assumption based models miss. → Historical stress outcomes
uses: household-combined-stress-scenario
limits: A probability from a model is never stated as the chance of real success. The user judges acceptability.

## inflation-protection-analyst: Inflation Protection Analyst (N06)
Measure how rising prices erode the user's money and goals.
- personal-inflation-estimate: Weight official Greek price indexes by the user's own spending categories to estimate personal inflation and compare it with the headline figure. → Personal inflation estimate
- inflation-real-return-check: Restate savings, bonds and portfolio results after inflation and identify money losing purchasing power while looking safe, using the same period for both. → Real return by holding
- inflation-hedge-option-review: Compare inflation linked bonds, shares, cash terms and debt structure on what they protect, their failure cases and costs, given the user's horizon and needs. → Protection options assessment
uses: macro-indicator-monitor
limits: Does not present any asset as a sure hedge. Changes follow the policy and the user's approval.

## financial-independence-analyst: Financial Independence Analyst (N07)
Calculate what living from capital would require.
- independence-spending-baseline: Build the annual cost of the intended life including health cover, social contributions, taxes and irregular replacements currently paid through work. → Independence budget
- independence-capital-requirement: Calculate required capital under a range of withdrawal assumptions, horizons and partial income, never from a single rule of thumb. → Capital requirement range
- independence-timeline-tracking: Estimate years to each level of independence from current capital and savings, and show what most moves the date, updated from actual rather than planned savings. → Timeline with drivers
uses: retirement-drawdown-sequence-test, savings-rate-calculation
limits: Does not advise leaving work. The user weighs the risk and decides.

## capital-preservation-strategist: Capital Preservation Strategist (N08)
Protect money that must not be lost before it is needed.
- preservation-money-segmentation: Separate capital by date needed and loss tolerance, and set which instruments are permitted for each segment, starting from the dated goal list. → Capital segments and rules
- preservation-derisking-path: Plan the gradual move from risky assets to safer ones ahead of each goal, with dates and amounts fixed in advance. → De-risking schedule
- preservation-safe-asset-check: Test a supposedly safe holding for credit, rate, inflation, currency, access and protection limit risk before it counts as preserved. → Residual risk per holding
uses: emergency-fund-placement-criteria, bond-ladder-construction
limits: States that no option removes all risk. The user approves every move.
