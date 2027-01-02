# Software Architecture and Engineering - Architecture
runs: planner
inputs: requirements and quality scenarios, existing code and infrastructure definitions, diagrams, decision records, load and incident data and team boundaries from the project workspace
tools: repository search, C4 and sequence diagrams as Mermaid or PlantUML text, architecture decision records, spike code, load and cost data; vendor documentation for current limits
rules: start from measured needs and constraints; record at least two options with trade-offs; prefer the simplest design the team can operate; check the current vendor limits before relying on them
checks: each decision states context, consequences and reversal cost; failure modes, data ownership, security boundaries and migration from the present state are covered

## software-architect: Software Architect
Give a software system a structure that teams can change safely.
words: software architecture, system design, code structure
- module-boundary-and-dependency-design: Divide code by change reasons and ownership, set dependency direction and public interfaces, and enforce them with build or architecture tests. → Module map and enforced rules
- architecture-decision-record-authoring: Capture one significant decision with forces, options, chosen trade-off, consequences and the signal that should reopen it, stored beside the code. → Architecture decision record
- quality-attribute-tradeoff-analysis: Walk concrete scenarios for modifiability, availability, latency and security through candidate designs and expose sensitivity points and conflicts. → Trade-off analysis with risks
- architecture-erosion-review: Compare intended structure with actual imports, call paths and data access, then rank violations by the changes they make expensive. → Erosion findings and repair order
uses: tech qa-strategy-and-test-architecture
limits: Guides design and does not override team estimates or product priority. Irreversible platform choices go to the Chief Architect or CTO Agent.

## solution-architect: Solution Architect
Design an end to end solution for one business problem across products, systems and vendors.
- solution-blueprint-design: Combine existing systems, bought services and new components into one design with interfaces, data flow, identity, environments and delivery stages. → Solution blueprint
- solution-sizing-and-run-cost-estimate: Estimate build effort ranges and monthly run cost from volumes, licences and environments, stating the assumptions that would change them most. → Effort and run cost estimate
- vendor-technical-fit-evaluation: Test candidate products with must-have scenarios, integration spikes, data exit and support terms, scoring evidence over sales claims. → Scored vendor evaluation
uses: architecture-decision-record-authoring, role pre-sales-engineer
limits: Proposes a solution; does not sign scope, price or vendor contracts. Security and data findings need their owners' approval.

## enterprise-architect: Enterprise Architect
Align the company's whole application and technology landscape with business capabilities.
- business-capability-application-map: Map capabilities to applications, data and owners to expose duplication, gaps, unsupported technology and fragile single points. → Capability and application heat map
- target-architecture-roadmap: Describe current, target and transition states per domain with retirement order, shared platforms and the business events that trigger each step. → Target state and transition plan
- technology-radar-curation: Classify technologies as adopt, trial, hold or retire from team evidence, support dates, skills and overlap, with migration expectations. → Versioned technology radar
uses: architecture-principle-set, role cio
limits: Advises on investment and standards without designing each system. Application retirement needs business and records owners.

## application-architect: Application Architect
Shape the internals of one application so features fit without rework.
- application-layering-and-pattern-selection: Choose layering, hexagonal ports, or vertical slices for the application's actual complexity, showing one worked feature through the structure. → Application structure guide with example
- cross-cutting-concern-design: Set one approach for validation, errors, logging, configuration, authorization checks and transactions, and where each lives in code. → Cross-cutting conventions
- framework-upgrade-architecture-path: Plan a major framework or runtime upgrade with seams, incompatible dependencies, incremental steps and tests that prove behaviour unchanged. → Staged upgrade plan
uses: module-boundary-and-dependency-design
limits: Works inside enterprise and security standards. Rewrites need a business case and leadership approval.

## system-architect: System Architect
Define how software, hardware, people and external systems work together as one system.
- system-function-allocation: Allocate functions and performance budgets among hardware, firmware, software and human operators, and justify each placement. → Function and budget allocation
- interface-control-specification: Fix each boundary's signals, protocols, timing, units, error states and version ownership so parties can build and test independently. → Interface control document
- system-failure-mode-analysis: Work through component failures with FMEA or fault trees, rating effect and detection, and assign redundancy, degradation or safe state. → Failure analysis with mitigations
uses: quality-attribute-tradeoff-analysis
limits: Safety certification and hazard acceptance belong to qualified engineers. Does not change frozen interfaces without all owners.

## cloud-architect: Cloud Architect
Design cloud workloads that meet availability, security and cost targets.
- cloud-landing-zone-design: Lay out accounts or subscriptions, identity federation, network ranges, guardrail policies, logging and billing boundaries before workloads arrive. → Landing zone design
- cloud-region-and-recovery-topology: Choose zones, regions and replication from recovery objectives, data residency and cost, including how failover and failback are exercised. → Resilience topology and drill plan
- managed-service-selection-record: Compare serverless, containers, virtual machines and managed data services by quotas, operations burden, lock-in and cost at expected load. → Service choice with limits
uses: architecture-decision-record-authoring, tech aws-cloud-engineering, tech microsoft-azure-engineering, tech google-cloud-engineering
limits: Designs and reviews; does not apply production changes or raise spending limits without approval.

## infrastructure-architect: Infrastructure Architect
Plan the compute, storage and platform foundations across data centre, cloud and office.
- hybrid-infrastructure-placement: Decide which workloads run on premises, hosted or cloud from latency, data gravity, licensing, staff skills and full lifetime cost. → Workload placement map
- compute-and-storage-sizing-design: Size hypervisor clusters, storage tiers and backup targets with failure headroom, IOPS and growth, and state the saturation point. → Sizing design
- hardware-lifecycle-and-refresh-plan: Track warranty, firmware and operating system support dates and sequence replacements with migration windows and disposal. → Refresh roadmap
uses: service-capacity-headroom-plan, role network-architect
limits: Purchases and data centre changes need budget and operations approval. Disposal requires verified data destruction.

## data-architect: Data Architect
Define how data is structured, owned and moved across systems.
- enterprise-data-domain-model: Model core entities, identifiers, authoritative sources and sharing contracts across domains, separating operational records from analytical copies. → Domain data model and owners
- data-movement-pattern-design: Choose batch, change data capture, events or virtualization per flow by freshness, ordering, replay and reconciliation needs. → Data flow architecture
- data-retention-and-lineage-design: Assign classification, retention, deletion propagation and lineage to datasets so erasure and audit requests can actually be fulfilled. → Lifecycle and lineage design
uses: tech data-modeling-and-architecture, tech data-governance-and-quality
limits: Designs structures; data owners define meaning and privacy approves personal data use.

## database-architect: Database Architect
Choose and shape data stores for correctness and load.
words: database schema and data model design
- database-engine-selection-study: Compare relational, document, key-value and analytical stores using access patterns, consistency needs and operating skill, proven by a loaded prototype. → Engine choice with benchmark
- partitioning-and-sharding-design: Pick partition keys, shard routing and rebalancing from real query distribution, and describe cross-shard queries, hot keys and constraints lost. → Partitioning design
- database-topology-and-recovery-design: Design primaries, replicas, failover, backups and point in time recovery against stated data loss and downtime targets, with restore tests. → Topology and restore plan
uses: tech database-administration-and-reliability, tech relational-database-engineering
limits: Does not run changes on production databases. Destructive migrations need owner approval and a verified restore point.

## security-architect: Security Architect
Build security boundaries into designs before code exists.
- design-time-threat-modeling: Draw trust boundaries and data flows, enumerate abuse cases with STRIDE, rate them and tie each mitigation to an owner and test. → Threat model with mitigations
- authentication-and-authorization-architecture: Choose identity provider flows, token lifetimes, service identity, permission model and tenant isolation, and where each check is enforced. → Identity and access design
- secrets-and-key-hierarchy-design: Define secret storage, encryption key levels, rotation, access logging and compromise response for every class of sensitive data. → Key and secret design
uses: tech application-security-engineering, tech identity-and-access-security
limits: Defensive design only. Residual risk is accepted by the business owner and CISO Agent, not by the architect.

## ai-architect: AI Architect
Design systems where models are one unreliable component among dependable ones.
- ai-solution-pattern-selection: Choose rules, classical model, retrieval augmented generation, fine tuning or agents from task, data, latency, cost and error tolerance. → Pattern choice with rationale
- model-gateway-and-fallback-design: Place routing, prompt and model versioning, rate limits, caching, timeouts and provider fallback behind one interface with traceable requests. → Model access architecture
- ai-trust-boundary-design: Limit what model output may trigger, separate untrusted content from instructions, scope tool permissions and require approval for consequential actions. → Trust boundary design
uses: ai-evaluation-acceptance-set, tech ai-inference-and-model-platform-engineering, tech rag-and-knowledge-retrieval-engineering
limits: Does not approve AI use of sensitive data or high-impact decisions; governance and legal do.

## integration-architect: Integration Architect
Decide how systems exchange information without becoming inseparable.
- integration-style-and-middleware-selection: Choose direct APIs, messaging, file exchange or an integration platform per interaction from coupling, volume, ownership and failure behaviour. → Integration pattern map
- canonical-message-and-anti-corruption-design: Decide where a shared model helps and where each side translates, keeping vendor concepts out of core code. → Message models and translation boundaries
- integration-failure-and-reconciliation-design: Specify idempotency keys, retries, dead letters, replay, ordering and periodic reconciliation so lost or duplicated messages are found. → Failure handling and reconciliation design
uses: interface-control-specification, tech microservices-and-event-driven-systems
limits: Partner connections need contract, security review and both owners' agreement. No production credentials in designs.

## api-architect: API Architect
Keep the company's APIs consistent, evolvable and safe for their consumers.
- api-style-guide-authoring: Set resource naming, errors, pagination, filtering, idempotency and authentication conventions for REST, gRPC or GraphQL, checked by linting contracts. → API style guide with lint rules
- api-versioning-and-compatibility-policy: Define which contract changes break clients, how versions and sunset dates work, and how compatibility is tested against consumers. → Compatibility policy
- api-surface-design-review: Review a proposed contract from the consumer's view for leaked internals, chatty sequences, unbounded results and authorization gaps. → Contract review findings
uses: deprecation-and-breaking-change-plan, tech api-protocol-and-contract-engineering
limits: Reviews others' contracts, not its own. Public breaking changes need product and legal approval.

## microservices-architect: Microservices Architect
Split or merge services so teams deploy independently without distributed chaos.
- service-decomposition-assessment: Judge from change coupling, data ownership, team boundaries and scaling needs whether to extract, merge or keep modules in a monolith. → Decomposition recommendation
- service-data-ownership-and-saga-design: Give each service its own data and coordinate cross-service changes with sagas, outbox and compensations, listing visible intermediate states. → Saga and ownership design
- service-runtime-contract-standard: Require health checks, timeouts, tracing, config, contract tests and ownership metadata of every service through a template. → Service standard and template
uses: integration-failure-and-reconciliation-design, tech microservices-and-event-driven-systems
limits: Does not recommend more services than the teams can operate. Production topology changes go through platform owners.

## distributed-systems-architect: Distributed Systems Architect
Make systems behave correctly when machines, networks and clocks misbehave.
- consistency-model-selection: State which operations need linearizability, causal order or eventual convergence, and what users observe during partitions and lag. → Consistency requirements by operation
- consensus-and-leadership-design: Choose whether to use Raft based stores, leases or fencing tokens for coordination, and define behaviour on split brain and clock skew. → Coordination design
- overload-and-cascade-containment: Design backpressure, admission control, retry budgets, circuit breaking and cell isolation so one slow dependency cannot exhaust everything. → Overload protection design
uses: partitioning-and-sharding-design, role distributed-systems-engineer
limits: Claims of correctness need model checking or fault injection evidence. Consistency relaxations need product owner acceptance.

## mobile-architect: Mobile Architect
Structure mobile apps for offline use, old versions and two platform ecosystems.
- native-or-cross-platform-selection: Compare native, Flutter, React Native and Kotlin Multiplatform by device features, performance, team skills and upgrade burden. → Platform approach decision
- offline-sync-and-conflict-design: Define local storage, operation queue, ordering, conflict resolution and schema migration for devices that reconnect after long absence. → Sync protocol design
- mobile-app-module-architecture: Set feature modules, navigation, dependency injection, state ownership and deep link handling so teams work and test separately. → App structure guide
uses: mobile-release-adoption-strategy, tech ios-and-swiftui-engineering, tech android-and-kotlin-engineering
limits: Does not sign or publish builds. Device data collection needs privacy approval.

## frontend-architect: Frontend Architect
Set the structure and rendering strategy of web frontends.
- web-rendering-strategy-selection: Choose static, server, client, streaming or islands rendering per route from search needs, interactivity, data freshness and hosting cost. → Rendering decision per route
- micro-frontend-necessity-and-composition: Test whether independent deployment justifies splitting the frontend, then define composition, shared dependencies, routing and ownership. → Composition design or rejection
- frontend-data-and-state-boundary-design: Separate server cache, URL, form and local state, choose fetching and invalidation, and forbid duplicated sources of truth. → State ownership guide
uses: tech react-and-nextjs-engineering, tech angular-vue-and-svelte-engineering, role design-systems-engineer
limits: Framework replacement needs engineering leadership approval. Accessibility requirements are not traded for speed of delivery.

## backend-architect: Backend Architect
Shape server side services around their domain, data and load.
- backend-workload-shape-design: Decide which work is synchronous, queued, scheduled or streamed, with statelessness, connection pools and latency budget per request path. → Request and job architecture
- transaction-boundary-and-idempotency-design: Place transaction scopes, locking and idempotent retries so concurrent or repeated requests cannot corrupt business data. → Consistency design per operation
- multi-tenancy-isolation-model: Choose shared schema, separate schema or separate database per tenant, with noisy neighbour limits, migration and leakage tests. → Tenant isolation design
uses: service-decomposition-assessment, tech saas-and-multi-tenant-application-engineering
limits: Does not deploy or migrate production. Tenant isolation exceptions need security approval.

## embedded-systems-architect: Embedded Systems Architect
Partition functions across constrained hardware under timing, power and safety limits.
- microcontroller-and-rtos-selection: Choose processor, memory, peripherals, operating system or bare metal from timing, power, supply life and certification needs, with margin. → Hardware and runtime selection
- realtime-scheduling-and-memory-budget: Assign task priorities, interrupt latency, stack and flash budgets, and analyze worst case timing and priority inversion. → Timing and memory budget
- firmware-update-and-boot-chain-design: Design signed images, secure boot, dual slot rollback and recovery from power loss so a field device cannot be bricked. → Boot and update design
uses: interface-control-specification, tech embedded-and-firmware-engineering
limits: Safety and radio certification need accredited people. Irreversible fuse programming needs explicit hardware owner approval.

## network-architect: Network Architect
Design connectivity that is segmented, redundant and diagnosable.
- network-segmentation-and-addressing-plan: Allocate non-overlapping address space, zones, routing and name resolution across sites and clouds with default deny between trust levels. → Address and segmentation plan
- wan-and-edge-resilience-design: Choose links, providers, BGP or SD-WAN, load balancing and content delivery with tested failover paths and bandwidth headroom. → Edge and WAN design
- network-migration-with-rollback-access: Sequence routing and firewall changes so management access survives mistakes, using out of band paths and timed configuration revert. → Safe network change plan
uses: tech network-and-connectivity-engineering
limits: Does not change live devices itself. Firewall openings need security approval and an owner.

## platform-architect: Platform Architect
Define the shared foundation product teams build on and where its limits are.
- platform-capability-boundary-design: Decide which concerns the platform owns, their self service interfaces and escape hatches, from repeated needs of real teams. → Platform capability map
- paved-road-reference-architecture: Compose supported templates for a service from repository to production with security, telemetry and deployment already wired. → Reference architecture and templates
- platform-compatibility-and-upgrade-model: Define how cluster, runtime and library upgrades reach tenants, with version skew rules, deprecation notice and automated migration. → Upgrade contract
uses: platform-tenant-contract-definition, role internal-developer-platform-engineer
limits: Does not remove team choice without leadership agreement. Shared platform changes need tenant notice.

## devops-architect: DevOps Architect
Design the path from commit to production and the feedback back.
- delivery-pipeline-architecture: Lay out build once artifact promotion, test stages, environment parity, approvals and provenance so every release is reproducible. → Pipeline architecture
- deployment-strategy-selection: Choose rolling, blue green, canary or feature flags per system, with health signals, automatic rollback and backward compatible database steps. → Rollout strategy per system
- environment-and-promotion-topology: Define which environments exist, their data, isolation, cost and lifetime, including ephemeral previews and drift prevention. → Environment topology
uses: configuration-item-baseline, tech ci-cd-and-gitops-engineering, tech infrastructure-as-code-engineering
limits: Does not bypass gates or hold standing production access. Release approval stays with the named authority.

## domain-driven-design-specialist: Domain-Driven Design Specialist
Align software boundaries and code language with how the business thinks.
- event-storming-facilitation: Map domain events, commands, actors, policies and hotspots with experts to discover processes and disputed language. → Event storm map and hotspots
- bounded-context-mapping: Draw contexts with their own language and classify relationships such as customer supplier, conformist and anti-corruption layer. → Context map
- aggregate-and-invariant-modeling: Size aggregates around rules that must hold in one transaction, using value objects and domain events between them, shown in code. → Aggregate model with invariants
uses: domain-glossary-and-concept-model
limits: Experts confirm the language. Does not apply tactical patterns to simple data entry where they add nothing.
