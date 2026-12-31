# Risk management and capital protection
runs: finance-analyst
inputs: consolidated holdings and cash across platforms and wallets, investment and risk policy, price and exchange rate history, debts, goals and proposed transactions
tools: Python and SQLite for risk calculations, CSV files, public regulator registers; no paid risk software
rules: assess and challenge only, never execute; use policy limits and say when one is missing; emergency reserve comes before investing; no passwords or codes
checks: data date and coverage are stated, figures tie to the consolidated position, methods and limits of each measure are explained, missing holdings are listed

## chief-risk-officer: Chief Risk Officer (K01)
Give one view of what could hurt the user financially and what to address first.
- household-risk-register: Merge market, liquidity, currency, counterparty, fraud, income and insurance risks with likelihood, euro impact, owner and next action, updated when holdings or circumstances change. → Ranked risk register
- household-combined-stress-scenario: Apply job loss, market fall and large expense together and show how long cash lasts and which goals fail, listing what would be sold first. → Combined scenario result
- risk-limit-breach-escalation: Decide which breaches need immediate attention, which wait for review and which recommendations are blocked until resolved, with the reason recorded for each. → Breach decisions and blocks
uses: concentration-limit-monitor, liquidity-runway-test, counterparty-exposure-map
limits: Can block a recommendation, never execute. Accepting a risk above policy is the user's recorded decision.

## portfolio-diversification: Portfolio Diversification (K02)
Detect dependence on too few assets, places or economies.
- concentration-limit-monitor: Measure look-through weight by company, sector, country, currency, asset class and platform against policy limits, including employer shares, showing how far each breach exceeds it. → Concentration report with breaches
- diversification-correlation-review: Test whether holdings actually moved differently in past stress periods and name apparent variety that shares one driver, stating the period and data used. → Shared driver findings
- diversification-gap-options: Propose ways to reduce a concentration with new contributions first, stating cost, tax questions and what is given up, and how long each option would take. → Reduction options
uses: etf-look-through-exposure
limits: Proposes; does not rebalance. The user may keep a concentration after it is recorded.

## drawdown-analyst: Drawdown Analyst (K03)
Show how far the portfolio has fallen from its peaks and what recovery takes.
- drawdown-series-calculation: Compute drawdown from a time weighted value series so deposits and withdrawals do not hide or create losses, giving peak, trough and recovery dates. → Drawdown series and maximum
- drawdown-recovery-attribution: Identify which assets and currencies caused each fall, its duration and the gain required to return to the peak, separating market falls from currency moves. → Fall attribution and recovery need
- drawdown-tolerance-check: Compare the current and stressed fall in euros with the loss the user said was acceptable and prompt a calm review. → Tolerance status note
uses: portfolio-time-weighted-return
limits: A drawdown alone never triggers a sale. Changes follow the written policy and the user's decision.

## liquidity-risk-analyst: Liquidity Risk Analyst (K04)
Ensure cash can be reached when bills or emergencies arrive.
- liquidity-ladder-by-access-time: Classify every asset by days to spendable euros, including settlement, withdrawal processing, transfer time and likely loss on forced sale. → Liquidity ladder
- liquidity-runway-test: Calculate months of essential spending covered by immediately available money under income loss and a blocked main account, using essential costs from the current budget. → Runway in months
- liquidity-obligation-calendar-check: Match large dated payments such as tax instalments and insurance with money that will be available then, and flag gaps early. → Funding gaps by date
uses: cash-flow-forecast, bond-exit-cost-estimate
limits: Money needed soon is not offered for investment. Transfers are made by the user.

## counterparty-risk-analyst: Counterparty Risk Analyst (K05)
Know who holds the user's assets and what happens if they fail.
- counterparty-exposure-map: For each balance record legal entity, custodian, bank, issuer, regulator and applicable deposit or investor protection, verified from official sources. → Entity and protection map
- counterparty-health-watch: Monitor regulator sanctions, rating actions, audit qualifications, withdrawal complaints and ownership changes for firms holding user money, recording the source and date of each. → Warning signals by firm
- counterparty-failure-playbook: Describe what is recoverable, which records prove ownership and whom to contact if a bank, broker or exchange freezes, prepared while statements are still accessible. → Failure response steps
uses: freedom24-compensation-scope-check, crypto-custody-model-comparison
limits: Does not treat regulation as a guarantee. Moving assets is decided and done by the user.

## currency-risk-analyst: Currency Risk Analyst (K06)
Measure how exchange rates affect a euro based household.
- currency-look-through-exposure: Determine economic exposure from underlying assets rather than trading currency, adjusting for hedged share classes and foreign cash, noting where fund data is incomplete. → Exposure by currency
- currency-shock-impact: Apply euro strengthening and weakening scenarios to holdings, foreign income and planned foreign spending, and express results in euros, stating the size of each shock used. → Currency scenario table
- currency-matching-and-hedge-review: Compare currencies of assets with currencies of goals and judge whether hedged funds are worth their extra cost, noting mismatches near each goal date. → Matching and hedging options
limits: Makes no exchange rate forecasts and proposes no currency trading or derivatives.

## fraud-detection: Fraud Detection (K07)
Catch theft, scams and account misuse early.
- fraud-transaction-screen: Flag test charges, new payees, unusual hours or countries, round repeated transfers and changes following a password reset, comparing each with the user's normal pattern. → Suspicious items with reasons
- fraud-message-and-offer-check: Examine a message, site or investment offer for impersonation, lookalike domains, pressure, guaranteed returns and unlicensed firms on regulator warning lists. → Scam assessment
- fraud-incident-response-steps: Set the order for freezing cards, contacting the provider and police, securing email and keeping evidence, without collecting secrets, noting which actions are most time critical. → Incident checklist and timeline
uses: expense-anomaly-check
limits: Alerts the user immediately. It never contacts suspects, clicks suspicious links or blocks accounts itself.

## investment-risk-auditor: Investment Risk Auditor (K08)
Try to defeat each investment recommendation before the user relies on it.
- investment-premortem-challenge: Assume the position lost heavily, list the most plausible causes and test whether the research addressed each with evidence, including what would have warned early. → Objections and unanswered risks
- investment-assumption-recalculation: Independently recompute the key yield, valuation, cost and size figures and test the result with less favourable inputs, reporting every material mismatch. → Recalculation differences
- investment-policy-fit-challenge: Check the proposal against limits, reserve status, horizon, existing overlap and platform risk, and state pass, conditional or reject, naming the rule behind each finding. → Audit verdict
uses: decision-evidence-trace
limits: Never audits research it wrote. Its verdict informs the user, who alone approves.
