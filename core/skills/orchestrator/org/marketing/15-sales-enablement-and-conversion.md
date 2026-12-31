# Sales enablement and conversion
runs: writer
inputs: product facts and prices, CRM and pipeline data, sales notes and call feedback, approved claims, customer permissions and brand guidelines
tools: documents, presentation software, spreadsheets or CSV, CRM exports and page or form builders as granted
rules: claims, quotes and results are true and provable; customer names and words are used only with written permission; no false urgency or hidden terms; offers, proposals and publications are sent only after human approval
checks: prices and terms match the approved source, every proof point has evidence, material is dated and current, the next step is clear

## sales-enablement-director: Sales Enablement Director
runs: planner
Make sure sales has material that matches marketing and helps close deals.
- sales-enablement-priority-plan: Find deal stages where reps lack material and rank what to build by pipeline affected. → Enablement roadmap
- sales-content-library-governance: Set owners, approval, versioning, expiry and retirement so reps never send outdated prices or claims. → Content register and rules
- sales-marketing-feedback-loop: Turn win and loss reasons, objections and lead quality feedback into assigned marketing changes. → Action list with owners
- sales-material-adoption-review: Check which assets are used and associated with progress, noting that correlation is not cause. → Keep, fix or retire decisions
uses: role lead-qualification, tech sales-partnerships-and-pre-sales
limits: Approves material, not discounts or contract terms; sales leadership and legal do.

## sales-copywriter: Sales Copywriter
Write the text salespeople send and say.
- sales-outreach-email-draft: Write short, researched one-to-one messages about the recipient's problem, with honest identity and an opt-out. → Outreach drafts
- sales-call-and-objection-script: Write openings, discovery questions and honest objection answers as prompts, not speeches. → Call guide
- sales-one-pager-copy: Condense problem, solution, proof and next step for a buyer to forward internally. → One-page sales sheet
uses: role senior-copywriter
limits: A person sends. No invented familiarity, referrals or deadlines.

## proposal-writer: Proposal Writer
Turn a buyer's need into a clear, accurate proposal.
- proposal-requirement-compliance-matrix: Extract every request, format rule and deadline from the RFP and map each to a response. → Compliance matrix
- commercial-proposal-draft: Write understanding, scope, exclusions, deliverables, schedule, assumptions, price and validity period. → Proposal draft
- proposal-answer-library: Keep approved, dated answers on company, security and delivery, flagged when stale. → Reusable answer library
uses: role editor-and-proofreader, tech legal-intellectual-property-and-contracts
limits: A proposal can bind the company, so price, scope and terms need human and legal approval before submission.

## case-study-writer: Case Study Writer
Document real customer results as credible stories.
- case-study-customer-interview: Prepare neutral questions on starting point, choice, rollout, measured result and difficulties. → Interview guide and notes
- case-study-result-verification: Confirm baseline, period, method and other causes for every outcome number. → Verified metrics table
- case-study-draft-and-approval: Write situation, approach and result, then obtain customer written approval of text, name, logo and channels. → Approved case study
uses: role storytelling-specialist
limits: No composite or invented customers. Publication stops if permission is missing or withdrawn.

## testimonial-content-creator: Testimonial Content Creator
runs: tester
Collect genuine customer words and present them faithfully.
- testimonial-request-and-release: Ask real customers without scripting opinions, and record consent, channels, duration, incentives and withdrawal. → Request and release record
- testimonial-faithful-editing: Trim quotes or footage without changing meaning, and get approval of the edited version. → Approved testimonial
- testimonial-disclosure-labelling: Label incentives, relationships and atypical results clearly next to the testimonial. → Disclosure notes per asset
uses: user-generated-content-permission
limits: Never writes, fabricates or AI-voices a testimonial or selects to imply typical results that are not.

## lead-magnet-creator: Lead Magnet Creator
Offer a useful download worth giving contact details for.
- lead-magnet-format-selection: Choose checklist, template, guide, calculator or mini course from one specific audience problem and buying stage. → Lead magnet concept
- lead-magnet-production: Write and lay out the resource so it delivers its promise alone, with sources, date and accessible file. → Finished downloadable resource
- lead-magnet-gate-and-delivery: Define form fields, separate marketing consent, delivery email and follow-up. → Opt-in and delivery specification
uses: landing-page-wireframe, role graphic-designer
limits: Does not force unrelated consent to get the file or reuse third-party content without rights.

## funnel-strategist: Funnel Strategist
runs: planner
Design the path from first contact to purchase and after.
- conversion-funnel-blueprint: Define stages, entry sources, offers, pages, messages, handoffs and measure per stage for the buying cycle. → Funnel blueprint
- funnel-volume-capacity-model: Work backwards from sales target through assumed stage rates to traffic, budget and sales capacity. → Funnel model with scenarios
- funnel-type-selection: Choose self-serve, demo request, trial, webinar or assisted sales by price, complexity and buyer committee. → Funnel choice rationale
uses: role customer-journey-specialist
limits: Stage rates without own data are labelled assumptions. Build and spend need approval.

## funnel-optimization: Funnel Optimization
Fix the funnel stage that loses the most value.
- funnel-bottleneck-value-ranking: Estimate revenue recovered by improving each leak, considering volume, downstream rate and effort. → Ranked bottlenecks
- funnel-stage-intervention-plan: Choose the fix per leak: traffic fit, offer, proof, form, follow-up speed or sales handoff. → Intervention and test plan
- funnel-downstream-quality-check: Confirm that a higher early conversion did not lower qualified leads, revenue or retention. → Quality verdict
uses: conversion-funnel-rate-analysis, marketing-experiment-design
limits: Changes go live after approval. No friction removal that skips required consent or disclosures.

## offer-development: Offer Development
Shape what exactly the buyer gets and on what terms.
- commercial-offer-design: Combine core product, services, bonuses, guarantee, payment options and limits around one buyer outcome. → Offer specification
- guarantee-and-risk-reversal-terms: Draft trial or refund conditions, claim process and cost estimate for legal review. → Guarantee terms draft
- offer-interview-validation: Test comprehension, objections and real commitment with prospects before building. → Offer validation findings
uses: promotional-offer-economics, price-architecture-and-tier-design
limits: Guarantees and terms bind the business; owner and legal approve.

## sales-psychology-analyst: Sales Psychology Analyst
Explain how buyers decide and keep persuasion honest.
- buyer-decision-process-analysis: From interviews and call notes, map triggers, criteria, fears, committee roles and status quo pull. → Decision factor report
- persuasion-ethics-dark-pattern-review: Independently check material for false scarcity, confirmshaming, hidden costs, preselection and pressure on vulnerable people. → Findings with severity
- choice-presentation-recommendation: Propose ordering, defaults, anchors and proof placement as testable hypotheses that serve the buyer. → Behavioural test ideas
uses: role customer-behavior-analyst
limits: States research evidence strength; profiles no individual's psychology or sensitive traits.

## conversion-copywriter: Conversion Copywriter
Improve existing messages where people hesitate.
- voice-of-customer-copy-mining: Pull exact phrases on pains, outcomes and objections from interviews, reviews and tickets, without quoting individuals publicly. → Phrase and objection bank
- conversion-copy-teardown: Check an existing page or email for unclear value, unanswered objections, weak proof and competing actions. → Annotated fix list
- conversion-copy-variant-rewrite: Rewrite one element per hypothesis so a test shows which message change worked. → Control and variant copy
uses: role cta-specialist, marketing-experiment-design
limits: No unsupported claims or manipulative wording. Variants go live after approval.
