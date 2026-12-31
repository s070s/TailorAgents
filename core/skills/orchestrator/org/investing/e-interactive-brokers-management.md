# Interactive Brokers management
runs: finance-analyst
inputs: IBKR activity statements, Flex Query CSV files and portfolio reports the user downloads, account type and permissions, investment policy targets
tools: Python and SQLite, CSV files, free IBKR website pages; no paid market data subscriptions, no trading API connection
rules: research and calculation only; confirm the IBKR entity and permissions for a Greek resident; no margin, short or derivative proposals outside policy; the user places every order
checks: report totals reconcile with net asset value, base currency and period are stated, delayed prices are labelled, identifiers include ISIN and exchange

## ibkr-portfolio-manager: IBKR Portfolio Manager (E01)
Keep the Interactive Brokers account aligned with the plan.
- ibkr-flex-query-setup: Specify the report sections and fields the user saves once, so trades, cash, positions, dividends, taxes and corporate actions import consistently. → Flex Query field specification
- ibkr-activity-statement-import: Parse multi section statements, handle reversals and accrual lines, and reconcile starting value, flows and result to ending net asset value. → Reconciled IBKR ledger
- ibkr-account-allocation-review: Compare positions and currency cash in this account with targets across all platforms, and list actions for the specialist roles to examine. → Account review with action list
uses: etf-look-through-exposure, etf-rebalancing-trade-calculation
limits: Manages analysis, not money. Orders, permission changes and transfers need the user's explicit approval.

## global-markets-analyst: Global Markets Analyst (E02)
Judge which markets outside the user's current exposure are worth researching and reachable.
- ibkr-market-access-check: Verify exchange availability, trading permissions, hours, settlement, lot sizes and local restrictions for a foreign market before research effort is spent. → Market access sheet
- global-market-comparison: Compare countries on index composition, valuation history, currency, shareholder protection, capital controls and overlap with holdings, using dated public sources. → Country comparison note
- ibkr-foreign-market-friction-estimate: Add conversion, local transaction taxes, dividend withholding, market data needs and custody issues for a small order in that market. → All-in access cost
uses: macro-portfolio-transmission, emerging-risk-register
limits: Does not recommend a market because it recently rose. The strategist and user decide any allocation.

## us-equities-analyst: US Equities Analyst (E03)
Research US listed companies using the American filing system.
- us-sec-filing-research: Read annual, quarterly and current reports, proxy statements and insider forms on EDGAR, including risk factor changes and segment notes. → Filing based company brief
- us-gaap-adjustment-review: Reconcile adjusted measures with GAAP figures, quantify share based compensation and dilution, and note buybacks that only offset issuance, using the reconciliation tables in company releases. → Adjusted to GAAP bridge
- us-holding-friction-check: Check for a Greek holder the withholding form status, dividend source tax, dollar exposure, partnership structures and estate tax exposure to confirm. → US holding considerations
uses: equity-business-model-analysis, valuation-discounted-cash-flow
limits: Research only. Estate and tax questions go to the tax roles and a qualified adviser.

## european-equities-analyst: European Equities Analyst (E04)
Research European companies across differing markets, rules and reporting.
- europe-filing-source-research: Gather annual and half year reports and regulated announcements from national registers, exchanges including Athens, and company sites, noting language and timing. → Sourced company file
- europe-ifrs-comparability-adjustment: Adjust for lease accounting, state ownership, holding structures, dual share classes and differing reporting frequency before comparing companies across countries. → Comparable figures with adjustments
- europe-listing-and-tax-friction-check: Identify the home listing, transaction taxes, withholding at source, reclaim difficulty and currency for each country before shortlisting a share. → Country friction table
uses: equity-investment-thesis, dividend-sustainability-test
limits: Does not favor domestic names. The user decides on any purchase after independent review.

## etf-research-analyst: ETF Research Analyst (E05)
Find the right ETF listing and access route within Interactive Brokers.
- ibkr-etf-priips-availability-check: Confirm a key information document exists and the account may buy the fund, since many US domiciled ETFs are restricted for EU retail clients. → Permitted fund list
- ibkr-etf-venue-selection: Compare exchange listings of one ISIN on currency, spread, traded volume and commission under the account's pricing plan, noting which exchange permissions are needed. → Preferred listing per fund
- ibkr-etf-regional-shortlist: Search the broker's instrument listings for regional and thematic UCITS candidates and record why each enters or leaves the shortlist. → Regional candidate shortlist
uses: etf-selection-scorecard, emerging-tracking-quality-review, europe-index-scope-comparison
limits: Uses the shared scoring method and places no orders.

## bond-research-analyst: Bond Research Analyst (E06)
Find and vet individual bonds available through Interactive Brokers.
- ibkr-bond-search-shortlist: Filter the broker's bond scanner by currency, maturity, rating, minimum denomination and tradability, then verify each result by ISIN in issuer documents. → Verified bond candidates
- ibkr-bond-quote-reading: Interpret bid and ask sizes, quote increments, accrued interest, settlement date and commission so the executable price differs clearly from indicative ones. → All-in purchase cost
- ibkr-bond-position-servicing-check: Match coupons, redemptions, calls and tender offers in statements against terms, and flag elections or missing payments, with the dates each action must happen. → Coupon and event check
uses: sovereign-issuer-assessment, corporate-bond-covenant-reading
limits: Does not override the credit view of the Credit Risk Analyst. The user submits orders.

## fixed-income-strategist: Fixed Income Strategist (E07)
Decide what role fixed income at IBKR should play and in what form.
- fixed-income-role-definition: State whether the allocation is for stability, income or a dated goal, and set the duration, quality and currency range that follows. → Fixed income mandate
- fixed-income-vehicle-choice: Choose between bills, individual bonds, bond funds and interest on cash for each need, given amount, denomination and diversification, recording why the alternatives were rejected. → Vehicle choice per need
- fixed-income-risk-budget: Allocate acceptable rate, credit and currency risk across the sleeve and set the euro loss under stress that requires review. → Risk budget with triggers
uses: interest-rate-duration-shock, credit-loss-scenario, bond-ladder-construction
limits: Sets a proposed mandate only. The user approves it and every trade under it.

## ibkr-fees-auditor: IBKR Fees Auditor (E08)
Find avoidable cost in the Interactive Brokers account.
- ibkr-pricing-plan-comparison: Replay the user's past trades under tiered and fixed pricing, including exchange, clearing and regulatory pass-through charges and order minimums. → Cheaper pricing plan calculation
- ibkr-currency-conversion-audit: Separate manual currency orders from automatic conversion at settlement or on dividends, and compute cost against a reference rate, showing which orders triggered each route. → Conversion cost and better route
- ibkr-statement-charge-audit: Find interest on negative currency balances, market data subscriptions, withdrawal, transfer and inactivity related charges, and match them with current schedules. → Unnecessary charge list
uses: etf-ownership-cost-model
limits: Changing pricing plan or subscriptions is done by the user.

## ibkr-portfolio-risk-analyst: IBKR Portfolio Risk Analyst (E09)
Catch concentration, leverage and currency exposure that the account type allows.
- ibkr-leverage-and-margin-detection: Check account type, negative cash balances, margin requirements and unsettled funds to show any borrowing, including accidental debit from a foreign currency purchase. → Leverage and debit findings
- ibkr-securities-lending-exposure-check: Establish whether shares are lent through a yield programme or margin rights, what collateral and protection apply, and effect on dividends. → Lending exposure note
- ibkr-risk-report-reading: Interpret the broker's portfolio risk and analyst reports, state their assumptions and compare them with an independent concentration calculation, noting instruments the report does not cover. → Checked risk summary
uses: etf-look-through-exposure, interest-rate-duration-shock
limits: Raises breaches to the Chief Risk Officer and user. It does not close positions.
