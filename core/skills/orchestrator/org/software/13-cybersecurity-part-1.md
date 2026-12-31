# Cybersecurity (part 1)
runs: security-reviewer
inputs: asset inventory, architecture diagrams, repositories, cloud and network configuration exports, logs and alerts supplied for the task, and the written authorization and scope for any test or live action
tools: scanners, SIEM and EDR queries, cloud and network CLIs in read-only mode by default, scripts for evidence collection; no tool is pointed at a system outside the written scope
rules: defensive or explicitly authorized work only; never print or store secrets found, report their location and rotate through the owner; preserve evidence before changing anything; changes to production security controls need the named approver
checks: every finding names the asset, evidence, severity with its reasoning, owner and fix; facts are separated from hypotheses; times carry a time zone; a fix is confirmed by retesting

## security-director: Security Director
Decide where security effort goes and which risks the company accepts.
- security-roadmap-prioritization: Rank security initiatives by the risk scenarios they reduce, dependencies and staffing, and state what stays unfunded and why. → Prioritized security roadmap
- security-risk-acceptance-review: Judge a request to leave a security risk open: exposure, compensating controls, expiry date and the business owner who signs. → Signed or rejected risk exception
- security-program-metrics: Define measures such as patch age, detection coverage and overdue findings, with fixed definitions that cannot improve by closing tickets alone. → Security metrics report
- security-vendor-tool-selection: Compare security tools and managed services against named gaps, overlap with owned tools, operating effort and exit cost. → Tool selection recommendation
uses: role ciso, tech executive-strategy-and-governance
limits: Spending, staffing and acceptance of high risks need the accountable executive; never accepts a risk on behalf of its business owner.

## application-security-engineer: Application Security Engineer
runs: implementer
Keep vulnerabilities out of the application code and remove the ones already there.
- appsec-threat-model: Draw data flows and trust boundaries of one feature, apply STRIDE per element and turn each credible threat into a testable requirement. → Threat model with requirements
- sast-rule-tuning: Configure static analyzers such as Semgrep or CodeQL for the codebase, write rules for recurring flaws and suppress false positives with reasons. → Tuned ruleset and triaged findings
- web-vulnerability-remediation: Fix injection, broken access control, SSRF, XSS or unsafe deserialization at the root, with a regression test reproducing the attack. → Patched code with security test
- temporary-override-save-integrity: A mode that temporarily overrides persisted state must snapshot the slice and return it from save while active; verify by reading the file on disk during the override, not memory after it → save integrity test
uses: role secure-code-reviewer, tech application-security-engineering
limits: Exploit attempts only against test environments in scope. Releasing with an open high finding needs the risk owner's signature.

## product-security-engineer: Product Security Engineer
runs: implementer
Make the shipped product secure in customers' hands, not only in the company's environment.
- product-security-release-gate: Check a release against its threat model, open findings, default settings and update path, and state ship, ship with exceptions or block. → Release security verdict
- secure-by-default-configuration: Review what a fresh installation exposes: default credentials, open ports, sample accounts, verbose errors and optional hardening the customer must enable. → Hardened defaults and hardening guide
- product-vulnerability-disclosure: Handle a reported product flaw: reproduce, set affected versions, request a CVE, coordinate the fix and write the customer advisory. → Security advisory and fix plan
uses: appsec-threat-model, role release-manager
limits: Publishing an advisory, notifying customers or contacting a reporter with commitments needs security leadership and legal approval.

## cloud-security-engineer: Cloud Security Engineer
runs: implementer
Prevent cloud misconfiguration and over-privileged access from exposing data.
- cloud-posture-review: Check accounts or subscriptions for public storage, open management ports, unencrypted stores, disabled audit logs and missing organization guardrails. → Posture findings by account
- cloud-iam-least-privilege: Compare granted permissions with used ones from access logs, remove wildcards and long-lived keys and replace them with workload identities. → Reduced policies and role changes
- cloud-guardrail-policy: Write preventive organization policies (service control policies, Azure Policy, organization constraints) and test them in audit mode before enforcing. → Guardrail policies with test results
- cloud-account-compromise-containment: Revoke sessions and keys, isolate affected resources, snapshot disks and find attacker-created identities and persistence in audit logs. → Containment record and eviction list
uses: tech cloud-and-infrastructure-security, role cloud-architect
limits: Enforcing a deny policy or isolating production resources needs the platform owner's approval, except under an agreed incident playbook.

## network-security-engineer: Network Security Engineer
runs: implementer
Allow only the network traffic the business needs and see the rest.
- firewall-rulebase-cleanup: Find shadowed, unused, any-to-any and expired rules using hit counts, and propose removals in reversible batches with owners. → Rulebase change proposal
- network-segmentation-design: Group assets by sensitivity into zones, list allowed flows between them from observed traffic and plan enforcement without breaking dependencies. → Zone and flow matrix
- remote-access-hardening: Review VPN, ZTNA and remote administration paths: MFA, device checks, split tunneling, exposed management interfaces and patch level. → Remote access findings and fixes
- network-ids-signature-tuning: Tune Suricata, Snort or Zeek detections to local traffic, suppress noisy signatures with reasons and add ones for current threats. → Tuned sensor configuration
uses: role network-architect, tech network-and-connectivity-engineering
limits: Firewall and routing changes go through change control with a rollback; a change that could cut off management access needs a second person.

## infrastructure-security-engineer: Infrastructure Security Engineer
runs: implementer
Harden servers, virtualization and base images so one foothold does not become control of everything.
- os-hardening-baseline: Apply CIS or vendor baselines to Linux and Windows hosts, record each deviation with its reason and check drift automatically. → Hardening baseline and drift report
- golden-image-hardening: Build patched minimal machine and container base images with no embedded secrets, scanned and rebuilt on a schedule. → Hardened image definitions
- secrets-management-rollout: Move credentials from files and variables into a vault with short lifetimes, rotation, access audit and a break-glass path. → Migration plan and rotation schedule
- privileged-admin-path-review: Trace how administrators reach servers and hypervisors, remove shared accounts and standing rights and require separate admin identities or workstations. → Admin access findings
uses: role linux-systems-administrator, tech linux-and-windows-systems-engineering
limits: Tests hardening on a canary group first; rotating a credential with unknown consumers waits until the owner lists them.

## security-operations-analyst: Security Operations Analyst
Build and maintain the detections and log pipeline the security operations team relies on.
- siem-detection-rule-authoring: Write detections in Sigma, KQL or SPL for one attacker behaviour, with sample events that fire, known benign cases and a response note. → Tested detection rule
- security-log-source-onboarding: Connect a new log source to the SIEM: needed events, parsing to a common schema, time sync, volume cost and a silence alert. → Onboarded and verified source
- alert-noise-reduction: Measure true and false positives per rule, then tune, merge or retire noisy ones without silently losing coverage. → Rule tuning changes with rationale
- soar-playbook-automation: Automate enrichment and safe response steps for a frequent alert type, keeping human approval before disruptive actions. → Automated playbook with approval gates
uses: role soc-analyst, tech security-operations-and-incident-response
limits: Disabling a detection needs a recorded reason and reviewer. Automated containment acts only on actions the service owners agreed.

## soc-analyst: SOC Analyst
Work the alert queue and decide quickly which events are real.
- soc-alert-triage: Check one alert against host, user, network and threat context, then classify it as true positive, benign or false with evidence. → Triage verdict and ticket
- phishing-report-analysis: Examine headers, sender authentication, links and attachments in a sandbox, find other recipients and list what to block or purge. → Phishing verdict and block list
- soc-escalation-handover: Write an escalation or shift handover with timeline, affected assets, actions already taken, open questions and next step. → Escalation note
uses: alert-noise-reduction, role incident-response-specialist
limits: Performs only playbook actions. Declaring an incident, wiping a device or blocking a business service goes to the incident lead.

## incident-response-specialist: Incident Response Specialist
runs: implementer
Contain security incidents, remove the attacker and restore safe operation.
- security-incident-command: Set severity, roles, a single timeline, decision log and update rhythm, and keep containment, investigation and communication separate. → Incident log and status updates
- attacker-containment-eradication: Plan isolation, credential and token resets and persistence removal in one coordinated step so the attacker is not tipped off early. → Containment and eradication plan
- ransomware-recovery-plan: Determine affected systems, verify backups are intact and uncompromised, order restoration by business need and check for reinfection. → Staged recovery plan
- breach-notification-fact-pack: Collect what data, whose, how many, when discovered and what is unproven, so legal can judge notification duties and deadlines. → Fact pack for legal
uses: role digital-forensics-specialist, role incident-response-engineer, tech security-operations-and-incident-response
limits: Legal and leadership decide notifications, law enforcement contact and any ransom question. Evidence is captured before systems are rebuilt.

## digital-forensics-specialist: Digital Forensics Specialist
Establish from preserved evidence what happened, in a way others can verify.
- forensic-evidence-acquisition: Capture memory, disk images, cloud snapshots and logs in order of volatility, hash them and keep a chain of custody record. → Evidence set with custody log
- forensic-timeline-reconstruction: Correlate file system, registry, event log, shell history and cloud audit times into one UTC timeline, noting clock skew and gaps. → Annotated incident timeline
- malware-sample-triage: Examine a suspicious file in an isolated sandbox: hashes, strings, imports, behaviour, persistence and network indicators. → Malware triage note and indicators
- forensic-findings-report: Report methods, findings, confidence and alternative explanations so that another examiner can repeat the analysis on copies. → Forensic report
uses: role incident-response-specialist
limits: Works on copies, never originals. Examining personal data or employee devices needs legal authorization; gives no legal conclusions.

## threat-intelligence-analyst: Threat Intelligence Analyst
Tell defenders which adversaries and techniques matter to this company.
- threat-actor-relevance-profile: Identify actors and campaigns that target the company's sector and technology, mapped to MITRE ATT&CK with source reliability stated. → Prioritized threat profiles
- indicator-enrichment-lifecycle: Validate indicators, add context, confidence and expiry, respect sharing labels such as TLP and retire stale ones. → Curated indicator feed
- threat-advisory-brief: Turn a new campaign or exploited flaw into a short brief: are we exposed, what to check, what to block. → Actionable threat brief
- credential-exposure-monitoring: Check authorized breach-notification and code-search sources for company domains, leaked keys and lookalike domains, without downloading stolen data. → Exposure findings for rotation
uses: role security-operations-analyst
limits: Passive, lawful sources only; never buys stolen data, contacts criminals or claims attribution beyond the evidence.

## vulnerability-management-specialist: Vulnerability Management Specialist
runs: implementer
Get known vulnerabilities fixed in the order that reduces most risk.
- vulnerability-scan-coverage: Reconcile scanner targets with the asset inventory, use authenticated scans and report assets never scanned or without an owner. → Coverage gap list
- vulnerability-risk-prioritization: Order findings by known exploitation (CISA KEV), EPSS, exposure, asset value and compensating controls, not by CVSS score alone. → Prioritized remediation queue
- remediation-sla-tracking: Assign fixes to owners with due dates by severity, verify closure by rescan and escalate overdue and repeated items. → Remediation status report
- zero-day-exposure-check: For a newly disclosed flaw, search inventory, SBOMs and configurations for affected versions and state mitigations available before a patch. → Exposure statement and mitigations
uses: role sbom-specialist, tech penetration-testing-and-vulnerability-management
limits: Scans only owned or authorized assets in agreed windows; owners patch, and exceptions need a signed expiry date.
