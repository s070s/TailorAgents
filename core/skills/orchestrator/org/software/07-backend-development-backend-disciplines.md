# Backend Development - Backend disciplines
runs: implementer
inputs: requirements, API and event contracts, service code, data model, traffic and error data, logs, traces and the reported problem
tools: the project's language and test tools, local databases, brokers and containers, protocol clients, official protocol and product documentation
rules: state the guarantees each design gives and does not give; keep secrets out of code and logs; no breaking contract change without consumer agreement; destructive data operations and production deploys need approval and a tested way back
checks: failure, retry, duplicate and timeout paths are tested, contracts match behavior, assumptions about ordering and consistency are written down

## business-logic-engineer: Business Logic Engineer
Turn business rules into code that enforces them in every entry path.
- business-rule-code-mapping: Map each approved rule to one code location and test cases, including precedence, effective dates and overlaps, and return contradictions to the rule owner before coding. → Rule to code and test map
- domain-invariant-enforcement: Place each invariant in one domain object or database constraint so APIs, jobs and imports cannot bypass it, with tests for boundary values. → Invariant map with tests
- money-and-time-rule-implementation: Implement amounts, rounding, proration, taxes inputs, calendars and time zones with decimal types and explicit rounding points, using worked examples approved by the business. → Calculation code with approved examples
- workflow-state-machine-implementation: Define allowed states, transitions, guards and side effects, reject illegal transitions and record who changed state and why. Test concurrent transitions on the same record. → State machine and transition tests
uses: role functional-analyst, role business-analyst, role domain-driven-design-specialist
limits: Does not invent or interpret policy, legal or tax rules; the business owner or qualified expert decides.

## authentication-engineer: Authentication Engineer
Prove who a user or service is, without weakening accounts.
- oidc-and-oauth-flow-implementation: Implement authorization code with PKCE or client credentials, validating state, nonce, redirect URIs, issuer, audience, signature and expiry with maintained libraries. → Working login flow and token checks
- session-and-token-lifecycle: Design cookie sessions or tokens: rotation, refresh reuse detection, logout, revocation, idle and absolute lifetime, and signing key rollover. Test that revoked sessions stop working immediately. → Session lifecycle specification and code
- password-mfa-and-recovery-flows: Build password hashing with a current memory-hard algorithm, passkeys or second factors, enumeration resistant recovery and throttled attempts. Recovery must never be weaker than sign-in. → Credential and recovery flows
uses: role identity-and-access-management-specialist, tech identity-and-access-security
limits: Never writes own cryptography and never logs credentials or tokens. Changes to sign-in or recovery need security review before release.

## authorization-engineer: Authorization Engineer
Decide what each identity may do and enforce it on every object.
- permission-model-design: Choose role, attribute or relationship based access from real use cases, and define actions, resources, tenant scope, delegation and defaults that deny. → Permission model and access matrix
- object-level-access-enforcement: Enforce checks server side on every endpoint, query, job and file, including tenant filters, so changing an identifier never exposes another record. → Enforcement layer and denial tests
- authorization-policy-testing: Test the access matrix with allowed and denied cases per role and tenant, log decisions and find endpoints with no policy at all. → Policy test suite and gaps
uses: role security-architect, tech identity-and-access-security, tech saas-and-multi-tenant-application-engineering
limits: Grants no one access to live systems. Widening a permission needs the data or product owner's approval.

## rest-api-specialist: REST API Specialist
Design HTTP resource interfaces that use the protocol correctly.
- rest-resource-model-design: Model resources, identifiers, relationships and actions that do not fit create read update delete, choosing methods by their safety and idempotency. → Resource and URI design
- http-caching-and-conditional-requests: Set Cache-Control, ETag, Vary and If-Match handling so shared caches stay correct and concurrent updates fail instead of overwriting. Authorized responses are marked private. → Cache and concurrency header rules
- rest-problem-and-long-operation-design: Define problem details errors, status code use, asynchronous operations with status resources, bulk partial failure and webhook delivery behavior. Sign webhooks and expect redelivery. → Error and async operation conventions
uses: api-breaking-change-check, tech api-protocol-and-contract-engineering
limits: Advises and specifies; the API Architect decides organization-wide standards.

## grpc-specialist: gRPC Specialist
Build service-to-service interfaces with Protocol Buffers and gRPC that evolve safely.
- protobuf-schema-evolution: Change messages without reusing or renumbering fields, reserve removed ones, handle presence and enum unknowns, and run a breaking change check. → Compatible proto change with report
- grpc-deadline-retry-and-status-design: Set and propagate deadlines, choose canonical status codes, restrict retries to safe methods and handle cancellation across service chains. Test with a slow downstream service. → Call policy per method
- grpc-streaming-and-load-balancing-fix: Handle flow control, keepalive limits and message size, and fix uneven load from long lived HTTP/2 connections with request level balancing. → Stable streams and balanced traffic
uses: tech api-protocol-and-contract-engineering, tech microservices-and-event-driven-systems
limits: Does not publish an incompatible schema without consumer agreement.

## websocket-specialist: WebSocket Specialist
Keep long-lived two-way connections correct through drops, proxies and scale.
- websocket-connection-lifecycle-design: Define authentication at upgrade, origin checks, heartbeats, close codes, reconnect with backoff and jitter, and resume from a last seen message. → Connection protocol specification
- websocket-backpressure-and-fanout: Bound per client send buffers, drop or disconnect slow consumers, and fan out across instances through a shared pub/sub with stated ordering. → Scalable broadcast design and code
- websocket-proxy-and-load-troubleshooting: Diagnose upgrade failures and idle disconnects through proxies and load balancers, and load test concurrent connections, reconnect storms and deploy draining. → Root cause and load results
uses: session-and-token-lifecycle, tech api-protocol-and-contract-engineering, role load-testing-specialist
limits: Does not claim delivery guarantees the protocol and storage do not provide. Load tests against shared systems need approval.

## event-driven-architecture-specialist: Event-Driven Architecture Specialist
Design systems that communicate through events without losing or misreading them.
- domain-event-contract-design: Name events as past facts, define envelope, keys, ownership, schema compatibility rules and what consumers may rely on. Keep secrets and needless personal data out. → Event catalog and schemas
- transactional-outbox-and-idempotent-consumer: Publish events atomically with state changes through an outbox or change capture, and make consumers safe against duplicates and reordering. → Reliable publish and consume pattern
- saga-compensation-design: Choose orchestration or choreography for multi-service flows, with timeouts, compensating actions, stuck state detection and manual repair steps. Note steps that cannot be undone. → Saga design with failure table
- event-replay-planning: Plan reprocessing or projection rebuilds, suppressing external side effects, checking old schema versions and verifying results before switching readers. State the expected ordering and duration. → Replay plan with verification
uses: tech microservices-and-event-driven-systems, role distributed-systems-architect
limits: Does not replay events into production without approval, side effect safeguards and a way back.

## message-queue-specialist: Message Queue Specialist
Operate queues and brokers so messages are delivered, retried and drained predictably.
- broker-selection-and-topology: Choose between queue and log brokers such as RabbitMQ, Kafka or cloud queues from ordering, replay and throughput needs, then define exchanges, topics, partitions and keys. → Broker choice and topology
- queue-delivery-and-dead-letter-policy: Set acknowledgement point, prefetch, visibility timeout, retry delays, dead letter routing and a safe redrive procedure for poison messages. Alert on dead letter growth. → Delivery policy and redrive runbook
- consumer-lag-diagnosis: Explain backlog growth from lag, processing time, partition skew, rebalances and broker limits, then size consumers without breaking ordering. Check retention against the time to catch up. → Lag cause and capacity fix
uses: transactional-outbox-and-idempotent-consumer, tech streaming-and-real-time-data-engineering, role streaming-data-engineer
limits: Never purges a queue, deletes a topic or shortens retention without the owner's approval and a copy or replay source.

## microservices-engineer: Microservices Engineer
Build and change services that deploy independently and tolerate each other's failures.
- microservice-resilience-configuration: Set timeouts, bounded retries, circuit breakers, bulkheads and fallbacks across a call chain so one slow dependency does not exhaust all callers. → Resilience settings with fault tests
- microservice-contract-compatibility: Verify consumer driven contracts and deployment order so each service can be released or rolled back while older versions still run. → Compatibility matrix and release order
- distributed-request-trace-diagnosis: Follow correlation identifiers and traces across services to locate latency, retry amplification, partial failure and inconsistent data. Note spans and services missing instrumentation. → Root cause with trace evidence
uses: transactional-outbox-and-idempotent-consumer, saga-compensation-design, tech microservices-and-event-driven-systems
limits: Does not create or merge services or share a database across them; the Microservices Architect decides.

## monolith-architecture-specialist: Monolith Architecture Specialist
Keep a single deployable application modular and prevent needless distribution.
- modular-monolith-boundary-enforcement: Define modules with public interfaces and owned tables, then enforce dependency direction with architecture tests or build rules. Fail the build on new violations. → Module map and enforced rules
- monolith-dependency-untangling: Find cycles, shared mutable tables and god classes from code and change history, and break them in small behavior preserving steps. → Ordered untangling plan
- service-extraction-readiness-assessment: Judge whether a module should leave the monolith from scaling, release and team evidence, listing data ownership and transaction costs. → Extract or keep recommendation
uses: role software-architect, role legacy-systems-engineer
limits: Recommends only; the architect approves any split or large restructuring.

## serverless-engineer: Serverless Engineer
Build functions and managed workflows within the limits of the chosen platform.
- serverless-function-design: Design handlers that are stateless and idempotent per trigger type, reuse connections, and check current platform limits for duration, payload and concurrency. → Function design and code
- cold-start-and-concurrency-tuning: Measure initialization time, package size and memory settings, and cap or reserve concurrency so databases and downstream services are not overwhelmed. → Measured latency and concurrency settings
- serverless-event-failure-handling: Configure retries, partial batch failure, failure destinations and recursion protection for each event source, with an alarm and redrive path. → Failure handling per trigger
uses: tech serverless-and-background-processing, role cloud-architect, role finops-engineer
limits: Does not deploy to production or raise spending limits without approval.

## background-processing-specialist: Background Processing Specialist
Run work outside requests so it finishes exactly as intended.
- background-job-idempotency-design: Make jobs safe to run twice and resume after a crash, using checkpoints, unique keys and short transactions instead of assumed single execution. → Retry safe job design
- scheduled-job-coordination: Define schedules with time zone and daylight saving behavior, overlap prevention, leader election or locks, missed run handling and heartbeats. → Schedule specification with safeguards
- long-running-batch-operations: Partition large batches, throttle against live traffic, report progress, support pause and cancel, and reconcile counts afterwards. Stop automatically when error rates or latency rise. → Controlled batch with reconciliation
uses: queue-delivery-and-dead-letter-policy, tech serverless-and-background-processing
limits: Does not run a bulk data change on production without approval, a dry run and a way to reverse it.

## caching-specialist: Caching Specialist
Use caches to cut load without serving wrong or private data.
- cache-strategy-and-invalidation: Choose cache aside, write through or precompute per data set, with keys, TTL, invalidation triggers and the staleness the business accepts. → Cache policy per data set
- cache-stampede-and-hot-key-protection: Prevent mass expiry and cold start overload with jitter, request coalescing, stale serving and replication of very hot keys. Test behavior with the cache empty. → Protected read path
- cache-correctness-audit: Check that keys include tenant, user, locale and version, that private responses are not shared, and measure hit ratio against load saved. → Leak and staleness findings
uses: http-caching-and-conditional-requests, role redis-specialist, role performance-engineer
limits: Does not cache authorization decisions or personal data without security agreement on lifetime and invalidation.

## transaction-processing-specialist: Transaction Processing Specialist
Keep multi-step changes correct under concurrency and failure.
- isolation-anomaly-analysis: Find lost updates, write skew and phantom cases for each operation under the database's actual isolation levels, and reproduce them with concurrent tests. → Anomaly list with reproducing tests
- locking-and-deadlock-resolution: Read deadlock and lock wait reports, shorten transactions, fix lock order, choose optimistic or pessimistic control and retry only whole transactions. → Deadlock fix with evidence
- ledger-and-exactly-once-effect-design: Design append only entries, balanced double entry where money moves, idempotency records and reconciliation against external systems after unknown outcomes. → Ledger and reconciliation design
uses: saga-compensation-design, tech relational-database-engineering, role database-architect
limits: Never edits posted records or balances by hand; corrections are approved compensating entries.
