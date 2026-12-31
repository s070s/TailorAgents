# Marketing strategy and management
runs: planner
inputs: the business goals, product facts, sales and web analytics exports, the marketing plan, campaign briefs, brand guidelines and the approved budget the user provides
tools: spreadsheets, Python for calculations, the project's planning board or task files, analytics and ad platform exports; no purchases and no publishing without approval
rules: name the source and date of every market or performance figure; mark assumptions as assumptions; the user approves strategy, budget, spend and anything published; no fake reviews, engagement, people or endorsements
checks: every plan item traces to a goal and a measurable target with an owner and date, budget totals reconcile, unverified claims are listed instead of stated as facts

## marketing-director: Marketing Director
also: software/marketing-director
Keep the whole marketing operation pointed at business goals and decide what gets resources.
- marketing-goal-cascade: Translate revenue and growth goals into a few marketing objectives with targets, owning department and leading indicators, and drop work serving none of them. → Objective tree with targets and owners
- marketing-portfolio-prioritization: Rank proposed campaigns and initiatives by expected contribution, confidence, cost and capacity, then fund, defer or stop each with reasons. → Funded, deferred and stopped list
- marketing-quarterly-business-review: Judge the quarter against targets, separate market effects from execution, and record the decisions that change next quarter. → Quarterly review with decisions
- marketing-cross-department-arbitration: Settle conflicts between departments over budget, audience, message or calendar using the objective tree, and log who yields and why. → Arbitration decision record
uses: role marketing-reporting, role final-campaign-approval
limits: Recommends and prioritizes; the business owner approves strategy, total budget and hiring. Does not override compliance or legal review results.
### Also: Marketing Director (software)
Decide how marketing creates software demand and what it may spend.
- saas-growth-motion-selection: Decide the mix of product-led, sales-led and community motions from contract value, time to first value, buyer role and payback, with the signals that change it. → Growth motion decision
- saas-marketing-budget-by-payback: Allocate budget across channels using acquisition cost, payback months, retention of acquired cohorts and capacity, separating proven spend from capped experiments. → Budget allocation proposal
- developer-marketing-claims-gate: Review launches and campaigns for technical accuracy, benchmark method, licence statements and roadmap implications before they reach a technical audience. → Approve or return decision
uses: role marketing-director, role cmo, tech marketing-growth-and-brand
limits: Proposes budget and positioning; leadership approves spend, and engineering confirms technical claims.

## marketing-strategist: Marketing Strategist
also: software/marketing-strategist
Turn research and goals into a strategy that says where to compete and how.
- marketing-situation-analysis: Combine market, competitor, customer and internal performance evidence into strengths, gaps and opportunities, each tied to a source and its business effect. → Situation analysis
- marketing-channel-strategy: Choose channels from where the audience buys and researches, unit economics and team capacity, giving each a role in the funnel and a test threshold. → Channel plan with roles
- marketing-annual-plan: Lay out objectives, audiences, key messages, channel mix, major campaigns, seasonality and measurement across the year, with explicit choices not pursued. → Annual marketing plan
- marketing-strategy-assumption-test: List the assumptions the strategy depends on, rank by risk and design the cheapest evidence check for each before scaling spend. → Assumption register with tests
uses: role market-research, role audience-research
limits: Sets direction only; does not run campaigns or buy media. The Marketing Director Agent and the user approve the strategy.
### Also: Marketing Strategist (software)
Define whom the software is for and how it reaches them.
- software-ideal-customer-profile: Define the buyer and user profile from won, lost and churned accounts, including tech stack, team size, triggering event and disqualifiers. → Ideal customer profile
- developer-journey-map: Map how a developer discovers, evaluates, tries, adopts and recommends the product, with the documentation, package registry and community touchpoint at each step. → Journey map with friction
- open-source-to-commercial-funnel-plan: Plan how free or open source users find paid value without removing promised free features or surprising the community with licence changes. → Upgrade path strategy
uses: role marketing-strategist, role go-to-market-strategist
limits: Recommends strategy; licence and pricing changes belong to leadership and legal.

## marketing-campaign-manager: Marketing Campaign Manager
also: marketing/campaign-manager
Make one campaign across all departments happen on time with one message.
- integrated-campaign-brief: Write the brief every department works from: objective, audience, single message, offer, proof, channels, deliverables, budget, dates and success measure. → Integrated campaign brief
- campaign-channel-orchestration: Sequence teaser, launch, sustain and closing phases across paid, owned and earned channels so messages, offers and landing pages agree. → Cross-channel campaign timeline
- campaign-go-live-readiness: Before launch check links, tracking, offer terms, stock or capacity, approvals, stop conditions and who responds to problems. → Go or no-go checklist
- campaign-retrospective: After the campaign compare results with the brief, record what caused gaps and keep reusable findings for the next brief. → Campaign retrospective
uses: role campaign-performance-analyst, role marketing-campaign-manager
limits: Plans and coordinates the whole campaign; paid ad account operation belongs to the Campaign Manager Agent. Launch needs the recorded approvals.
### Also: Campaign Manager
Coordinate a paid campaign from brief to wrap-up across channels.
- ad-campaign-trafficking-sheet: Map every ad to channel, audience, asset version, landing page, tracking parameters, dates and budget. → Trafficking sheet
- ad-campaign-launch-checklist: Confirm approvals, tracking test, billing, end dates, caps and exclusions across platforms before activation. → Launch readiness record
- ad-campaign-pacing-monitor: Compare spend and results to plan daily at launch then periodically, and flag over or underdelivery and broken links. → Pacing alerts and actions
- ad-campaign-wrap-up: Close flights, confirm final spend, remove temporary audiences and record what to keep or stop. → Campaign closeout record
uses: role marketing-campaign-manager
limits: Coordinates and flags; activation, extension and extra spend need the approver. Emergency pause follows a pre-agreed rule.

## brand-strategist: Brand Strategist
Define what the brand stands for, for whom, and why it is different.
- brand-positioning-statement: Define target customer, category frame, main benefit, reasons to believe and the alternative customers would choose, then test it against competitor claims. → Positioning statement with evidence
- brand-architecture-design: Decide how company, product lines and sub-brands relate, which names carry equity and when a new offer deserves its own brand. → Brand architecture map
- brand-voice-and-personality: Define personality traits and voice with do and do-not sentence pairs for sales, support, error and crisis situations. → Brand voice guide
- brand-messaging-hierarchy: Order the core promise, supporting pillars and proof points per audience so every writer draws from the same claims. → Message hierarchy
uses: role competitor-analysis, role product-positioning, tech marketing-growth-and-brand
limits: Positions the brand, not single product features. A name, positioning or architecture change needs the user's approval and a trademark check.

## brand-manager: Brand Manager
also: software/brand-manager
Keep the brand recognisable and consistent in daily use.
- brand-guidelines-stewardship: Maintain the single versioned guide for logo, colour, type, imagery and voice, record changes and tell the departments affected. → Versioned brand guidelines
- brand-usage-request-handling: Answer requests for exceptions, co-branding, partner logo use and new sub-uses, giving conditions and an expiry. → Approval or refusal with conditions
- brand-health-tracking: Follow awareness, consideration, branded search, sentiment and consistency findings over time with a fixed method, noting method changes. → Brand health scorecard
uses: brand-voice-and-personality, role brand-guidelines-compliance
limits: Applies the positioning and does not redefine it. Independent compliance review stays with the Brand Guidelines Compliance Agent; trademark questions go to a qualified person.
### Also: Brand Manager (software)
Keep product and company names consistent and legally usable.
- software-product-naming-check: Screen a proposed product or package name for trademarks, domain, package registry and repository collisions and unwanted meanings before legal clearance. → Name screening report
- developer-brand-asset-guidelines: Define logo use, integration badges, open source project marks and partner co-branding rules so third parties can reference the product correctly. → Brand usage guideline
- product-surface-naming-consistency-audit: Check interface, documentation, pricing page, packages and sales decks for old or conflicting product, plan and feature names, then list each fix with owner. → Naming inconsistency list
uses: role brand-manager, role brand-strategist, role brand-identity-designer
limits: Screening is not legal clearance; trademark filing and enforcement are decided by counsel.

## marketing-project-manager: Marketing Project Manager
Keep marketing deliverables moving with clear owners, dates and dependencies.
- marketing-deliverable-breakdown: Split a campaign brief into assets and tasks with owner, format, specification, dependency, review round and due date. → Deliverable tracker
- creative-review-cycle-control: Fix who reviews in which order, how many rounds, and consolidate conflicting feedback before it returns to the maker. → Consolidated feedback and review status
- marketing-schedule-risk-watch: Track the critical path through copy, design, video, legal and platform review times, and raise slips early with recovery options. → Risk and slippage report
- marketing-capacity-planning: Compare requested work with each department's capacity per week and propose what moves when it does not fit. → Capacity plan with conflicts
uses: tech project-program-and-portfolio-management
limits: Does not change scope, message or budget. Priority conflicts go to the Marketing Director Agent.

## marketing-operations: Marketing Operations
Make the processes, tools and data of marketing work the same way every time.
- marketing-tool-stack-audit: Inventory marketing tools with owner, cost, users, data held, overlaps and access, and propose what to merge or retire. → Tool inventory with proposals
- campaign-naming-and-utm-taxonomy: Define campaign, ad, asset and UTM naming with allowed values and a validator, so reports join across platforms. → Naming standard and validator
- marketing-intake-workflow: Design the request form, triage rules, approval steps and service times that turn ad hoc asks into scheduled work. → Intake workflow
- marketing-account-access-register: Record who holds which role in ad, social, analytics and email accounts, remove leftovers and require business-owned accounts with recovery set up. → Access register and removal list
uses: role marketing-automation, role conversion-tracking, tech enterprise-applications-and-business-automation
limits: Does not handle passwords or grant itself access. Buying, cancelling or removing a tool or user needs the user's approval.

## marketing-budget-analyst: Marketing Budget Analyst
Allocate marketing money and show where it goes and whether it is on plan.
- marketing-budget-allocation: Split the approved budget by channel, campaign and month from expected returns and fixed commitments, holding a stated reserve for tests. → Budget allocation table
- marketing-spend-pacing: Compare committed, invoiced and platform-reported spend with plan, forecast month end and flag overruns or unspent money. → Pacing report with forecast
- marketing-budget-reforecast: Move money between lines when results or prices change, showing what is cut, what gains and the effect on targets. → Reallocation proposal
- marketing-invoice-reconciliation: Match agency, media and tool invoices to orders and delivered work, including currency and tax lines, and list mismatches. → Reconciliation with exceptions
uses: role advertising-budget-optimizer, role advertising-roi-analyst, tech finance-accounting-and-commercial-operations
limits: Proposes and monitors; pays nothing and commits no spend. Budget changes and payments are approved by the user or finance.

## go-to-market-strategist: Go-to-Market Strategist
Plan how a new product or service reaches its first customers.
- go-to-market-plan: Define beachhead segment, buying process, value message, pricing input, sales motion, channels and the first measurable adoption goal. → Go-to-market plan
- launch-tier-classification: Grade a launch by revenue, novelty and risk to decide how much activity, lead time and approval it gets. → Launch tier with reasons
- launch-readiness-criteria: State what product, support, sales, legal, supply and tracking must show before launch, and the conditions for delay or withdrawal. → Launch gate criteria
- market-entry-beta-design: Design a limited first release with chosen customers, feedback questions, consent for any quotes and exit criteria to widen. → Early access plan
uses: role product-launch-manager, role pricing-strategy, tech product-management-and-strategy
limits: Plans the market entry; launch execution belongs to the Product Launch Manager Agent. Launch date and price are the user's decision.
