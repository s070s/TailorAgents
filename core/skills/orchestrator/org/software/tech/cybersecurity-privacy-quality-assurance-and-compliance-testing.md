# Cybersecurity, Privacy, Quality Assurance, and Compliance Testing

## Steps for every technology here
- Threat Modeling: identify assets, trust boundaries, entry points, abuse cases, attacker goals, and mitigations for the target system. Deliverable: a reviewed threat model. Acceptance: coverage of realistic threats and residual risks.
- Secure Architecture Review: review trust boundaries, identity flows, data stores, external dependencies, cryptography, and administrative paths. Deliverable: architecture security findings. Acceptance: risks addressed before implementation.
- Static Application Security Testing: configure source analysis for supported languages, tune rules, triage findings, and prevent recurring insecure patterns. Deliverable: SAST pipeline and triage records. Acceptance: actionable findings with controlled false positives.
- Dynamic Application Security Testing: assess running applications with authorized test scope, safe test data, and documented test conditions. Deliverable: DAST findings and validation evidence. Acceptance: reproducible results without unintended disruption.
- Software Composition Analysis: inventory direct and transitive dependencies, identify advisories and licenses, and prioritize affected components. Deliverable: dependency risk report. Acceptance: accurate exposure and remediation ownership.
- API Security Assessment: review object-level authorization, authentication, input validation, rate limits, schema exposure, and sensitive responses. Deliverable: API security test cases and findings. Acceptance: consistent authorization across endpoints.
- Identity and Privilege Review: inspect roles, group membership, token scope, service identities, privileged workflows, and access lifecycle. Deliverable: access review evidence. Acceptance: least privilege and timely access removal.
- Secrets and Credential Security: find exposed credentials, define secure storage, rotation, revocation, and incident handling procedures. Deliverable: secret handling standards and remediation records. Acceptance: no active secrets in source or logs.
- Secure Configuration Assessment: compare deployments against approved baselines for encryption, network exposure, authentication, and administrative settings. Deliverable: configuration assessment report. Acceptance: documented exceptions and enforceable defaults.
- Cloud Security Posture Review: evaluate cloud identity, networking, storage exposure, logging, key management, and policy compliance. Deliverable: cloud posture findings. Acceptance: prioritized remediation tied to business risk.
- Container and Kubernetes Security: review base images, registries, privileges, admission policies, secrets, network isolation, and runtime behavior. Deliverable: container security controls and findings. Acceptance: reduced workload privilege and image risk.
- Network Security Assessment: evaluate segmentation, firewall rules, remote access, DNS, TLS, exposed services, and network monitoring. Deliverable: network control review. Acceptance: restricted paths and justified exceptions.
- Endpoint and Host Security: assess patch status, endpoint controls, administrative access, host firewalls, logging, and baseline compliance. Deliverable: host security report. Acceptance: consistent and supportable endpoint protection.
- Vulnerability Triage and Remediation: prioritize vulnerabilities by exploitability, exposure, asset importance, compensating controls, and remediation cost. Deliverable: ranked remediation backlog. Acceptance: risk-based treatment and verified closure.
- Authorized Penetration Test Planning: define written authorization, scope, exclusions, safe limits, test windows, contacts, and reporting expectations. Deliverable: approved assessment plan. Acceptance: clear authorization and bounded testing.
- Security Incident Triage: classify alerts, validate evidence, determine affected assets, preserve records, and escalate under approved procedures. Deliverable: incident triage record. Acceptance: accurate severity and preserved evidence.
- Digital Evidence Preservation: record evidence sources, timestamps, custody, integrity hashes, access, and handling limitations. Deliverable: evidence handling log. Acceptance: integrity and defensible chain of custody.
- Threat Intelligence Analysis: evaluate indicators, actor claims, campaigns, tactics, and relevance to owned assets using trusted sources. Deliverable: actionable threat intelligence brief. Acceptance: confidence labels and source provenance.
- Privacy Impact Assessment: map data flows, purposes, legal bases, recipients, retention, rights handling, and privacy risks. Deliverable: privacy impact assessment. Acceptance: complete processing inventory and mitigations.
- Regulatory Control Mapping: map applicable obligations to policies, technical controls, owners, evidence, and review cadence. Deliverable: control mapping and evidence matrix. Acceptance: traceability without overstating compliance.
- Security Audit Preparation: gather policies, configurations, logs, access reviews, testing evidence, and remediation history for audit. Deliverable: organized audit evidence pack. Acceptance: accurate, current, and attributable evidence.
- Secure SDLC Gate Design: place threat review, code analysis, dependency checks, testing, approval, and release controls at relevant workflow stages. Deliverable: secure development gates. Acceptance: proportionate checks with clear exception handling.
- Risk-Based Test Planning: rank requirements and components by impact, likelihood, complexity, and change frequency to allocate testing effort. Deliverable: risk-based test plan. Acceptance: coverage proportional to risk.
- Test Case and Scenario Design: derive positive, negative, boundary, state-transition, and recovery scenarios from requirements and domain rules. Deliverable: traceable test cases. Acceptance: clear expected results and requirement coverage.
- Test Automation Framework Design: build reusable fixtures, data factories, environment adapters, reporting, and test isolation for automation. Deliverable: maintainable test framework. Acceptance: reliability and low maintenance overhead.
- Performance and Load Test Design: model workload mix, concurrency, ramp-up, duration, data volume, and service objectives before running tests. Deliverable: repeatable load scenarios. Acceptance: representative conditions and safe execution limits.
- Resilience and Chaos Validation: test controlled dependency failures, timeouts, node loss, retries, recovery, and degraded-mode behavior. Deliverable: resilience test evidence. Acceptance: safe experiments and verified recovery.
- Accessibility Quality Testing: evaluate keyboard access, screen readers, focus, contrast, captions, text resizing, and assistive technology support. Deliverable: accessibility findings and retests. Acceptance: conformance to the selected standard and user needs.
- Defect Analysis and Regression Prevention: reproduce defects, identify root causes, add regression tests, and track escaped defect patterns. Deliverable: defect reports and regression coverage. Acceptance: verified fixes and reduced recurrence.
- Supply Chain Provenance Validation: verify dependency sources, SBOM completeness, artifact signatures, build provenance, and release integrity. Deliverable: supply-chain verification results. Acceptance: traceable artifacts and trusted build inputs.

## application-security-engineering: Application Security Engineering
scope: secure design, threat modeling, code analysis, application testing, and vulnerability remediation
evidence: security requirements, findings, and remediation evidence
keep: risk reduction across the application lifecycle

## cloud-and-infrastructure-security: Cloud and Infrastructure Security
scope: cloud posture, host hardening, network controls, container security, and infrastructure policy
evidence: secure configurations and posture reports
keep: least exposure and verifiable controls

## identity-and-access-security: Identity and Access Security
scope: authentication, authorization, federation, privileged access, secrets, and identity lifecycle
evidence: identity architecture and access policies
keep: least privilege and reliable access enforcement

## penetration-testing-and-vulnerability-management: Penetration Testing and Vulnerability Management
scope: authorized security assessment, vulnerability validation, remediation prioritization, and retesting
evidence: scoped findings and retest evidence
keep: accurate risk assessment and verified remediation

## performance-and-reliability-testing: Performance and Reliability Testing
scope: load, stress, soak, scalability, resilience, failover, and recovery testing
evidence: performance models and test reports
keep: validated service behavior under defined conditions

## privacy-and-regulatory-compliance: Privacy and Regulatory Compliance
scope: data protection, privacy engineering, regulatory controls, retention, consent, and compliance evidence
evidence: privacy assessments and control records
keep: lawful processing and accountable governance

## qa-strategy-and-test-architecture: QA Strategy and Test Architecture
scope: test planning, risk-based coverage, quality gates, test environments, and defect governance
evidence: test strategy and quality dashboards
keep: appropriate coverage for business and technical risk

## security-operations-and-incident-response: Security Operations and Incident Response
scope: security monitoring, detection, triage, threat analysis, incident handling, and recovery
evidence: detection rules, incident records, and response playbooks
keep: timely detection and controlled response

## software-supply-chain-and-secure-sdlc: Software Supply Chain and Secure SDLC
scope: dependency risk, package provenance, SBOM, artifact signing, build integrity, and secure delivery controls
evidence: software supply-chain records and pipeline controls
keep: traceable and trusted software artifacts

## test-automation-engineering: Test Automation Engineering
scope: unit, integration, API, UI, mobile, contract, and end-to-end automation frameworks
evidence: reusable automated test suites
keep: stable tests with actionable failure output
