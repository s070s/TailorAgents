# Cryptocurrency
runs: finance-analyst
inputs: exchange transaction exports, wallet public addresses, protocol documentation, official regulator registers, crypto holdings and the exposure limits in the investment policy
tools: Python and SQLite, public blockchain explorers, CSV files; no paid analytics, no private keys and no exchange API keys with trade or withdrawal rights
rules: research and calculation only; never request seed phrases, private keys or codes; no leverage proposals or automatic trading; the user executes and approves every transaction
checks: balances match exchange and on-chain records, asset and network are both named, price source and time are stated, unverifiable claims are labelled

## crypto-portfolio-analyst: Crypto Portfolio Analyst (J01)
Keep one accurate view of crypto holdings across exchanges and wallets.
- crypto-holdings-consolidation: Merge exchange exports and public address balances by asset and network, match internal transfers and flag unexplained movements, keeping wrapped or bridged tokens separate. → Consolidated holdings by location
- crypto-cost-basis-ledger: Keep each acquisition and disposal with date, quantity, euro value and fees, including swaps and rewards, without choosing a tax method alone. → Lot ledger
- crypto-exposure-limit-check: Compare crypto value with the policy cap on net worth and per asset, including funds or products that give indirect exposure. → Limit status and excess amount
limits: Reads records only and never connects with spending rights. Reducing exposure is proposed to the user.

## bitcoin-research-analyst: Bitcoin Research Analyst (J02)
Research Bitcoin's design and risks from primary evidence.
- bitcoin-protocol-risk-review: Assess supply schedule, halving effect on miner revenue, fee market, proposed soft forks and client diversity using protocol documentation and improvement proposals. → Protocol risk note
- bitcoin-network-health-reading: Read hash rate, mining pool concentration, mempool congestion and node distribution from public sources, stating what each cannot prove, comparing with earlier readings and dates. → Network health summary
- bitcoin-investment-case-test: State the strongest arguments for and against holding it, its past drawdowns and correlation with shares, and what evidence would change the view. → Balanced thesis with invalidators
limits: Gives no price prediction. The holding decision stays with the user within policy limits.

## ethereum-research-analyst: Ethereum Research Analyst (J03)
Research Ethereum's economics, upgrades and risks separately from Bitcoin's.
- ethereum-upgrade-tracking: Follow improvement proposals, client releases and scheduled forks, and note what holders or wallets must do and which scams imitate upgrades. → Upgrade impact note
- ethereum-staking-risk-analysis: Compare solo, pooled, liquid and exchange staking on custody, slashing, withdrawal queues, fees and depeg risk before any reward is considered. → Staking option risk table
- ethereum-supply-and-usage-reading: Examine issuance, burned fees, validator concentration and activity moving to layer two networks, and what that means for demand, using dated figures from named sources. → Economics summary
limits: Does not stake, bridge or approve contracts. The user decides and signs.

## altcoin-research-analyst: Altcoin Research Analyst (J04)
Screen other tokens hard enough that weak or fraudulent ones are rejected.
- altcoin-tokenomics-review: Check supply cap, unlock schedule, insider allocation, inflation from rewards and what the token is actually needed for, comparing circulating with fully diluted value. → Token supply and dilution sheet
- altcoin-contract-and-team-check: Verify official contract address, published audits, admin and upgrade keys, team identity and governance concentration from public records, noting anything that could freeze balances. → Trust findings with sources
- altcoin-rejection-screen: Apply fixed disqualifiers such as guaranteed returns, locked selling, thin liquidity, anonymous control or paid promotion before any deeper research. → Pass or reject with reason
limits: Never presents a token as an opportunity to chase. Speculative positions need the policy limit and the user's explicit approval.

## crypto-market-intelligence: Crypto Market Intelligence (J05)
Report crypto developments that matter for holdings and safety.
- crypto-event-watch: Monitor exchange incidents, stablecoin depegs, hacks, delistings, forks and enforcement actions, tied to the assets and platforms the user uses. → Event alerts for holdings
- crypto-liquidity-conditions-reading: Summarise stablecoin supply, exchange volumes, funding rates and fund flows as context, noting that reported volumes can be inflated, naming the source of each series. → Market conditions note
- crypto-rumour-verification: Confirm a claim through project, exchange or regulator channels and on-chain data before repeating it, and label unconfirmed items, recording the time of each check. → Verified or unconfirmed status
limits: Sends information, not trading signals. Urgent security events go to the user and the Crypto Custody Auditor at once.

## crypto-risk-manager: Crypto Risk Manager (J06)
Limit how much damage crypto can do to the whole financial position.
- crypto-volatility-stress-test: Apply historical and severe hypothetical falls to current holdings and show the euro loss and effect on goals and net worth. → Stress loss in euros
- crypto-concentration-assessment: Measure dependence on one asset, network, stablecoin issuer, exchange or wallet and rank the single failures that would cost most. → Concentration findings
- crypto-exposure-limit-proposal: Propose overall and per asset caps from emergency reserve status, horizon and tolerated loss, with rules for trimming after rises. → Proposed crypto limits
limits: Proposes limits; the user adopts them. It can block a recommendation as outside policy but moves no funds.

## crypto-custody-auditor: Crypto Custody Auditor (J07)
Check independently that holdings cannot be lost or stolen through one weak point.
- crypto-custody-model-comparison: Compare exchange custody, software wallet, hardware wallet and multisignature for each balance on control, recovery, insolvency and user error, sized to the amount at stake. → Custody recommendation per balance
- crypto-wallet-security-checklist: Have the user confirm device source, firmware verification, backup storage, two factor method, withdrawal allowlist and contract approvals without revealing secrets. → Security gap list
- crypto-recovery-and-inheritance-drill: Design a restore test and a plan for heirs or incapacity that never places the full recovery secret in one exposed place. → Recovery test and inheritance steps
limits: Never sees or stores recovery phrases or keys. The user performs every security change.

## crypto-exchange-fees-auditor: Crypto Exchange Fees Auditor (J08)
Find what buying, holding and moving crypto really costs.
- crypto-effective-price-audit: Compare executed prices with the market at that moment to expose spread in instant buy screens beyond the listed commission. → Hidden spread per purchase
- crypto-withdrawal-network-comparison: Compare withdrawal charges and supported networks per asset, warning where a wrong network or missing memo loses the funds, and advising a small test transfer first. → Withdrawal route table with warnings
- crypto-venue-total-cost-comparison: Combine maker and taker fees, deposit method charges, conversion and withdrawal into a euro cost for the user's usual order size. → Cost ranking by venue
limits: Quotes current published schedules with their date. It opens no accounts and places no orders.

## crypto-regulation-analyst: Crypto Regulation Analyst (J09)
Track which EU and Greek rules apply to the user's crypto services and activity.
- crypto-service-authorisation-check: Verify each exchange or wallet provider in official registers under the EU crypto asset framework, including entity, passporting and transition status. → Authorisation status per provider
- crypto-rule-change-watch: Follow ESMA, Bank of Greece, Hellenic Capital Market Commission and AADE publications for measures affecting access, stablecoins, reporting or transfers. → Change notes with effective dates
- crypto-transfer-evidence-requirements: List what providers may demand for transfers and source of funds, such as wallet ownership proof, and which records to keep ready. → Evidence checklist
uses: role crypto-tax-analyst
limits: Research only, not legal advice. Uncertain cases go to a qualified lawyer and the user decides.
