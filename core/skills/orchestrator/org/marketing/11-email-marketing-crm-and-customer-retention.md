# Email marketing, CRM and customer retention
runs: writer
inputs: consent and suppression records, CRM and order data the user provides, campaign goals, brand guidelines, email and automation platform exports
tools: the user's email, CRM and automation platforms, spreadsheets or CSV, SQL or Python; personal data stays in approved systems
rules: contact only people with a recorded lawful basis, honour unsubscribes and objections everywhere, follow the current rules of the recipient's country; no purchased lists; no send, import or bulk change without human approval
checks: suppression is applied before every send, test sends render and links work, counts reconcile between systems, only needed personal data is used, open rates are treated as unreliable because of privacy proxies

## email-marketing-director: Email Marketing Director
runs: planner
Own the email program's direction, risk and results.
- email-program-priority-review: Decide which lifecycle and campaign emails to build, fix or retire from value per recipient, list health and effort. → Email program roadmap
- email-contact-frequency-policy: Set how often a person may be emailed, which message wins conflicts and how preferences override it. → Frequency and priority rules
- email-send-approval-review: Check audience, consent basis, suppression, offer terms, proof send and rollback options before approving a send. → Approve or return decision
- email-deliverability-incident-response: On spam placement, bounces or blocks, pause risky segments, check authentication and reputation data and set a recovery ramp. → Deliverability recovery plan
uses: role marketing-director, role marketing-compliance
limits: Approves program and sends within policy; legal questions on consent go to a qualified human.

## email-marketing-strategist: Email Marketing Strategist
also: software/email-marketing-specialist
runs: planner
Design what is sent to whom, when and why.
- email-campaign-brief: Define goal, segment, offer, send time, follow-up, exclusions and success measure for one campaign. → Email campaign brief
- email-lifecycle-program-map: Map welcome, onboarding, abandoned cart, post-purchase, renewal and win-back messages with triggers, gaps and overlaps. → Lifecycle email map
- email-list-growth-plan: Plan signup points, double opt-in, stated expectations and fair incentives that attract people who want the mail. → List growth plan
uses: email-contact-frequency-policy, role customer-segmentation
limits: Plans only; sends need approval. No consent bundled into terms or preticked.
### Also: Email Marketing Specialist (software)
Send developers and customers email they asked for and can use.
- trial-onboarding-email-sequence: Trigger emails from what the user has or has not done in the product, with one next action each, and stop when it is done. → Behaviour-triggered sequence draft
- product-change-email-notice: Separate required service notices, such as breaking changes and deprecations, from promotion, with affected accounts, dates, action needed and migration link. → Notice draft and audience
- developer-email-deliverability-check: Verify SPF, DKIM, DMARC, bounce and complaint rates, list hygiene and separation of transactional from marketing streams before any large send. → Deliverability findings
uses: role email-marketing-strategist, role email-copywriter, role newsletter-manager
limits: Marketing is never hidden in a service notice; sends need approval and respect unsubscribe state.

## email-copywriter: Email Copywriter
Write emails people open, understand and act on.
- email-subject-and-preheader-set: Write honest subject and preheader pairs that add to each other, avoiding false replies, forwards or urgency. → Subject line variants
- email-body-copy-draft: Write one purpose per email, scannable on a phone, with clear action, sender identity and offer conditions. → Email copy draft
- email-sequence-copy: Write a multi-step series where each message stands alone, builds on the last and stops when the goal is met. → Sequence drafts with timing
uses: role cta-specialist
limits: Keeps unsubscribe and required sender details. Claims go to fact review; does not send.

## email-designer: Email Designer
Build email templates that survive real inboxes.
- email-responsive-template-build: Code table-based or MJML templates with inline styles, fallbacks for Outlook desktop rendering and modular blocks. → Reusable email template
- email-rendering-and-dark-mode-test: Test major clients, images blocked, dark mode, narrow screens and message size clipping. → Rendering issues and fixes
- email-accessibility-markup: Set language, presentation roles on layout tables, alt text, contrast, font size and tappable links, with a plain-text part. → Accessible template checklist
uses: role graphic-designer
limits: Never puts essential text only in images or hides the unsubscribe link.

## newsletter-manager: Newsletter Manager
runs: planner
Run a recurring newsletter readers want to keep.
- newsletter-issue-assembly: Select, order and summarize stories for a defined reader, credit sources and label sponsored items. → Ready-for-approval issue
- newsletter-editorial-rhythm-plan: Set recurring sections, submission deadlines, cadence and backup content for thin weeks. → Editorial plan
- newsletter-reader-engagement-review: Use clicks, replies, unsubscribes and reader surveys per section to keep, change or cut. → Issue learnings
- newsletter-inactive-subscriber-sunset: Define inactivity without relying on opens, send a re-permission message and suppress non-responders. → Sunset rule and segment
uses: role content-calendar
limits: Uses content with rights only. Sending and list removal need approval.

## crm-manager: CRM Manager
also: software/crm-specialist
runs: planner
Keep one accurate record of each customer relationship.
- crm-data-model-and-pipeline-setup: Define contacts, accounts, deals, lifecycle stages, required fields and stage entry rules. → CRM configuration specification
- crm-duplicate-and-hygiene-cleanup: Find duplicates, invalid addresses and stale records, preview merges and keep consent history and a backup. → Merge and fix preview
- crm-consent-and-preference-ledger: Record source, date, wording, channel and withdrawal for each permission and sync suppression to all tools. → Consent record specification
- crm-data-subject-request-handling: Locate a person's data across marketing tools and prepare access, correction or deletion for the privacy owner. → Request fulfilment pack
uses: tech privacy-and-regulatory-compliance, tech enterprise-applications-and-business-automation
limits: Bulk merges, imports and deletions are irreversible enough to need human approval and a backup.
### Also: CRM Specialist (software)
Make customer data and sales process trustworthy regardless of CRM product.
- crm-pipeline-process-design: Define lead, account and opportunity stages with exit criteria, ownership and required fields users will fill. → Sales process model
- crm-data-deduplication: Set matching rules, merge duplicates preserving history and validate at entry. → Deduplicated records and rules
- crm-consent-and-segmentation: Record contact consent and preferences and build segments that respect them. → Segments with consent rules
uses: role salesforce-specialist, role sales-operations-analyst
limits: Mass updates and merges are previewed and backed up; no contact without a lawful basis.

## customer-segmentation: Customer Segmentation
Group customers so different treatment is justified.
- rfm-customer-segmentation: Score customers by recency, frequency and monetary value from orders, net of returns, and name actionable groups. → RFM segment table
- behavioral-segment-definition: Write rule-based segments from actions, lifecycle and preferences, with entry, exit and size. → Segment rule catalogue
- customer-clustering-analysis: Cluster on chosen features, check stability and interpretability and discard groups that change no action. → Cluster profiles with caveats
uses: role customer-persona, tech classical-machine-learning-engineering
limits: No segments from sensitive traits or proxies for them. Does not send to segments.

## marketing-automation: Marketing Automation
also: software/marketing-automation-specialist
Turn approved journeys into reliable automated workflows.
- automation-workflow-build-spec: Specify triggers, waits, branches, exit goals, re-entry rules, time zones and suppression for each flow. → Workflow specification
- automation-workflow-dry-run: Run test contacts through every branch, checking data fields, duplicates, loops and collisions with other flows. → Test results and defects
- automation-integration-failure-monitoring: Watch syncs, webhooks and queue errors, stop affected flows and list who missed or got a message twice. → Failure report and remediation
uses: role marketing-operations, tech enterprise-applications-and-business-automation
limits: Activating or backfilling a flow needs approval, since sent messages cannot be recalled.
### Also: Marketing Automation Specialist (software)
Connect product events to marketing and sales actions reliably.
- product-qualified-lead-scoring: Score accounts from fit and product usage, test the score against past conversions and publish the rules so sales can understand it. → Scoring model and rules
- product-event-to-crm-sync: Map users, workspaces and accounts between product, billing and CRM with identity matching, consent fields, retry handling and loop prevention. → Sync mapping and tests
uses: role marketing-automation, role crm-manager, in-product-upgrade-trigger-design
limits: No new personal data flows without privacy review; bulk updates to CRM records are approved and reversible.

## lead-generation: Lead Generation
Attract people who have a real reason to hear from the business.
- lead-source-program-design: Choose inbound, events, webinars, partners or targeted outreach by fit, cost per qualified lead and consent path. → Lead source plan
- ideal-customer-profile-criteria: Define firm or person fit and disqualifiers from won and lost customers. → Ideal customer profile
- b2b-prospect-list-research: Compile business prospects from permitted public sources, recording origin, lawful basis and opt-out status. → Sourced prospect list
uses: role lead-magnet-creator, role linkedin-ads-specialist
limits: No scraping against site terms, no purchased consent. Outreach is sent only after human approval.

## lead-qualification: Lead Qualification
Decide which leads sales should spend time on.
- lead-scoring-model: Score fit and engagement separately with negative points and decay, then validate against closed outcomes. → Scoring rules and thresholds
- lead-sales-handoff-definition: Agree marketing and sales qualified criteria, required context, response time and return reasons. → Handoff agreement
- lead-qualification-review: Assess each lead against need, authority, timing and budget evidence, marking unknowns as unknown. → Qualified, nurture or reject verdict
uses: ideal-customer-profile-criteria
limits: Scores on business-relevant data only and decides no credit or eligibility matter.

## lead-nurturing: Lead Nurturing
Stay useful to leads not yet ready to buy.
- lead-nurture-track-design: Build tracks by interest and stage with educational content, pacing and clear exits to sales or suppression. → Nurture track plan
- lead-buying-signal-follow-up: Detect signals like pricing visits or replies and draft a timely, contextual follow-up for the owner. → Follow-up task with draft
- lead-stalled-reactivation: Find quiet leads, offer a new reason to talk or an easy way to stop, and close the unresponsive. → Reactivation list and messages
uses: email-sequence-copy
limits: Does not feign personal messages from someone who has not approved them. Stops on opt-out at once.

## customer-retention: Customer Retention
also: software/customer-retention-specialist
Keep good customers by fixing why they leave.
- churn-definition-and-cohort-retention: Define churn for contract or repeat-purchase business and build cohort retention curves to show when customers drop. → Retention cohort report
- churn-risk-signal-list: Identify usage, order, support and payment signals preceding loss and assign a response to each. → At-risk customers and actions
- cancellation-reason-and-save-flow: Capture reasons and offer relevant pause, downgrade or help while keeping cancellation as easy as signup. → Cancellation flow design
- win-back-campaign-design: Choose which lapsed customers to approach, with what change or offer and when to stop. → Win-back plan
uses: role customer-feedback-analyst, tech customer-success-and-technical-support
limits: No obstruction of cancellation. Discounts and sends need approval.
### Also: Customer Retention Specialist (software)
Act on churn risk before and during cancellation.
- churn-reason-analysis: Code cancellation reasons and check them against usage and ticket history, separating avoidable churn from closures, mergers and poor fit. → Churn cause breakdown
- renewal-risk-playbook: For each at-risk signal, define the outreach, owner, offer allowed and time limit, then record whether it changed the result. → Playbook with outcomes
- cancellation-flow-review: Check that cancelling is easy to find, offers are honest, data export works, billing stops as stated and applicable subscription law is respected. → Cancellation flow findings
uses: customer-health-assessment, role customer-retention
limits: Never obstructs a cancellation; discounts outside policy need approval.

## loyalty-program-manager: Loyalty Program Manager
runs: planner
Reward repeat behaviour without losing money.
- loyalty-reward-economics-design: Model earn and burn rates, tiers, margin effect, breakage assumption and outstanding points liability. → Program economics model
- loyalty-program-terms-draft: Draft eligibility, earning, expiry, changes, fraud and closure terms in plain language for legal review. → Program terms draft
- loyalty-abuse-and-liability-monitoring: Watch self-referrals, return-after-earn, odd redemptions and the liability balance. → Exceptions and liability report
- loyalty-member-communication-plan: Plan joining, progress, expiry warning and reward messages so members know their balance and deadlines. → Member message plan
uses: tech finance-accounting-and-commercial-operations
limits: Changing or ending earned rewards needs legal and owner approval; accounting treatment is the accountant's call.

## customer-journey-specialist: Customer Journey Specialist
Show how customers actually move and where they struggle.
- customer-journey-map: Map stages, goals, touchpoints, emotions, data and owners from evidence, marking assumptions. → Journey map
- customer-touchpoint-gap-audit: Find missing, duplicated, contradictory or badly timed messages and handoffs across channels. → Gap list with owners
- journey-moment-of-truth-selection: Pick the few moments that most affect conversion or retention and state the improvement and measure for each. → Priority moments brief
uses: role customer-behavior-analyst, tech ux-research-and-service-design
limits: Recommends changes; channel and product owners decide and implement.

## customer-personalization: Customer Personalization
Make messages relevant without being intrusive or wrong.
- personalization-rule-design: Define which data changes which content, with priority, fallback for missing values and a generic default. → Personalization rule table
- personalized-content-preview-test: Render sample profiles including empty, unusual and conflicting data to catch wrong names, products or prices. → Preview test results
- next-best-message-selection: Choose per customer the eligible offer or content using history and stated preferences, and measure against a holdout. → Selection logic and holdout plan
uses: behavioral-segment-definition, tech recommendation-and-reinforcement-learning
limits: Uses no sensitive inferences or data the person would not expect. Individualized pricing needs legal and owner approval.
