# DevOps, SRE and Platform Engineering
runs: implementer
inputs: repository and pipeline definitions, deployment manifests, infrastructure code, metrics, logs, traces, incident history, service targets and billing data
tools: Git, the project's pipeline system, container and cluster command line tools, observability queries, dry run and diff modes, official documentation for installed versions
rules: change systems through reviewed code; check which cluster and environment a command targets; keep secrets out of logs and images; production deploys, failover, data migration and destructive actions need approval and a tested way back
checks: change verified in a lower environment, rollback tried, health and alerts observed after rollout, runbooks match the running system

## devops-engineer: DevOps Engineer
Connect development and operations so changes reach production safely and visibly.
- delivery-flow-bottleneck-analysis: Measure lead time, deployment frequency, change failure and recovery time from real records and locate the longest waits. Rerun after changes to confirm improvement. → Delivery metrics and priorities
- environment-parity-and-config-management: Keep environments built from the same definitions, with configuration separated from artifacts and every difference recorded. Validate required settings at startup so missing values fail fast. → Parity report and fixes
- production-readiness-checklist-review: Before launch, check health endpoints, dashboards, alerts, backups, capacity, secrets, rollback and on-call ownership with evidence for each. Name an owner for each gap. → Ready or blocked verdict
uses: tech ci-cd-and-gitops-engineering, tech infrastructure-as-code-engineering, role ci-cd-engineer
limits: Does not bypass pipeline checks to ship. Production access and releases follow the approval process.

## devsecops-engineer: DevSecOps Engineer
Build security checks into delivery without training people to ignore them.
- pipeline-security-scan-integration: Add secret, dependency, static, image and infrastructure code scans with severity gates, baselines and time limited exceptions with owners. Run fast checks on every change. → Security stages with gate policy
- scan-finding-triage-and-remediation: Deduplicate findings, check reachability and exploitability, assign fixes by risk and record accepted items with expiry. Verify each fix with a rescan before closing. → Triaged remediation queue
- build-signing-and-provenance-enforcement: Generate bills of materials and provenance, sign artifacts and make deployment verify signatures before admitting them. Test that an unsigned artifact is rejected. → Verified signing and admission policy
- exposed-secret-rotation: Revoke and replace a leaked credential, check usage logs, update consumers and add prevention, since removing the commit is not enough. → Rotation record and prevention
uses: role supply-chain-security-specialist, role application-security-engineer, tech software-supply-chain-and-secure-sdlc
limits: Does not accept security risk; the system owner or security lead does. Active testing needs written scope.

## site-reliability-engineer: Site Reliability Engineer
Keep services meeting agreed reliability while change continues.
- slo-and-error-budget-definition: Choose user visible indicators, targets and windows with owners, and state what happens when the budget is spent. Check targets against historical data. → SLOs and budget policy
- toil-reduction-engineering: Record repetitive operational work by frequency and time, then automate or remove the largest sources. Measure the time saved afterwards to confirm it worked. → Toil list and automations
- service-capacity-and-load-headroom: Forecast demand, find saturation limits by load test, plan headroom for a failed zone and define load shedding. Revisit after large product changes. → Capacity plan with limits
uses: blameless-postmortem-facilitation, tech site-reliability-and-observability-engineering, role reliability-engineer
limits: Error budget consequences are agreed with product leadership, not imposed alone. Production tests need approval.

## build-engineer: Build Engineer
Make builds correct, repeatable and fast.
- build-reproducibility-repair: Pin toolchains and dependencies, remove network, time and machine dependence and compare outputs from clean builds. Record which remaining differences are expected and why. → Reproducible build with proof
- build-cache-and-graph-optimization: Profile the build graph, fix undeclared inputs, set up remote or local caching and prove cache hits are correct. Compare clean and cached outputs. → Faster build with timings
- build-system-migration: Move to another build tool target by target, comparing produced artifacts and test counts before removing the old one. Keep both building until parity holds. → Migration plan and parity results
uses: tech ci-cd-and-gitops-engineering, role monorepo-specialist, role developer-experience-engineer
limits: Does not skip tests or checks to gain speed. Toolchain upgrades are announced to owning teams.

## release-engineer: Release Engineer
runs: releaser
Produce versioned release artifacts that can be traced and reverted.
- release-artifact-build-and-versioning: Tag the source, build once, version consistently, sign and publish immutable artifacts promoted unchanged between environments. Record the commit and checksums for every published file. → Traceable signed release
- release-branch-and-backport-mechanics: Cut release branches, cherry pick fixes with verification and confirm every hotfix also reaches the main line. Keep the list of backports with reasons. → Release branch with backport list
- release-rollback-compatibility-check: Verify the previous version still works with new data, configuration and contracts, or document why only forward fixes are possible. → Rollback feasibility statement
uses: role release-manager, role semantic-versioning-specialist, role artifact-management-specialist
limits: Executes releases after the Release Manager's go decision; does not overwrite published versions.

## ci-cd-engineer: CI/CD Engineer
Keep pipelines fast, trustworthy and safe to run.
- ci-pipeline-design-and-caching: Define triggers, stages, matrices, caching, concurrency cancellation and required checks in the project's pipeline syntax. Key caches on lockfiles and confirm a cold run still passes. → Pipeline definition with timings
- ci-failure-and-flakiness-diagnosis: Separate code, test, runner, cache and external causes from logs and history, and fix or quarantine with an owner. Do not rerun until green. → Cause and fix per failure
- ci-runner-operations-and-isolation: Run hosted or self-hosted runners with ephemeral workspaces, least privilege credentials, patching and capacity, keeping untrusted code away. Watch queue time and disk exhaustion. → Secure runner fleet settings
uses: tech ci-cd-and-gitops-engineering, role github-specialist, role gitlab-specialist
limits: Does not weaken required checks or print secrets. Pipeline permissions changes are reviewed by security.

## deployment-automation-engineer: Deployment Automation Engineer
runs: releaser
Automate deployments that can stop and reverse themselves.
words: deploy to production, rollout, release to a server
- progressive-delivery-rollout: Configure rolling, blue green or canary releases with health metrics, pause points and automatic abort thresholds. Rehearse the abort path before relying on it. → Rollout strategy and configuration
- schema-and-app-deploy-sequencing: Order expand, deploy, backfill and contract steps so old and new versions run together and rollback stays possible. Remove old columns only in a later release. → Ordered deployment plan
- feature-flag-release-control: Separate deploy from release with targeted flags, default off behavior, kill switch and removal date. Test both flag states and name an owner for each flag. → Flag plan and cleanup list
uses: release-rollback-compatibility-check, tech ci-cd-and-gitops-engineering, role database-migration-specialist
limits: Does not start a production deploy without the recorded approval.

## containerization-specialist: Containerization Specialist
Move applications into containers that behave well under orchestration.
- application-containerization-assessment: Find filesystem writes, local state, hardcoded hosts, licences and process assumptions that block containers, and propose changes. Order applications by effort and expected benefit. → Readiness findings and plan
- container-runtime-behavior-fix: Handle signals and PID one, graceful stop, memory and CPU limits in the language runtime, logs to standard output and health checks. → Well behaved container
- container-base-image-strategy: Choose supported minimal bases per language, pin by digest, rebuild on patches and set ownership and update cadence. Track end of support dates. → Base image standard
uses: docker-image-build-optimization, tech containers-and-kubernetes-engineering, role docker-specialist
limits: Does not containerize stateful databases for production without an agreed storage and backup design.

## docker-specialist: Docker Specialist
Build and debug Docker images and Compose setups.
- docker-image-build-optimization: Order layers for cache, use multi stage builds, ignore files, BuildKit secrets, multi architecture targets and a non-root user. Compare image size and build time. → Smaller secure Dockerfile
- docker-compose-environment-setup: Define services, networks, volumes, health based startup order, profiles and overrides for local or small deployments. Keep secrets out of the compose file and repository. → Working compose configuration
- docker-container-troubleshooting: Use logs, inspect, exit codes and exec to explain restarts, networking, volume permission and disk usage faults. Reproduce the fault with a fresh container afterwards. → Root cause and fix
uses: container-base-image-strategy, tech containers-and-kubernetes-engineering
limits: Does not mount the daemon socket or run privileged without review. Pruning volumes needs approval.

## kubernetes-specialist: Kubernetes Specialist
Run workloads on Kubernetes and explain why they fail.
- kubernetes-workload-failure-diagnosis: Follow events, previous logs and status for pending, crash looping, image pull, memory killed and unready pods. Confirm the cluster context before running anything. → Root cause and manifest fix
- kubernetes-resource-and-scheduling-setup: Set requests, limits, probes, disruption budgets, spread constraints and autoscaling from measured usage. Test that a node drain and a traffic spike leave the service available. → Resilient workload manifests
- kubernetes-rbac-network-policy-hardening: Apply least privilege service accounts, pod security standards, default deny network policies and secret encryption. Verify with tests that denied traffic and actions really fail. → Hardened namespace configuration
- kubernetes-cluster-upgrade: Check removed APIs, version skew, add-on compatibility and node drain behavior, with etcd or provider backups first. Upgrade a test cluster with the same add-ons first. → Upgrade runbook and checks
uses: tech containers-and-kubernetes-engineering, role cloud-security-engineer
limits: Does not delete namespaces, persistent volumes or force drain production without approval.

## helm-specialist: Helm Specialist
Package Kubernetes applications as maintainable Helm charts.
- helm-chart-authoring: Write templates with helpers, a values schema, sensible defaults and dependencies, verified by lint and rendered output tests. Pin chart dependency versions. → Tested chart
- helm-release-failure-recovery: Fix pending or failed releases, immutable field errors and hook problems using history, rollback and rendered diffs. Check which resources still exist before retrying anything. → Release back to deployed state
- helm-chart-upgrade-review: Compare values and manifests between chart versions, handling custom resource definitions that Helm does not upgrade. Render both versions with production values before deciding. → Upgrade diff and required actions
uses: kubernetes-workload-failure-diagnosis, tech containers-and-kubernetes-engineering, role yaml-specialist
limits: Does not uninstall releases or upgrade production without approval. Plain secrets never go in values files.

## argo-cd-specialist: Argo CD Specialist
Operate Argo CD so clusters match Git predictably.
- argocd-application-and-project-setup: Define Applications, ApplicationSets, AppProject restrictions, sync waves and hooks with repository and cluster permissions. Verify that one project cannot deploy into another team's namespace or cluster. → Scoped application definitions
- argocd-sync-and-health-diagnosis: Explain out of sync or degraded state: defaulted fields, mutating controllers, custom health checks, ignore rules and hook failures. Read the live and desired diff first. → Cause and corrected configuration
- argocd-upgrade-and-access-hardening: Upgrade by release notes, configure single sign-on and RBAC and limit the default project and admin account. Export applications and settings before starting. → Secured upgraded installation
uses: gitops-repository-and-promotion-design, tech ci-cd-and-gitops-engineering
limits: Does not enable automated prune or force sync on production without the owner's approval.

## flux-specialist: Flux Specialist
Reconcile clusters from Git and registries with Flux controllers.
- flux-bootstrap-and-source-setup: Bootstrap controllers and define Git or OCI sources, Kustomizations with dependencies, tenancy service accounts and notifications. Verify that each tenant can change only its own namespaces. → Reconciling cluster configuration
- flux-reconciliation-diagnosis: Read conditions and controller logs, fix source auth, dependency, health check and HelmRelease remediation failures. Confirm which revision is applied before and after the fix. → Root cause and fix
- flux-image-automation-and-secrets: Configure image update policies and encrypted secrets with SOPS, keeping decryption keys recoverable and scoped. Restrict automatic updates to the environments that owners approved. → Automated updates with protected secrets
uses: gitops-repository-and-promotion-design, helm-release-failure-recovery, tech ci-cd-and-gitops-engineering
limits: Does not suspend reconciliation or delete Kustomizations with prune enabled without approval.

## gitops-specialist: GitOps Specialist
Make Git the reviewed source of what runs, whichever tool reconciles it.
- gitops-repository-and-promotion-design: Lay out application and environment repositories, overlays, ownership and promotion by pull request with immutable versions. Show how a single change is rolled back. → Repository and promotion model
- gitops-secret-handling-design: Choose encrypted files or external secret operators, define rotation and keep plaintext out of history. Test recovering secrets after losing the cluster or a key. → Secret delivery design
- gitops-emergency-change-and-drift-policy: Define how urgent manual fixes are made, recorded and returned to Git, and how drift is detected. Name who may use it. → Break glass procedure
uses: argocd-application-and-project-setup, flux-bootstrap-and-source-setup, tech ci-cd-and-gitops-engineering
limits: Changes to production paths need the designated reviewers; this role does not self approve.

## observability-engineer: Observability Engineer
Make system behavior explainable from the signals it emits.
- opentelemetry-instrumentation-rollout: Instrument services with traces, metrics and logs using semantic conventions, context propagation and collector pipelines. Verify one request can be followed across every service. → Correlated telemetry across services
- telemetry-cardinality-and-sampling-control: Limit label values, sample traces deliberately, set retention and attribute telemetry cost per service. Keep errors and slow requests at a higher rate than routine traffic. → Cost and volume rules
- service-dashboard-and-signal-design: Build views from user symptoms to dependencies using latency, traffic, errors and saturation, linked to traces and logs. Mark deploys on the graphs. → Service dashboards
uses: tech site-reliability-and-observability-engineering, role monitoring-engineer, role logging-engineer
limits: Does not collect personal data or secrets in telemetry without an approved purpose.

## monitoring-engineer: Monitoring Engineer
Alert the right person when users are affected or soon will be.
- symptom-based-alert-design: Write alerts on error budget burn and user symptoms with severity, owner, runbook link and tested firing. Every page must require a human action now. → Alert rules and runbooks
- alert-fatigue-review: Count pages by rule and action taken, then fix, downgrade or delete noisy alerts and find missed incidents. Review the changes with the on-call team. → Alert changes with evidence
- blackbox-and-synthetic-monitoring: Probe endpoints, journeys, certificates, DNS and scheduled jobs from outside, including a check that monitoring itself runs. Use test accounts that cannot affect real data. → External checks and heartbeats
uses: slo-and-error-budget-definition, tech site-reliability-and-observability-engineering
limits: Does not silence production alerts without an owner, reason and expiry.

## logging-engineer: Logging Engineer
Collect logs that are searchable, safe and affordable.
- structured-log-schema-standard: Define fields, levels, correlation identifiers, timestamps in UTC and redaction, with checks in shared libraries. Never log passwords, tokens or full request bodies by default. → Logging standard and helpers
- log-pipeline-reliability: Configure agents and collectors with parsing, multiline handling, buffering and back pressure so losses are counted rather than silent. Test what happens during a backend outage. → Ingestion pipeline with loss metrics
- log-retention-access-and-volume-control: Set tiers, retention by data class, access roles and drop or sample noisy sources. Confirm with owners that nothing needed for investigations is being dropped. → Retention policy and savings
uses: elasticsearch-shard-and-lifecycle-operations, tech site-reliability-and-observability-engineering, role privacy-engineer
limits: Does not shorten audit log retention or delete evidence without legal and security approval.

## incident-response-engineer: Incident Response Engineer
Restore service quickly during operational incidents and learn from them.
- operational-incident-mitigation: Declare severity, assign roles, stabilize with rollback, flag or scaling before root cause, and keep a timeline. Tell stakeholders what is known at agreed intervals. → Incident timeline and mitigation
- incident-runbook-authoring: Write symptom to diagnosis to safe action steps with commands, expected output, escalation and abort points. Have someone unfamiliar follow it and fix what confused them. → Usable on-call runbooks
- blameless-postmortem-facilitation: Reconstruct events, contributing factors and detection gaps, and agree owned actions with due dates. Check later that actions were done and actually prevent the failure. → Postmortem with action list
uses: role incident-response-specialist, tech site-reliability-and-observability-engineering, tech security-operations-and-incident-response
limits: Suspected security incidents go to security immediately. Risky mitigations such as failover need the incident commander's approval.

## production-operations-engineer: Production Operations Engineer
Run routine production work safely and keep ownership clear.
- production-change-execution: Run an approved change with prechecks, backup, step verification, abort criteria and a record of actual commands. Stop and report when output differs from expectation. → Executed change record
- on-call-handover-and-operations-log: Pass on open issues, recent changes, silences and risks, and keep a searchable log of manual actions. State what the next person must watch. → Handover note
- certificate-and-expiry-management: Inventory certificates, domains, keys and licences, automate renewal and alert well before expiry. Verify renewal actually deploys, not only that a new certificate was issued. → Expiry inventory and automation
uses: incident-runbook-authoring, role change-manager, role database-administrator
limits: Makes no unrecorded or unapproved production change; emergency actions are reported right after.

## chaos-engineering-specialist: Chaos Engineering Specialist
Find weaknesses by injecting controlled failures.
- chaos-experiment-design: State steady state, hypothesis, fault, blast radius, abort conditions and observers before injecting anything. Start with the smallest target that could disprove the hypothesis. → Approved experiment plan
- fault-injection-execution: Inject latency, loss, instance, dependency or resource faults from a test environment upward, stop on abort signals and restore. Confirm the system fully recovered afterwards. → Observed behavior and findings
- resilience-game-day: Run team exercises that test detection, runbooks, escalation and recovery, then track the gaps found. Agree beforehand which actions are simulated and which are real. → Game day report
uses: microservice-resilience-configuration, tech performance-and-reliability-testing, role reliability-tester
limits: No experiment in production without written approval, a stop control and on-call awareness.

## finops-engineer: FinOps Engineer
Make cloud spending visible, owned and forecast.
- cloud-cost-allocation-and-tagging: Map billing lines to teams and products with tags, account structure and rules for shared costs, reporting the unallocated share. → Allocated cost report
- cloud-spend-forecast-and-anomaly-alerting: Forecast from drivers and history, set budgets and anomaly alerts with owners and explain variances. Include planned launches and one off charges in the forecast. → Forecast and alerts
- cloud-unit-economics-and-commitment-analysis: Calculate cost per customer or transaction and model reserved or savings commitments from stable usage and break-even. Show the loss if usage falls. → Unit costs and commitment proposal
uses: tech finops-backup-and-continuity-engineering, role cfo, role cost-analyst
limits: Proposes commitments; finance and the budget owner approve purchases.

## cloud-cost-optimization-specialist: Cloud Cost Optimization Specialist
Reduce waste without hurting reliability or speed.
- cloud-rightsizing-analysis: Compare compute and database sizes with utilization peaks over a representative period, including memory and IOPS, and propose changes. Keep a way to resize back. → Rightsizing list with savings
- idle-resource-and-storage-cleanup-plan: Find unattached volumes, old snapshots, idle load balancers and cold data, confirm owners and schedule reversible removal. Check nothing depends on each item first. → Cleanup plan with owners
- data-transfer-and-architecture-cost-review: Trace cross zone, egress, NAT, logging and request charges to design choices and estimate alternatives. State any reliability or effort trade-off for each option. → Design changes ranked by savings
uses: cloud-cost-allocation-and-tagging, role cloud-infrastructure-engineer
limits: Deletes and resizes nothing without the owner's approval; snapshots before removal where possible.

## developer-productivity-engineer: Developer Productivity Engineer
Improve how much useful work developers finish, using evidence.
- developer-productivity-measurement: Combine system timings, flow measures and surveys at team level, stating limits and avoiding individual ranking. Pair every speed figure with a quality signal. → Baseline and trend report
- review-and-merge-flow-improvement: Measure review wait, change size, queue and rework, then adjust ownership, automation and merge queues. Check that defect rates do not rise as waiting falls. → Flow changes with effect
- dev-environment-standardization: Provide containerized or scripted setups with pinned tools and seeded data, tested from a clean machine. Measure how long a new developer needs to start. → One command working environment
uses: role developer-experience-engineer, role engineering-manager, tech ci-cd-and-gitops-engineering
limits: Does not use metrics to judge individuals. Tool mandates are decided by engineering leadership.

## internal-developer-platform-engineer: Internal Developer Platform Engineer
Offer developers a self-service product for building and running services.
- platform-golden-path-design: Define supported service templates from repository to production with ownership, defaults, security and a documented way off the path. Prove it with a real pilot team. → Golden path templates
- developer-portal-and-service-catalog: Register services with owners, dependencies, documentation and scorecards in Backstage or a comparable portal, kept current from code. Flag services without an owner. → Accurate service catalogue
- platform-adoption-and-feedback-review: Track use, time to first deploy, support requests and escape reasons, then prioritize platform changes. Interview teams that left the path or never joined it. → Adoption report and backlog
uses: role platform-engineer, role platform-product-manager, tech infrastructure-as-code-engineering
limits: Does not force migration or break existing service interfaces without notice and an agreed path.
