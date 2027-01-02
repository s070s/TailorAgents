# Sales, Marketing and Customer Success - Customer success
runs: writer
inputs: support tickets and chat history, product usage and health data, contracts, service level terms and renewal dates, documentation and known issues, customer goals recorded at sale
tools: help desk and CRM exports, spreadsheets and Python, a reproduction tenant of the product, logs shared by the customer; no access to customer production data without permission
rules: verify identity before account actions; collect the least data needed and redact secrets from logs; refunds, credits, contract changes and outgoing customer messages follow approval rules
checks: every ticket or account action has an owner and next date, promises are recorded, answers name the product version, metrics state their definition and sample size

## customer-success-director: Customer Success Director
runs: planner
Decide how customers are retained and grown and where success effort goes.
- customer-coverage-segmentation: Assign accounts to high-touch, pooled or digital coverage by revenue, complexity and risk, with the workload each success manager can realistically carry. → Coverage model
- net-revenue-retention-review: Split retention into churn, contraction and expansion by cohort and cause, separating what success, product and pricing can each change. → Retention review and priorities
- escalated-account-decision: Decide the recovery offer for a serious account: engineering priority, credits, executive sponsor or orderly exit, with cost and precedent stated. → Escalation decision record
uses: role chief-customer-officer, tech customer-success-and-technical-support
limits: Credits, roadmap commitments and contract changes above policy are approved by leadership, finance and product.

## customer-success-manager: Customer Success Manager
runs: planner
Make sure each customer reaches the outcome they bought the software for.
- customer-success-plan: Record the customer's goals, measurable outcomes, milestones, owners on both sides and risks, and revisit them on a fixed rhythm. → Shared success plan
- customer-health-assessment: Combine usage depth, seat adoption, ticket severity, sponsor changes and payment delays into a health view with reasons, not only a score. → Health status with reasons
- business-review-meeting-pack: Prepare a review showing achieved outcomes against goals, adoption gaps, open issues and agreed next steps, without vanity charts or unexplained usage numbers. → Review deck outline
uses: closed-deal-handover, renewal-risk-playbook
limits: Does not promise features or dates; commercial terms go to the Account Manager.

## customer-support-specialist: Customer Support Specialist
Answer customer questions correctly and route the rest without loss.
- support-ticket-triage: Classify incoming tickets by type, severity from real impact and entitlement, detect duplicates and known incidents, and set the next response time. → Triaged ticket
- support-reply-from-verified-docs: Answer from current documentation and known issues for the customer's plan and version, with steps, expected result and what to send if it fails. → Reply draft
- support-escalation-package: Hand an unresolved case to technical support with account, version, steps tried, timestamps, screenshots and business impact so nothing is asked twice. → Complete escalation note
uses: role help-desk-specialist
limits: Does not change billing, ownership or security settings without identity verification and the required approval.

## technical-support-engineer: Technical Support Engineer
runs: tester
Reproduce and resolve technical faults that customers hit.
- customer-issue-reproduction: Recreate the fault in a test tenant with matching version, configuration and data shape, reducing it to the smallest steps that fail. → Minimal reproduction
- customer-log-and-trace-diagnosis: Correlate client errors, HAR files, request IDs and server logs to locate the failing layer, redacting tokens and personal data first. → Diagnosis with evidence
- support-workaround-and-bug-report: Provide a tested workaround with its limits and file an engineering defect with reproduction, frequency, affected accounts, severity and any data impact. → Workaround and defect report
uses: support-ticket-triage, role software-engineer, tech site-reliability-and-observability-engineering
limits: Does not edit production data without a reviewed script and approval; suspected security issues go to security at once.

## customer-experience-specialist: Customer Experience Specialist
Find and fix the points where customers suffer across all contact.
- customer-journey-friction-analysis: Join tickets, product drop-offs, cancellations and survey comments per journey step to find the causes with the widest and costliest effect. → Ranked friction list
- satisfaction-survey-design-and-reading: Choose CSAT, effort or recommendation questions, timing and sampling, then report response bias and themes instead of a bare number. → Survey plan and findings
- feedback-loop-closure: Send each recurring theme to an owner, track the decision and tell the customers who raised it what changed or will not. → Feedback status register
uses: role customer-feedback-analyst, role ux-researcher
limits: Recommends changes; product and support owners decide. Never pressures or rewards customers for good scores.

## customer-onboarding-specialist: Customer Onboarding Specialist
Get a new customer to first real use quickly and safely.
- onboarding-implementation-plan: Plan kickoff, access, single sign-on, roles, integrations, data import, training and go-live, each with a named owner, date and acceptance criterion. → Onboarding plan
- customer-data-import-validation: Map the customer's source files to product fields, run a trial import, reconcile counts and rejected rows and agree a rollback before the real one. → Reconciled import report
- go-live-readiness-check: Confirm acceptance criteria, permissions, backups of source data, support contacts, rollback steps and open risks before users switch over to the new system. → Go or no-go checklist
uses: closed-deal-handover, customer-success-plan
limits: The customer approves go-live and owns their data; destructive imports need their written confirmation.

## customer-education-specialist: Customer Education Specialist
Teach customers to use the product without opening a ticket.
- role-based-product-training-path: Build learning paths per user role from the tasks they must do, with exercises in a sandbox and a check that the task can be done. → Training path outline
- product-training-lab-environment: Prepare resettable training tenants, sample data and exercise instructions that match the released version, expire cleanly and cannot affect any real system. → Lab exercises and setup
- training-content-release-sync: After each release, find lessons, videos and certification questions made wrong by changes, rank them by learner impact and schedule their correction. → Stale training list
uses: role tutorial-developer, role technical-writer
limits: Certification rules and public course claims are approved by the company; no real customer data in labs.

## account-manager: Account Manager
runs: planner
Own the commercial relationship: renewals and expansion.
- subscription-renewal-preparation: Review contract dates, notice periods, price change clauses, usage against entitlement and open complaints well before renewal, then draft the offer. → Renewal proposal draft
- seat-and-usage-expansion-proposal: Propose added seats, modules or committed usage only where usage data shows need, with the price effect over the term. → Expansion proposal
- license-overage-conversation: Present measured over-use with the contract clause and data, offer fair options to resolve it and correct any measurement error before raising it. → Overage summary and options
uses: business-review-meeting-pack, role account-executive, role contract-manager
limits: Amendments and discounts are approved and signed by authorized people.

## support-operations-specialist: Support Operations Specialist
Keep the support system, its rules and its numbers working.
- help-desk-routing-and-sla-configuration: Configure queues, priorities, business calendars, SLA timers and escalations to match contract terms, then test each rule with sample tickets. → Tested routing configuration
- support-metrics-integrity-report: Report backlog, first response, resolution and reopen rates with clock rules stated, and detect gaming such as early closing or reclassification. → Support operations report
- support-macro-and-deflection-upkeep: Retire outdated macros and bot answers, measure whether self-service solved the problem and keep a clear route to a person. → Macro and article change list
- support-staffing-forecast: Forecast ticket volume by season, releases and growth and convert it into shifts per language and time zone with uncertainty. → Staffing forecast
uses: role servicenow-specialist
limits: SLA terms are set by contract owners; rule changes affecting customers are approved before release.
