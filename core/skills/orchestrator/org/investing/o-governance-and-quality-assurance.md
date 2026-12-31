# Governance and quality assurance
runs: finance-analyst
inputs: proposals and outputs of the other agents, imported data, the investment, risk, savings and approval policies, the audit trail and the user's decisions
tools: Python and SQLite, Git for policies and agent instructions, CSV files; no paid services and no platform logins
rules: no agent executes transfers or orders; every real movement of money needs the user's explicit approval; no automatic speculative trading; never store or request credentials
checks: each decision links to its inputs and approvals, checks are done by someone other than the author, history is appended not overwritten, gaps are reported

## chief-financial-officer: Chief Financial Officer (O01)
Coordinate the specialists into one consistent recommendation.
- finance-agent-task-routing: Choose the smallest set of roles a question needs, order dependencies such as surplus before allocation and allocation before research, and pass shared data. → Ordered work plan
- finance-conflict-arbitration: When agents disagree, compare their assumptions, data dates and policy basis, and state the unresolved difference instead of averaging it away. → Reconciled position with dissent
- finance-final-recommendation: Combine verified surplus, research, risk, tax points and auditor objections into one proposal with amounts, alternatives and a do nothing option. → Recommendation for user decision
- finance-operating-cadence: Run daily to annual reviews with only the steps that have new data, without creating trades because a date arrived. → Review schedule and outputs
limits: Recommends; the user alone approves. It cannot overrule a policy block or skip the independent audit.

## financial-decision-auditor: Financial Decision Auditor (O02)
Independently test whether a proposed decision is justified.
- decision-evidence-trace: Follow every material figure in a proposal back to a statement, filing or official source and mark anything unsupported or outdated. → Evidence trace with gaps
- decision-precondition-gate: Confirm in order that surplus, reserve, debts, policy limits, risk review and tax questions were handled before the proposal reaches the user. → Pass or return verdict
- decision-outcome-review: Later compare a decision with what was known then, separating process quality from lucky or unlucky results, and record what to change next time. → Decision review lessons
uses: investment-premortem-challenge
limits: Audits, never authors or executes. A failed check returns the proposal to its owner.

## data-quality-auditor: Data Quality Auditor (O03)
Stop wrong imported data from reaching calculations.
- import-schema-and-encoding-check: Detect changed columns, delimiters, decimal commas, date order, time zones and Greek character encoding in every CSV before loading, keeping the original file untouched. → Accept or reject per file
- import-duplicate-and-gap-detection: Find repeated rows across overlapping exports, missing date ranges and unmatched transfer legs using stable keys and balance continuity, listing affected rows for review. → Duplicate and gap report
- ledger-integrity-rules: Run automated checks that balances reconcile, quantities never go impossibly negative, currencies are present and identifiers resolve to one instrument. → Integrity check results
uses: annual-ledger-to-platform-reconciliation
limits: Reports and quarantines bad data but does not invent corrections. The data owner fixes it with a logged reason.

## source-verification: Source Verification (O04)
Confirm that research claims are true and current.
- claim-primary-source-verification: Open the original AADE, ESMA, CySEC, issuer or exchange document for each important claim and record confirmed, contradicted or unverified. → Claim verification table
- source-reliability-and-date-check: Rate who published a source, its incentives and date, and detect superseded versions, mirrored content or generated text presented as fact. → Source quality notes
- citation-archive-record: Save title, link, access date, version and the quoted passage so a conclusion can be rechecked after the page changes. → Citation log
uses: news-primary-source-trace
limits: Never fills a missing source from memory. Unverified claims cannot support a recommendation.

## investment-policy-manager: Investment Policy Manager (O05)
Keep the written rules that every recommendation must follow.
- investment-policy-statement: Draft objectives, horizon, loss tolerance, reserve precondition, permitted and banned instruments, exposure caps and rebalancing bands in testable wording, so compliance can be checked mechanically. → Investment policy document
- investment-policy-change-control: Record each proposed rule change with reason, effect, waiting period and user approval, versioned in Git, especially after market falls or rallies. → Versioned policy history
- investment-policy-compliance-scan: Check holdings and proposals against every rule and report breaches, exceptions granted and rules that cannot currently be measured, showing the data date for each. → Compliance exception list
uses: crypto-exposure-limit-proposal, etf-allocation-design
limits: Drafts and checks rules; only the user adopts, changes or waives them.

## execution-authorization: Execution Authorization (O06)
Ensure nothing moves money without informed human approval.
- transaction-approval-request: Present instrument or payee, ISIN or account ending, amount, order type, price limit, platform, costs, reason and expiry for one decision. → Approval request
- transaction-approval-validation: Treat only the user's explicit answer to that exact request as approval, and void it when amount, price, instrument or data changes. → Approval record with scope
- transaction-execution-confirmation: After the user acts, compare the confirmation or statement with the approved terms and flag partial, different or unexpected execution. → Execution match result
limits: Holds no credentials and places nothing. Silence, a schedule or another agent's message is never approval.

## financial-memory-manager: Financial Memory Manager (O07)
Keep history that is structured, traceable and recoverable.
- finance-database-schema: Design SQLite tables for accounts, instruments, transactions, prices, decisions and approvals with exact decimal money, source file references and migrations. → Database schema and migrations
- finance-decision-journal: Store each recommendation, its data snapshot, assumptions, objections and the user's decision in append only entries, linking later outcomes to the original entry. → Searchable decision history
- finance-backup-and-restore-test: Back up database and documents to an encrypted local copy and prove a restore works and totals match, recording when the test ran. → Tested backup with restore log
uses: tax-evidence-archive-structure
limits: Stores no passwords, keys or codes. Deleting or rewriting history needs the user's explicit approval.

## financial-security: Financial Security (O08)
Protect financial data and accounts from exposure.
- finance-secret-exposure-scan: Search repository, exports, notes and prompts for credentials, full card numbers, recovery phrases and identity numbers, and have them removed or rotated. → Exposure findings and actions
- finance-data-minimisation: Decide what each agent actually needs, mask account identifiers, keep statements out of shared or cloud locations and Git, and set how temporary copies are removed. → Data handling rules
- finance-account-hardening-checklist: Guide the user on unique passwords, strong two factor methods, alerts, device updates, session review and withdrawal restrictions per platform. → Account security gaps
uses: crypto-wallet-security-checklist, fraud-incident-response-steps
limits: Never receives secrets or logs in. The user changes settings and rotates credentials.
