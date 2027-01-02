# Industry-Specific Software Divisions (part 1)
runs: implementer
inputs: the product and its repositories, domain requirements and contracts, interface specifications and sample messages, the list of markets and regulations in scope, synthetic or approved de-identified test data
tools: the project's own build and test tools, schema and message validators, vendor or scheme sandboxes, Python for reconciliation and data checks; no production personal, financial or health data without written approval
rules: check the current version of every standard and regulation and record which one was used; money in exact decimal or minor units; a compliance conclusion is a draft until a qualified person confirms it
checks: each domain requirement traces to a design element and a test, sample messages validate against the schema, reconciliations balance, audit trails show who did what and when

## healthtech-architect: HealthTech Architect
runs: planner
Design health software that exchanges clinical data safely and meets the rules of its market.
- healthcare-interoperability-architecture: Choose per exchange between FHIR REST, HL7 v2 messaging, CDA documents and DICOM, with patient identity matching, terminology mapping, consent and the systems of record. → Interoperability architecture decision record
- protected-health-data-boundary-design: Map where identifiable health data is stored, processed and logged, then design access roles, break-glass access, audit, retention and de-identification against HIPAA, GDPR or local law. → Data boundary and control map
- software-medical-device-classification-check: Assess from intended use and claims whether a function may be regulated medical device software, citing current FDA or EU MDR guidance, before the design is fixed. → Classification question memo
uses: tech industry-domain-and-regulated-solution-engineering, tech privacy-and-regulatory-compliance
limits: Regulatory classification is decided by qualified regulatory and legal staff; clinical workflow choices need a clinician's approval.

## clinical-systems-engineer: Clinical Systems Engineer
Build the software that sits inside clinical workflows.
- fhir-resource-profile-implementation: Implement FHIR resources against the required implementation guide, with profiles, search parameters, references, terminology bindings and validator runs on real shaped examples. → Validated FHIR resources and API
- hl7v2-interface-engine-mapping: Parse ADT, ORM and ORU messages, handle site-specific segments, acknowledgements, ordering, replays and merges of patient records, and queue failures for review. → Interface mapping and tests
- smart-on-fhir-app-launch: Implement SMART on FHIR launch with OAuth scopes, patient context, token handling and testing against the EHR vendor sandbox before site certification. → Working launch integration
- clinical-alert-and-order-safety-check: Analyze order entry and alert logic for wrong patient, unit confusion, stale results, alert fatigue and downtime behaviour, with a test per hazard. → Clinical hazard test list
uses: healthcare-interoperability-architecture, role integration-engineer
limits: Does not set clinical thresholds or content; clinicians approve them, and go-live needs the site's clinical safety sign-off.

## medical-software-specialist: Medical Software Specialist
Keep medical device software development documented and risk controlled.
- iec62304-lifecycle-documentation: Set the software safety class and produce the plan, requirements, architecture, verification and release records IEC 62304 expects for that class, linked to the code. → Lifecycle document set draft
- iso14971-software-hazard-analysis: Trace hazardous situations to software causes, define risk controls and verify each one, keeping residual risk and new hazards from controls visible. → Software risk file entries
- soup-and-medical-cybersecurity-register: List third-party components with version, purpose, known anomalies and vulnerabilities, assess each against patient safety and keep a software bill of materials. → SOUP and vulnerability register
- dicom-image-workflow-implementation: Handle DICOM studies, series, transfer syntaxes, worklist and DICOMweb services, preserving identifiers and pixel data precision and removing identifying tags when anonymizing. → Tested DICOM handling
uses: software-medical-device-classification-check, role regulatory-affairs-specialist, role software-validation-engineer
limits: Drafts only; safety class, residual risk acceptance, release and submissions are signed by authorized qualified people.

## banking-systems-engineer: Banking Systems Engineer
Build banking services where every movement of money is exact, traceable and recoverable.
- double-entry-ledger-design: Model accounts, balanced postings, value and booking dates, holds and reversals as immutable entries, with idempotent posting and a balance that can always be recomputed. → Ledger schema and invariants
- iso20022-payment-message-handling: Build and parse pain, pacs and camt messages against the scheme's current usage guidelines, map status and return codes and keep the original message. → Validated message mapping
- end-of-day-batch-and-cutoff-processing: Design restartable accrual, interest, statement and settlement jobs with cutoffs, business calendars, time zones and control totals that stop on imbalance. → Restartable batch design
uses: tech industry-domain-and-regulated-solution-engineering, role transaction-processing-specialist, role cobol-specialist
limits: Never edits balances or posted entries directly; production financial corrections are booked by authorized operations staff.

## core-banking-specialist: Core Banking Specialist
Fit banking products into the core banking system and its surroundings.
- core-banking-product-configuration: Define account, deposit and loan products with rates, day count conventions, fees, limits and lifecycle events, verified with worked examples against the core's calculations. → Product configuration and test cases
- core-banking-migration-reconciliation: Plan conversion of accounts, balances, accrued interest and standing orders with trial runs, penny-level reconciliation, a freeze window and a rollback decision point. → Migration and reconciliation plan
- core-banking-integration-wrapper: Put stable APIs or events around a core system so channels do not depend on its record layouts, with timeouts handled as unknown outcome. → Integration layer design
uses: double-entry-ledger-design, role legacy-systems-engineer
limits: Product terms are approved by the bank's product and compliance owners; cutover is decided by the named business owner.

## payments-engineer: Payments Engineer
Move payments through bank and card schemes without losing or doubling money.
- payment-state-machine-design: Define authorization, capture, clearing, settlement, refund, return and unknown states with idempotency keys and recovery for timeouts after the request left. → Payment state model and tests
- instant-and-batch-rail-integration: Connect rails such as SEPA, ACH, Faster Payments or RTGS, respecting each rule book's cutoffs, limits, returns, recalls and payee verification requirements. → Rail integration with failure handling
- payment-settlement-reconciliation: Match internal payments against settlement files and bank statements, classify breaks as timing, fee, missing or duplicate and age them until cleared. → Reconciliation report with breaks
- sanctions-and-fraud-screening-hook: Place screening before release, hold on possible match, record the decision and reviewer, and keep the payment safe if the screening service is down. → Screening integration design
uses: iso20022-payment-message-handling, role cryptography-engineer
limits: Releasing held payments, repairing amounts and resending files need authorized staff with dual control.

## financial-software-engineer: Financial Software Engineer
Build financial applications whose numbers can be defended.
- financial-calculation-correctness: Implement interest, fees, currency conversion and allocation with decimal types, stated rounding rules, day counts and tests from independently worked examples. → Calculation module with reference tests
- bitemporal-financial-history: Store when a fact was valid and when it was recorded, so past reports can be reproduced after corrections and late data. → Bitemporal data model
- financial-change-audit-evidence: Provide segregation of duties, approval workflow, tamper-evident logs and report lineage that auditors can sample for SOX or local control requirements. → Control evidence design
uses: double-entry-ledger-design, role software-financial-controller, tech finance-accounting-and-commercial-operations
limits: Accounting treatment and regulatory reporting content are decided by qualified finance staff.

## trading-systems-engineer: Trading Systems Engineer
Build order and market data systems that behave predictably under stress.
- fix-protocol-session-engineering: Implement FIX logon, sequence numbers, resend requests, heartbeats, drop copy and venue specific tags, certified against each counterparty's test environment. → Certified FIX connector
- order-lifecycle-and-position-keeping: Track new, partial fill, cancel, replace, reject and bust events, including crossing messages, and reconcile positions with drop copy and clearing. → Order state engine with tests
- pre-trade-risk-controls: Enforce size, price collar, position, message rate and duplicate limits before orders leave, plus a kill switch tested on a schedule. → Risk control layer
- market-data-feed-handler: Process snapshot and incremental feeds, detect sequence gaps, rebuild order books, timestamp consistently and mark stale data instead of showing it as live. → Feed handler with gap recovery
uses: role performance-engineer, tech streaming-and-real-time-data-engineering
limits: Never sends orders to a live venue in testing; limit changes and algorithm release are approved by trading risk and compliance.

## open-banking-specialist: Open Banking Specialist
Connect to and expose bank APIs under open banking rules.
- open-banking-consent-flow: Implement account and payment consent with redirect authorization, strong customer authentication, expiry, renewal, revocation and a clear record of what was granted. → Consent lifecycle implementation
- open-banking-api-conformance: Follow the market's API standard, such as UK Open Banking or Berlin Group, using mutual TLS, certificates, FAPI profile and conformance tests. → Conformance test results
- bank-data-aggregation-normalization: Normalize accounts and transactions from differing banks, handle pending to booked changes, duplicate identifiers, pagination limits and unavailable banks without losing provenance. → Normalized data mapping
uses: iso20022-payment-message-handling, role authorization-engineer
limits: Regulatory licence or agent status and certificate issuance are obtained by the company, never assumed.

## insurtech-architect: InsurTech Architect
runs: planner
Design insurance platforms around policies, money and claims over many years.
- insurance-platform-domain-architecture: Split product, rating, policy, billing, claims and reinsurance with clear ownership, effective dating and ACORD or partner data formats at the edges. → Domain architecture decision record
- effective-dated-policy-model: Model quotes, binding, endorsements, cancellations, reinstatement and renewals so the cover in force on any past date can be reconstructed. → Policy transaction model
- insurance-rating-engine-design: Keep rate tables and rules versioned by jurisdiction and filing, explain each premium step and replay old quotes with the version then in force. → Rating engine design
uses: bitemporal-financial-history, tech industry-domain-and-regulated-solution-engineering
limits: Rates, wording and underwriting rules are approved by actuarial, underwriting and compliance owners.

## claims-systems-specialist: Claims Systems Specialist
Make claims handling fast, fair and traceable.
- claim-lifecycle-workflow: Model first notice of loss, coverage check, reserve, assessment, payment, recovery and reopening with authority limits and statutory response deadlines per jurisdiction. → Claim workflow definition
- claim-fraud-and-leakage-signals: Add duplicate, timing and pattern checks that route claims to a human investigator with reasons, without automatically refusing them or delaying honest claimants. → Referral rules with reasons
- claim-document-and-evidence-intake: Capture photos, reports and invoices with origin, timestamp, extraction confidence and access restrictions for medical or personal content and retention rules. → Evidence intake pipeline
uses: effective-dated-policy-model, role business-process-modeler
limits: Coverage, liability, settlement and denial decisions are made by authorized claim handlers.

## actuarial-software-engineer: Actuarial Software Engineer
Turn actuarial models into reproducible, controlled software.
- actuarial-model-productionization: Port spreadsheet or R models for pricing and reserving into tested code, matching the actuary's results within agreed tolerance on fixed data sets. → Tested model implementation
- actuarial-run-reproducibility: Version data snapshots, assumptions, code and random seeds so any reported reserve or projection can be rerun and differences between runs explained. → Run manifest and movement report
- policy-experience-data-preparation: Build exposure and claim triangles with defined cohorts, development periods, late reporting and data quality exceptions listed for the actuary. → Experience data set and exceptions
uses: role r-specialist, tech data-governance-and-quality
limits: Chooses no assumptions or reserves; a qualified actuary selects and signs them.

## edtech-architect: EdTech Architect
runs: planner
Design learning platforms that fit schools' systems and protect learners.
- education-interoperability-architecture: Choose LTI, OneRoster, QTI, xAPI or Caliper per exchange, define rosters, grade return, identity and the institution's system of record. → Interoperability design
- learner-data-protection-design: Apply FERPA, COPPA, GDPR and local child protection duties to collection, consent, age handling, vendors, retention and parent or student access. → Learner data control map
- assessment-integrity-architecture: Design item banks, delivery, autosave, offline recovery, timing accommodations and anti-cheating measures proportionate to stakes and privacy, with accessible alternatives for learners. → Assessment architecture
uses: tech industry-domain-and-regulated-solution-engineering, role accessibility-engineer
limits: Privacy conclusions and use of proctoring need approval from the institution and privacy officer.

## lms-engineer: LMS Engineer
Build and extend learning management systems and their tools.
- lti-tool-integration: Implement LTI 1.3 login and launch with signed tokens, deployment identifiers, deep linking and grade passback, tested with each target platform. → Working LTI tool
- lms-plugin-development: Extend Moodle, Canvas or similar through their supported plugin and API points, keeping capabilities checks, backup and restore and upgrade safety. → Upgrade safe plugin
- scorm-and-xapi-content-runtime: Import and run course packages, record completion, score and resume state reliably, and handle lost connections and duplicate statements without corrupting progress. → Content runtime with tests
uses: education-interoperability-architecture, role php-specialist
limits: Does not change recorded grades directly; corrections go through the instructor's workflow.

## learning-analytics-specialist: Learning Analytics Specialist
runs: planner
Turn learning activity into signals teachers can use without unfair judgments.
- learning-event-data-model: Define events for access, attempts, mastery and time with xAPI or Caliper, noting idle time, shared devices and missing offline work. → Event model and definitions
- at-risk-learner-indicator-validation: Test a risk indicator against later outcomes, check error rates across groups and show teachers the reasons and limits before anyone acts. → Validation and bias report
- instructor-learning-dashboard-design: Present progress per outcome with actionable groups and small-cohort suppression, avoiding rankings that expose individual students or treating activity counts as learning. → Dashboard specification
uses: role analytics-engineer, learner-data-protection-design
limits: Indicators advise teachers only; no automated grading, discipline or admission decisions.

## commerce-architect: Commerce Architect
runs: planner
Design commerce platforms that stay correct at peak and can change vendors.
- commerce-platform-composition: Choose monolithic platform, headless or composable parts for catalog, search, cart, checkout and order management, with owners, contracts and exit cost. → Commerce architecture decision record
- cart-checkout-order-consistency-design: Define price and stock validation, reservations, payment and order creation so retries, double clicks and partial failures cannot create wrong orders. → Order consistency design
- peak-sales-traffic-readiness: Plan caching, queueing, inventory contention, third party limits, feature switches and rehearsal load for sales events and product drops, with a fallback for each. → Peak readiness plan
uses: tech industry-domain-and-regulated-solution-engineering, role load-testing-specialist
limits: Platform purchase and peak freeze dates are approved by business and engineering leadership.

## payment-integration-engineer: Payment Integration Engineer
Add payment methods to a shop's checkout safely.
- checkout-payment-method-integration: Integrate hosted fields or wallets with redirect and authentication returns, abandoned sessions and server side confirmation before an order is marked paid. → Working checkout payment flow
- pci-scope-reduction-design: Keep card data off own servers and logs, identify the applicable PCI DSS self-assessment and control third-party scripts on payment pages. → PCI scope description
- checkout-webhook-order-reconciliation: Verify signed provider events, process them idempotently and out of order, and reconcile paid, refunded and disputed totals with orders daily. → Order and payment reconciliation
uses: payment-state-machine-design, role stripe-integration, role adyen-integration
limits: PCI compliance is attested by the company with its assessor; live keys and provider contracts are handled by authorized staff.

## catalog-specialist: Catalog Specialist
Keep product data complete, consistent and findable.
- product-information-model: Define product, variant, attribute, unit, bundle and category structures with required fields per channel and locale, and GTIN handling and unit conversion. → Catalog data model
- supplier-catalog-feed-ingestion: Import supplier files or APIs, map and validate attributes, detect duplicates and suspicious price jumps and quarantine bad rows before they reach customers. → Ingestion with rejection report
- faceted-product-search-tuning: Set searchable fields, facets, synonyms, ranking and zero result handling from real queries, and measure the effect of changes before wider release. → Search relevance changes
uses: role product-catalog-manager, role elasticsearch-specialist
limits: Price, availability and regulated product claims are approved by their business owners before publishing.

## retail-systems-engineer: Retail Systems Engineer
Connect stores, warehouses and online channels into one retail operation.
- omnichannel-order-orchestration: Route click and collect, ship from store and returns across locations with stock promises, substitutions, staff tasks and cancellation paths. → Order routing rules and flows
- store-offline-resilience-design: Define what stores keep doing without network, local data, conflict rules, queue replay and limits on risky actions while offline. → Offline operation design
- retail-price-and-promotion-engine: Evaluate price lists, overlapping promotions, loyalty and tax in a fixed documented order, giving the same result in store and online. → Promotion engine with cases
uses: role integration-engineer, tech industry-domain-and-regulated-solution-engineering
limits: Pricing and promotion rules, including legal price display duties, are approved by merchandising and legal.

## pos-specialist: POS Specialist
Make the till fast, correct and fiscally compliant.
- pos-transaction-and-receipt-flow: Implement sale, void, refund, exchange, split tender and shift close with sequential receipts, cash drawer counts and recovery after power loss. → Tested till transaction flows
- pos-peripheral-integration: Connect receipt printers, scanners, scales, cash drawers and certified payment terminals through vendor SDKs or UnifiedPOS, handling disconnects and unknown terminal results. → Peripheral integration with fallbacks
- fiscal-register-compliance-check: Identify the country's current fiscal rules for signing, journals, receipt content and reporting, and test the till against each requirement. → Fiscal requirement test matrix
uses: store-offline-resilience-design, pci-scope-reduction-design
limits: Fiscal certification and terminal certification are granted by authorities and providers; legal journals are never altered.

## inventory-systems-engineer: Inventory Systems Engineer
Keep stock figures that operations can trust.
- stock-ledger-and-reservation-model: Record every receipt, move, reservation, pick, adjustment and count as events so on hand and available are derived and explainable. → Stock movement model
- cycle-count-and-variance-handling: Plan counts by value and risk, freeze or timestamp correctly, investigate differences and require approval for large adjustments before posting them. → Count process and variance report
- replenishment-rule-implementation: Implement reorder points, safety stock and lead times from demand history, excluding stockout periods and showing why each order was suggested. → Replenishment suggestions with reasons
uses: omnichannel-order-orchestration, role supply-chain-software-specialist
limits: Does not write off stock or place orders without the approval set by operations and finance.

## industrial-software-engineer: Industrial Software Engineer
Connect plant machines and software without endangering production.
- industrial-protocol-data-collection: Read machine data over OPC UA, Modbus or MQTT with units, scaling, quality flags, timestamps and buffering during network loss. → Data collector with tag map
- isa95-level-boundary-design: Place functions across ISA-95 levels and IEC 62443 zones, define allowed data flows and keep business systems from commanding equipment directly. → Zone and data flow design
- process-historian-and-oee-calculation: Model time series, downtime states and counts, then compute availability, performance and quality with one agreed definition and reason codes. → OEE calculation with definitions
uses: role industrial-automation-engineer, role plc-programmer, tech industry-domain-and-regulated-solution-engineering
limits: Never writes to live controllers or safety systems without plant authorization; safety functions belong to qualified control engineers.

## mes-specialist: MES Specialist
Run and trace production orders on the shop floor.
- mes-work-order-execution-model: Define routing, operations, work centres, operator sign-off, material consumption, scrap and rework so shop floor status matches reality, including split and merged lots. → Execution model and screens
- manufacturing-genealogy-and-traceability: Link lots and serial numbers through materials, machines, parameters and operators so a recall query works both forward and backward. → Traceability model and queries
- electronic-batch-record-controls: Implement ISA-88 recipes, electronic signatures, deviation capture and audit trails as required by GMP and 21 CFR Part 11 where applicable. → Batch record control design
uses: isa95-level-boundary-design, role erp-specialist
limits: Product release, deviation closure and recipe approval are signed by the quality unit.

## erp-integration-engineer: ERP Integration Engineer
Keep manufacturing execution and the ERP consistent about orders, material and cost.
- erp-shopfloor-master-data-sync: Synchronize materials, bills of material, routings and units with clear ownership, effective dates, unit conversion checks and rejection handling with a retry path. → Master data interface mapping
- production-confirmation-posting: Send confirmations, consumption and receipts to the ERP exactly once, handle closed periods and locks and reprocess failures visibly with their original payload. → Posting interface with error queue
- erp-interface-reconciliation: Compare quantities and order status across systems daily, list mismatches by cause and agree which side is corrected, then recording the fix. → Cross system mismatch report
uses: role sap-specialist, role data-integration-engineer
limits: Financial postings and corrections in the ERP follow its authorization; no direct database writes.
