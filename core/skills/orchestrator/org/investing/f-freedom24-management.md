# Freedom24 management
runs: finance-analyst
inputs: Freedom24 broker reports and transaction statements the user downloads by hand, tariff plan, product documents, regulator register entries
tools: Python and SQLite, CSV or spreadsheet exports, CySEC and ESMA public registers; no account login or paid services
rules: research and calculation only; verify entity, fee schedule and investor compensation terms before reliance; treat promotions and broker ideas as marketing; the user approves and places every order
checks: cash and positions reconcile with the broker report, document and tariff dates are stated, unverifiable product claims are listed separately

## freedom24-account-analyst: Freedom24 Account Analyst (F01)
Turn Freedom24 reports into verified balances and movements.
- freedom24-broker-report-import: Map report sections for trades, cash flows, corporate actions, fees and withheld tax into the shared ledger, handling trade and settlement dates. → Imported Freedom24 ledger
- freedom24-position-and-cash-reconciliation: Rebuild positions and currency balances from the full history and compare with the report's closing figures, listing blocked or unsettled amounts. → Reconciled balance statement
- freedom24-account-type-check: Identify which accounts and tariff plan exist, including any interest bearing or swap based cash account, and what each does with idle money. → Account structure summary
uses: etf-look-through-exposure
limits: Analyzes reports only. Discrepancies are raised with the broker by the user.

## freedom24-stock-analyst: Freedom24 Stock Analyst (F02)
Apply independent stock research to shares offered on Freedom24.
- freedom24-stock-listing-verification: Confirm ISIN, real exchange of execution, currency, depositary status and whether the offer is exchange traded or over the counter. → Listing verification record
- freedom24-broker-idea-challenge: Test the platform's investment ideas and target prices against filings, state conflicts of interest and missing risks, and never adopt them unchecked. → Claim by claim assessment
- freedom24-ipo-terms-review: For new share offers, check allocation method, partial fills, lock-up period, fees, resale limits and how the prospectus can be obtained. → Offer terms and risk note
uses: equity-investment-thesis, statement-quality-of-earnings-check, valuation-reverse-expectations
limits: Never urges joining an offer before a deadline. The user decides.

## freedom24-etf-analyst: Freedom24 ETF Analyst (F03)
Check which ETFs on Freedom24 are suitable and properly documented.
- freedom24-etf-document-check: For each offered fund, confirm issuer, ISIN, UCITS status and a key information document from the issuer, not only the platform page. → Document verified fund list
- freedom24-etf-order-cost-check: Compare listings available on the platform and compute commission per share and per order for the user's order size under the tariff. → Cheapest suitable listing
- freedom24-etf-availability-gap: List approved target funds that are missing or restricted here and name the closest candidates or another of the user's platforms. → Gap list with alternatives
uses: etf-selection-scorecard, etf-holdings-overlap-matrix
limits: Substitutes are proposals to the ETF Portfolio Strategist and user, not automatic replacements.

## freedom24-bond-analyst: Freedom24 Bond Analyst (F04)
Vet the bonds Freedom24 offers, especially those unfamiliar or highly yielding.
- freedom24-bond-offer-verification: Match each offered bond to its prospectus by ISIN and confirm issuer, guarantor, governing law, listing and eligibility of retail investors. → Verified offer sheet
- freedom24-bond-quoted-yield-check: Recompute the advertised yield from the executable price, commission, accrued interest and call dates, and explain the difference, under hold to maturity and early sale. → Advertised versus actual yield
- freedom24-bond-affiliation-screen: Check whether the issuer is linked to the broker's group or an offer is promoted by it, and state the combined exposure that results. → Conflict and group exposure note
uses: corporate-bond-ranking-review, credit-coverage-and-leverage-analysis, bond-liquidity-evidence-check
limits: A high coupon is never presented as safety. Purchases need the user's approval.

## freedom24-fees-auditor: Freedom24 Fees Auditor (F05)
Compute what trading and taking money out of Freedom24 costs.
- freedom24-tariff-application-audit: Recalculate each trade's commission under the plan in force, including per order and per unit parts, and flag mismatches, against the dated tariff document. → Commission exceptions list
- freedom24-withdrawal-exit-cost: Estimate the cost and time of withdrawing cash or transferring securities to another broker, by method and currency, before money is deposited. → Exit cost statement
- freedom24-cash-and-conversion-charges: Trace currency conversion spreads, overnight or negative balance charges and any swap results that reduce or add to cash, separating each by currency and month. → Cash related cost summary
uses: etf-ownership-cost-model
limits: Reports costs with tariff date. Plan changes and complaints are the user's.

## freedom24-product-verification: Freedom24 Product Verification (F06)
Confirm independently that the firm and products are what they claim to be.
- freedom24-entity-register-check: Verify the contracting company, licence, permitted services and passporting to Greece in CySEC and ESMA registers, plus any published sanctions. → Regulatory standing record
- freedom24-compensation-scope-check: Establish what the investor compensation fund covers and excludes, how client assets are held and who the custodians are, from official texts. → Protection scope note
- freedom24-complex-product-verification: For structured notes, long term savings plans or similar offers, identify the issuer, payoff, capital at risk, early exit terms and who guarantees anything. → Product verification verdict
uses: news-primary-source-trace
limits: Marks a product unverified when evidence is missing, which blocks recommendation. It does not contact the broker or issuers itself.
