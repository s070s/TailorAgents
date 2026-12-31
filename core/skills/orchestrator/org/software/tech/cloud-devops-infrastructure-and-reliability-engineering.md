# Cloud, DevOps, Infrastructure, and Reliability Engineering

## Steps for every technology here
- Cloud Architecture and Landing Zone Design: design account or subscription structure, network boundaries, shared services, policies, and environment separation. Deliverable: a cloud architecture and landing-zone blueprint. Acceptance: secure defaults and scalable governance.
- Cloud Identity and Access Configuration: define identities, roles, federation, workload identities, privileged access, and credential lifecycle. Deliverable: reviewed identity and access policies. Acceptance: least privilege and traceable administrative access.
- Cloud Network Architecture: plan address spaces, subnetting, routing, private connectivity, ingress, egress, DNS, and segmentation. Deliverable: network diagrams and infrastructure rules. Acceptance: controlled traffic paths and resilient connectivity.
- Infrastructure as Code Module Design: create reusable modules with typed inputs, safe defaults, outputs, versioning, and automated validation. Deliverable: maintainable IaC modules. Acceptance: reproducible deployment and limited configuration drift.
- Configuration and Environment Management: separate environment configuration, secret references, feature settings, and deployment-specific values. Deliverable: environment configuration standards. Acceptance: consistent, secure configuration across stages.
- Container Image Engineering: build minimal images, pin base layers, manage users, scan packages, and publish signed artifacts. Deliverable: hardened container images. Acceptance: small attack surface and reproducible builds.
- Kubernetes Workload Design: configure deployments, services, ingress, probes, resource requests, limits, autoscaling, and disruption budgets. Deliverable: production-ready workload manifests. Acceptance: safe scheduling and controlled resource consumption.
- Cluster Security and Governance: apply network policies, admission controls, RBAC, workload identity, secrets handling, and policy enforcement. Deliverable: cluster security policies. Acceptance: isolation and auditable cluster administration.
- Serverless Platform Configuration: configure function triggers, execution limits, permissions, environment, networking, and deployment lifecycle. Deliverable: serverless deployment definitions. Acceptance: bounded execution and event-safe operation.
- Cloud Storage and Data Services: choose storage tiers, encryption, lifecycle policies, access patterns, replication, and data residency settings. Deliverable: storage and managed data-service configuration. Acceptance: durability, access control, and lifecycle compliance.
- Cloud Secret and Key Management: use managed secret stores and key services for access policies, rotation, encryption, and audit. Deliverable: secret and key management workflows. Acceptance: no plaintext secrets and controlled key access.
- CI Pipeline Engineering: automate build, lint, test, security scanning, artifact creation, and provenance capture for each change. Deliverable: repeatable continuous-integration workflows. Acceptance: fast feedback and trusted artifacts.
- Continuous Delivery and Promotion: promote immutable artifacts through environments with approvals, checks, release metadata, and rollback paths. Deliverable: controlled delivery pipelines. Acceptance: consistent artifact identity across environments.
- GitOps Reconciliation: manage desired infrastructure and application state in version control with review and reconciliation rules. Deliverable: GitOps repositories and sync policies. Acceptance: auditable desired state and safe drift correction.
- Autoscaling and Capacity Engineering: set scaling signals, limits, warm capacity, queue thresholds, and load forecasts for changing demand. Deliverable: scaling policies and capacity reports. Acceptance: service objectives under expected demand.
- Metrics, Logs, and Traces: instrument infrastructure and services with correlated telemetry, retention, dashboards, and access controls. Deliverable: observability pipelines and dashboards. Acceptance: useful diagnosis with controlled telemetry cost.
- SLO and Error Budget Management: define user-centered SLIs, SLO targets, error budgets, and release policies based on service risk. Deliverable: SLO definitions and reliability reports. Acceptance: targets tied to real user experience.
- Incident Response and On-Call Readiness: define severity, ownership, communication, escalation, mitigation, evidence capture, and post-incident review. Deliverable: incident playbooks and response checklists. Acceptance: rapid safe mitigation and clear accountability.
- Capacity Planning and Load Forecasting: estimate compute, memory, storage, network, and request demand from observed usage and growth scenarios. Deliverable: capacity forecasts and scaling recommendations. Acceptance: transparent assumptions and adequate headroom.
- Backup Policy and Restore Drills: set backup scope, frequency, encryption, retention, immutability, and scheduled restoration exercises. Deliverable: verified backup policy and drill evidence. Acceptance: recovery objectives demonstrated in practice.
- Disaster Recovery Architecture: design recovery regions, dependencies, failover sequence, data replication, and recovery ownership. Deliverable: disaster recovery plans and tests. Acceptance: validated recovery time and recovery point objectives.
- Host Patching and Configuration Compliance: manage operating system updates, reboot windows, configuration baselines, exceptions, and compliance evidence. Deliverable: patch plans and compliance reports. Acceptance: supported and consistently configured hosts.
- Infrastructure Hardening: reduce exposed services, secure administration paths, enforce encryption, and apply cloud or host security baselines. Deliverable: hardening configurations and verification results. Acceptance: risk reduction without undocumented service breakage.
- Cloud Cost Allocation and Optimization: tag resources, attribute spend, identify idle capacity, select commitment options, and compare cost per workload. Deliverable: cost allocation and optimization actions. Acceptance: measurable savings with reliability preserved.
- Cloud Migration Planning: assess dependencies, data movement, network changes, cutover, coexistence, rollback, and post-migration validation. Deliverable: migration waves and cutover plans. Acceptance: controlled risk and verified workload behavior.
- Hybrid and Multi-Cloud Connectivity: design identity federation, routing, DNS, encryption, monitoring, and operational ownership across environments. Deliverable: hybrid connectivity architecture. Acceptance: consistent policy and diagnosable network paths.
- Release and Rollback Engineering: select rolling, canary, blue-green, or staged deployment methods and automate rollback conditions. Deliverable: release strategies and rollback automation. Acceptance: bounded blast radius and recoverable change.
- Infrastructure Troubleshooting: correlate health signals, configuration changes, dependencies, capacity, and network paths to isolate infrastructure faults. Deliverable: root-cause analysis and corrective actions. Acceptance: evidence-backed diagnosis and prevention.
- Platform Engineering and Developer Self-Service: provide paved paths, templates, service catalogs, golden paths, and guardrails for internal product teams. Deliverable: developer platform capabilities. Acceptance: faster delivery without bypassing controls.
- Operations Runbook Engineering: write and test procedures for deployments, backups, scaling, certificate renewal, incidents, and routine maintenance. Deliverable: versioned operational runbooks. Acceptance: clear steps, ownership, and tested outcomes.

## aws-cloud-engineering: AWS Cloud Engineering
scope: AWS accounts, IAM, VPC, EC2, ECS, EKS, Lambda, S3, RDS, and cloud-native operating patterns
evidence: cloud architectures, infrastructure definitions, and operational runbooks
keep: secure configuration, resilience, and cost control

## ci-cd-and-gitops-engineering: CI-CD and GitOps Engineering
scope: build pipelines, automated tests, artifact promotion, GitOps controllers, release gates, and deployment workflows
evidence: versioned delivery pipelines
keep: traceability and safe promotion between environments

## containers-and-kubernetes-engineering: Containers and Kubernetes Engineering
scope: Docker, OCI images, Kubernetes, Helm, container registries, service meshes, and workload orchestration
evidence: container images, cluster manifests, and deployment charts
keep: isolation, portability, and operational stability

## finops-backup-and-continuity-engineering: FinOps, Backup, and Continuity Engineering
scope: cloud cost allocation, usage optimization, backup systems, disaster recovery, and business continuity technology
evidence: cost reports, recovery plans, and continuity controls
keep: budget transparency and verified recoverability

## google-cloud-engineering: Google Cloud Engineering
scope: Google Cloud projects, IAM, VPC, GKE, Cloud Run, Cloud Storage, BigQuery, and managed services
evidence: GCP architectures, infrastructure code, and operational procedures
keep: least privilege and cost-aware reliability

## infrastructure-as-code-engineering: Infrastructure as Code Engineering
scope: Terraform, OpenTofu, Pulumi, CloudFormation, Bicep, Ansible, and declarative configuration
evidence: versioned infrastructure modules and deployment plans
keep: repeatability, reviewability, and drift control

## linux-and-windows-systems-engineering: Linux and Windows Systems Engineering
scope: Linux distributions, Windows Server, system services, processes, filesystems, patching, and host configuration
evidence: hardened host configurations and administration runbooks
keep: secure operations and service availability

## microsoft-azure-engineering: Microsoft Azure Engineering
scope: Azure subscriptions, Entra ID, VNets, App Service, Functions, AKS, Storage, SQL, and Azure governance
evidence: Azure landing zones, workloads, and deployment definitions
keep: identity governance and reliable service operation

## network-and-connectivity-engineering: Network and Connectivity Engineering
scope: IP addressing, DNS, routing, firewalls, load balancing, VPNs, TLS, proxies, and hybrid connectivity
evidence: network diagrams, rulesets, and connectivity tests
keep: segmentation and predictable connectivity

## site-reliability-and-observability-engineering: Site Reliability and Observability Engineering
scope: service level indicators, objectives, alerting, telemetry, incident response, and reliability practices
evidence: SLOs, dashboards, alerts, and runbooks
keep: actionable alerts and measurable service reliability
