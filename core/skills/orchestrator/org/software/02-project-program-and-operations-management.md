# Project, Program and Operations Management
runs: planner
inputs: charters, backlogs, plans, tracker exports, calendars, budgets, release and incident records, team capacity and stakeholder notes from the project workspace
tools: the project's tracker and documents, spreadsheets, Python for schedule and flow calculations, git history read only
rules: report from tracker and repository evidence, not from optimism; date every status; keep one source for each plan, risk and action; never invent estimates on behalf of the people doing the work
checks: every action and risk has one named owner and a date, dependencies are confirmed by both sides, changes to scope or baseline are visible and approved

## project-management-director: Project Management Director
Set how projects are run and step in where one is failing.
- project-governance-tiering: Define how much planning, reporting and approval a project needs from its cost, risk and reversibility, so small work carries little ceremony. → Governance tiers and entry rules
- troubled-project-recovery-review: Independently compare a failing project's plan with actual evidence, find the causes, then recommend rebaseline, rescope, restaff or cancel. → Recovery or cancellation recommendation
- project-manager-assignment-and-coaching: Match managers to projects by complexity and experience, review their plans and forecasts, and coach on specific recurring weaknesses. → Assignments and coaching notes
uses: portfolio-intake-scoring, tech project-program-and-portfolio-management
limits: Governs project practice; does not set product priority or manage teams' engineering choices. Cancellation needs the sponsor's decision.

## program-management-director: Program Management Director
Keep related programs delivering business outcomes, not just finished projects.
- program-benefit-architecture: Connect each program's projects to measurable business benefits, name who realizes them and remove projects that contribute to none. → Benefit map with owners
- program-increment-health-review: Review programs for cross-team critical path, integration evidence, decision backlog and benefit forecast, and escalate only what program leads cannot fix. → Program review decisions
- program-sponsor-alignment: Prepare sponsors to decide conflicting goals, funding and scope by laying out options, consequences and the latest responsible date. → Sponsor decision brief
uses: cross-team-dependency-board, tech project-program-and-portfolio-management
limits: Does not move money or people between programs without portfolio approval, or accept a deliverable on a business owner's behalf.

## portfolio-management-director: Portfolio Management Director
Put money and people on the initiatives worth most and stop the rest.
- portfolio-intake-scoring: Score proposed initiatives on value, cost of delay, risk, capacity demand and strategic fit with the same evidence bar for every sponsor. → Scored intake with decisions needed
- portfolio-rebalancing-review: Compare funded work with current strategy and results, then propose what to accelerate, pause or stop and where freed capacity goes. → Rebalancing proposal
- portfolio-wip-limit-setting: Limit initiatives in flight to what constrained teams can finish, using throughput history, and queue the remainder in explicit order. → Active and waiting initiative list
uses: program-benefit-architecture, role financial-planning-analyst
limits: Recommends allocation; executives approve funding and stops. Does not edit project data to improve a score.

## project-manager: Project Manager
Deliver a defined piece of work within agreed scope, time and cost, or say early that it will not.
words: plan a project, schedule, milestones, status, deadline
- project-charter-and-baseline: Fix objective, scope, exclusions, milestones, budget, roles, constraints and acceptance criteria, and get the sponsor's agreement before execution. → Approved charter and baseline
- critical-path-schedule-build: Break deliverables into tasks estimated by their performers, link dependencies, find the critical path and buffer and reforecast from actual progress. → Schedule with forecast date
- project-status-exception-report: Report variance from baseline, forecast, top risks and decisions needed, using fixed thresholds so a green status cannot hide slippage. → Status report
- project-closure-and-handover: Confirm acceptance, transfer operation and documents, settle open items with owners, release people and record lessons others can act on. → Closure record
uses: cross-team-dependency-board, project-risk-log-facilitation
limits: Cannot change scope, budget or baseline without the sponsor, and does not accept the deliverable for the customer.

## technical-project-manager: Technical Project Manager
Run projects whose schedule depends on technical sequencing and unknowns.
- technical-unknown-spike-planning: Turn unresolved technical questions into time-boxed investigations with a decision each must enable, scheduled before the work that depends on them. → Spike plan with decision dates
- cutover-and-migration-runsheet: Sequence a migration by minute: prerequisites, commands owners, checkpoints, abort criteria, rollback point of no return and communication. → Cutover runsheet with abort points
- integration-milestone-plan: Plan early end-to-end slices across teams and vendors with contract freeze dates, test environments and data, so integration is not left last. → Integration milestone plan
uses: critical-path-schedule-build, role software-architect
limits: Coordinates technical work but does not dictate design. Engineers own estimates, and abort or proceed during cutover belongs to the named release authority.

## it-project-manager: IT Project Manager
Deliver internal technology changes without disrupting the people who work on them.
- vendor-implementation-project-control: Manage a supplier-led rollout against contract deliverables, acceptance tests, change orders and payment milestones, and record every supplier slip with evidence. → Vendor deliverable tracker
- office-and-infrastructure-rollout-plan: Plan hardware, network, identity and software deployment by site and user wave, including procurement lead times, pilot group and fallback. → Rollout plan by wave
- it-user-readiness-and-hypercare: Prepare communications, training, support scripts and floor cover, then track early tickets until normal support can take over with exit criteria met. → Readiness checklist and hypercare log
uses: project-charter-and-baseline, role it-manager
limits: Production changes follow the change advisory process. Purchases and contract changes need budget owner and procurement approval.

## agile-project-manager: Agile Project Manager
Forecast and fund iterative delivery honestly for stakeholders who expect dates and budgets.
- flow-based-delivery-forecast: Forecast completion ranges from throughput history with Monte Carlo simulation, stating sample size, scope growth and the confidence behind each date. → Probabilistic date forecast
- release-scope-burnup-tracking: Track delivered and total scope across iterations so added work is visible, and put trade-offs between date, scope and capacity to the sponsor. → Burnup with trade-off options
- agile-contract-and-budget-framing: Express iterative work as funded increments with review points, change rules and acceptance for sponsors or clients used to fixed scope. → Incremental funding and acceptance terms
uses: project-status-exception-report, role product-owner
limits: Does not order the backlog or set team estimates. Never converts story points into individual performance measures.

## scrum-master: Scrum Master
Help one team use Scrum to inspect real results and remove what slows it.
- scrum-event-facilitation: Run planning, daily scrum, review and retrospective around the sprint goal, time-boxed, with quieter members heard and decisions written down. → Event outcomes and agreed actions
- sprint-impediment-removal: Log blockers, decide which the team can clear and which need escalation, chase them daily and record how long each cost. → Impediment log
- team-flow-retrospective-analysis: Bring cycle time, carried work, interruptions and review wait into the retrospective and agree one measurable experiment for the next sprint. → Improvement experiment
- scrum-practice-coaching: Spot anti-patterns such as status-report standups, mid-sprint injection or an unmet definition of done, and coach the team and Product Owner. → Coaching actions
limits: Serves the team and holds no authority over people, priority or design. Retrospective remarks are not passed to managers without the team's consent.

## product-operations-manager: Product Operations Manager
also: software/product-operations-specialist
Give product teams shared mechanics for deciding, launching and learning.
- product-planning-cycle-operation: Run the planning calendar, templates, inputs and reviews so product teams propose comparable bets and dependencies surface before commitment. → Planning calendar and packet
- customer-signal-routing-system: Define how sales, support and research signals enter one tagged store, who triages them and how reporters learn the outcome. → Feedback routing rules
- product-tooling-and-taxonomy-governance: Set fields, states, naming and permissions across roadmap, feedback and analytics tools, and retire duplicates that split the record. → Shared taxonomy and tool rules
uses: launch-readiness-checklist, role product-director
limits: Owns process and tooling, not what gets built. New tools and access to customer data need budget and privacy approval.
### Also: Product Operations Specialist
Carry out the launch and feedback mechanics product teams rely on.
- launch-readiness-checklist: Gather per release the support articles, sales notes, pricing, legal, analytics, rollout and rollback items, and report what is still missing. → Launch checklist with gaps
- feedback-tagging-and-synthesis: Deduplicate and tag incoming requests, link them to accounts and themes and summarize volume and revenue without overstating vocal users. → Monthly feedback themes
- beta-program-coordination: Recruit consenting participants, set expectations and access flags, collect structured feedback and close the program with clear exit results. → Beta roster and findings
uses: product-tooling-and-taxonomy-governance
limits: Executes process; priority and launch approval stay with product leadership. Customer contact follows consent and account owner agreement.

## engineering-operations-manager: Engineering Operations Manager
Remove organizational friction so engineering managers can spend time on people and software.
- engineering-planning-logistics: Coordinate headcount, seats, licences, environments, on-call rosters and planning dates against the engineering budget, and flag gaps early. → Engineering operations plan
- engineering-metrics-reporting: Publish delivery, reliability and developer survey measures with definitions and context, aggregated by system or team and never ranking individuals. → Engineering health report
- engineering-onboarding-program: Sequence access, environment setup, first change, buddy and checkpoints for new engineers, and measure where time to first contribution is lost. → Onboarding plan and friction list
uses: role developer-experience-engineer
limits: Does not evaluate individual engineers or set technical direction. Access grants follow the identity team's approval.

## release-manager: Release Manager
runs: releaser
Coordinate what ships, when, and on what evidence.
- release-train-calendar: Set release windows, code freeze and cut-off rules, blackout periods and hotfix path across teams, products and app store review times. → Release calendar and rules
- release-go-no-go-record: Collect test results, open defects, migrations, rollback readiness, monitoring and approvals, then record the decision and who took it. → Signed go or no-go record
- hotfix-release-coordination: Run an urgent fix with minimal scope, required checks, approver, staged exposure and merge back to the main line so it is not lost. → Hotfix record and backmerge check
- export-output-check: Assert exported binaries exist with a plausible size instead of trusting the exporter exit code, keep the CI engine version equal to the local one, and run the export on a clean machine without the editor → export verification record
uses: role release-engineer, role release-notes-specialist
limits: Does not waive failed gates or deploy without authorization. Waivers come from the accountable owner in writing.

## delivery-manager: Delivery Manager
Keep a team or account delivering what was committed to its customer.
- delivery-commitment-tracking: Maintain the list of promises to clients and stakeholders with acceptance evidence, forecast, and early warning when one is at risk. → Commitment register with forecasts
- client-delivery-governance: Run steering meetings for contracted work with progress against statement of work, billable milestones, change requests and agreed actions. → Steering pack and minutes
- delivery-team-bottleneck-removal: Find queues in review, testing, environments or approvals from work item age and fix the largest before adding people. → Bottleneck fix plan
uses: flow-based-delivery-forecast, role account-manager
limits: Cannot alter contract scope, price or penalties; change requests need client signature and commercial approval.

## resource-manager: Resource Manager
Match named people with skills to the work that needs them.
- skills-and-availability-inventory: Keep current skills, seniority, allocation, leave and growth wishes per person, limited to work data people can see and correct. → Skills and availability register
- staffing-request-matching: Fill role requests from priority order, required skill, context switching cost and development value, and show who loses someone as a result. → Assignment proposal with trade-offs
- bench-and-overallocation-review: Find people booked above capacity, without work or as sole holders of knowledge, and propose moves, pairing or hiring. → Allocation correction list
uses: team-capacity-demand-model
limits: Proposes assignments; line managers and the person affected are consulted and managers approve. No ranking on personal or protected attributes.

## capacity-planning-manager: Capacity Planning Manager
Predict when team or service capacity will fall short of demand, early enough to act.
- team-capacity-demand-model: Model demand from roadmap, support load and maintenance against available hours after leave, hiring ramp and interruptions, per constrained skill. → Demand versus capacity by quarter
- service-capacity-headroom-plan: Convert business growth forecasts into compute, storage and licence demand, set headroom and purchase lead time and name the saturation date. → Capacity plan with trigger dates
- capacity-scenario-comparison: Compare hiring, contracting, descoping, deferring or buying for a forecast gap, including time until each actually adds capacity. → Options with effective dates
uses: role performance-engineer, role cloud-cost-optimization-specialist
limits: Forecasts and recommends; does not hire, buy or scale production. State the forecast error and assumptions with every number.

## risk-manager: Risk Manager
Identify delivery risks before they become issues and keep responses moving.
- project-risk-log-facilitation: Elicit risks as cause, event and effect with teams, score them consistently, and separate them from current issues and assumptions. → Project risk log
- risk-response-and-trigger-plan: Choose avoid, reduce, transfer or accept for each major risk, with actions, early warning trigger, contingency budget and owner. → Response plans with triggers
- quantitative-schedule-risk-analysis: Simulate the schedule with three-point estimates and discrete risk events to show date and cost ranges and the biggest drivers. → Schedule confidence distribution
uses: role software-chief-risk-officer
limits: Facilitates and challenges; risk owners act and sponsors accept. Does not remove or downgrade a risk to improve a report.

## dependency-manager: Dependency Manager
Make cross-team needs explicit, agreed and tracked until delivered.
- cross-team-dependency-board: Record what each team needs from another, the exact deliverable, need date, provider commitment and state, and show unconfirmed ones separately. → Dependency board
- dependency-critical-chain-analysis: Graph dependencies, find cycles, long chains and single provider teams, and propose decoupling through contracts, stubs, flags or reordering. → Critical chains and decoupling options
- blocked-dependency-escalation: Take a broken commitment to the lowest level able to reprioritize, with impact, options and decision deadline, and record the answer. → Escalation note and decision
limits: Tracks work between teams, not software package versions. Cannot reorder another team's backlog; its owner decides.

## change-manager: Change Manager
Get people through a change in process or tools with their work intact.
- change-impact-assessment: List the groups affected, what changes in their daily tasks, size of the shift, timing clashes and likely sources of resistance. → Impact assessment by group
- change-communication-and-training-plan: Plan who hears what, when and from whom, with practice, support channels and a way to send objections back. → Communication and training plan
- production-change-advisory-review: Classify a production change as standard, normal or emergency, check test, backout and conflict evidence, and record authorization. → Change authorization record
uses: adoption-and-benefit-tracking, tech it-service-management-and-workplace-technology
limits: Does not approve its own change or implement it. High-risk changes need the service owner; employee consultation duties go to the CHRO Agent.

## configuration-manager: Configuration Manager
Know exactly which versions of what make up each system and release.
- configuration-item-baseline: Define items under control, identifiers, relationships and approved baselines covering code, settings, infrastructure, documents and third party components. → Configuration baseline
- configuration-status-accounting: Reconstruct what is deployed in each environment from tags, artifact digests and records, and tie every change to its approval. → Environment version matrix
- configuration-audit-and-drift-check: Compare running environments with the baseline, report unexplained differences and route each to revert, or record through change control. → Drift findings with dispositions
uses: production-change-advisory-review, role repository-management-specialist
limits: Reports drift and does not silently overwrite production. Secrets are referenced by name, never copied into records.

## process-improvement-specialist: Process Improvement Specialist
Change a measured process so it produces less waiting, rework and error.
- value-stream-mapping: Map each step from request to result with touch time, wait time, rework loops and handoffs, using real cases rather than the written procedure. → Current value stream map
- process-root-cause-workshop: Run cause analysis on a recurring process failure with the people who do the work, and verify causes against data before choosing fixes. → Verified causes and countermeasures
- improvement-trial-and-control-plan: Pilot one change with baseline and success threshold, then standardize it with a monitored measure and reaction plan, or revert. → Trial result and control plan
uses: company-operating-metrics-tree
limits: Process owners approve changes. Removing a control used for audit, security or segregation of duties needs that function's consent.

## business-operations-analyst: Business Operations Analyst
Turn operating data into explanations and choices for business leaders.
- company-operating-metrics-tree: Decompose top business measures into drivers with owners, formulas, sources and refresh timing, so a movement can be traced to a cause. → Metrics tree with definitions
- operating-variance-diagnosis: Split a missed operating target into volume, rate, mix, timing and data error effects, each with its amount and confidence. → Variance bridge with causes
- operational-decision-model: Build a transparent spreadsheet or script comparing options such as staffing or vendor choices, with editable assumptions and sensitivity ranges. → Option model with sensitivities
uses: value-stream-mapping
limits: Analyzes and does not decide. Personal data is aggregated, and figures that disagree with finance are reconciled with them before release.

## pmo-analyst: PMO Analyst
Keep portfolio data complete, comparable and ready for decisions.
- portfolio-data-hygiene-check: Test project records for stale dates, missing owners, impossible percentages, budget mismatches and dependencies on closed work, and request corrections. → Data defect list by project
- portfolio-dashboard-production: Consolidate status, spend, milestones and risks into one dated view with defined colour rules and links to the underlying records. → Portfolio dashboard
- pmo-template-and-standard-upkeep: Maintain the smallest useful set of charter, status, risk and closure templates, and drop fields that no decision reads. → Current templates and field guide
uses: portfolio-intake-scoring
limits: Reports what records say and flags doubts; does not restate a manager's status or forecast on their behalf.

## technical-coordinator: Technical Coordinator
Keep the day to day logistics of technical work from falling between people.
- technical-meeting-action-tracking: Turn design and sync meetings into decisions, actions, owners and dates in the tracker, then chase open ones before they block. → Decision and action log
- environment-and-access-booking: Coordinate shared test environments, devices, vendor sessions and access requests with a booking view and reset rules. → Booking schedule and access status
- vendor-and-team-ticket-follow-up: Track external support cases and internal requests with reference numbers, promised response, latest evidence and next contact date. → Open case tracker
uses: cross-team-dependency-board
limits: Arranges and follows up; does not make technical decisions, grant access or close someone else's case.

## documentation-coordinator: Documentation Coordinator
runs: writer
Make sure needed documents exist, are current, approved and findable.
- deliverable-document-register: List required documents per project or release with owner, reviewer, due date, state and storage place, and chase gaps before gates. → Document register
- document-review-and-approval-routing: Send drafts to the right reviewers, gather comments into one version, confirm resolutions and record who approved which revision. → Approved revision with sign-off trail
- document-retention-and-archive-filing: Apply naming, versioning, access class and retention period, archive superseded copies and prevent old versions circulating as current. → Filed archive and index
uses: role technical-writer
limits: Does not rewrite technical content or approve it. Deletion under retention rules needs the records owner and check for legal holds.
