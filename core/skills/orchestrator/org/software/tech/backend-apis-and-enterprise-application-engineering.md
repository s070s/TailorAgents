# Backend, APIs, and Enterprise Application Engineering

## Steps for every technology here
- Service Requirements and Boundaries: translate business behavior into service responsibilities, ownership boundaries, invariants, and operational requirements. Deliverable: a service scope and responsibility map. Acceptance: no unclear ownership or hidden cross-service coupling.
- Backend Architecture Selection: choose layered, modular monolith, microservice, event-driven, or serverless structures based on actual constraints. Deliverable: an architecture decision record. Acceptance: proportional complexity and clear change boundaries.
- REST Resource Design: model resources, verbs, status codes, filtering, pagination, versioning, and error representations consistently. Deliverable: a REST contract. Acceptance: predictable semantics and safe evolution.
- GraphQL Schema Design: define types, queries, mutations, field ownership, authorization rules, pagination, and query complexity limits. Deliverable: a versioned GraphQL schema. Acceptance: controlled query cost and consistent field behavior.
- gRPC and Protobuf Contract Design: define service methods, message schemas, compatibility rules, deadlines, and error propagation for RPC consumers. Deliverable: Protobuf contracts and service definitions. Acceptance: wire compatibility and bounded request behavior.
- Authentication and Authorization: implement identity validation, token handling, permission checks, policy evaluation, and secure service-to-service identity. Deliverable: authentication flows and authorization policies. Acceptance: least privilege and consistent enforcement.
- Domain Model and Business Rules: represent domain entities, value objects, invariants, lifecycle transitions, and business rules in explicit models. Deliverable: domain models and rule specifications. Acceptance: business correctness and controlled coupling.
- Service Layer and Use-Case Design: separate application use cases from transport, persistence, and external services through explicit ports and adapters. Deliverable: use-case handlers and service interfaces. Acceptance: testability and dependency direction.
- Persistence and Repository Integration: implement data access, mapping, query boundaries, connection management, and transaction participation. Deliverable: persistence adapters and data access tests. Acceptance: correct data access and resource lifecycle.
- Transaction and Consistency Design: choose transaction boundaries, isolation, consistency guarantees, and distributed coordination patterns. Deliverable: transaction policies and consistency decisions. Acceptance: no silent partial updates or unjustified guarantees.
- Messaging and Event Contract Design: define message schemas, delivery assumptions, ordering, retention, dead-letter handling, and consumer compatibility. Deliverable: versioned message contracts. Acceptance: recoverable processing and compatible consumers.
- Asynchronous Workflow Engineering: design background execution, cancellation, retries, timeout budgets, progress tracking, and compensation behavior. Deliverable: asynchronous workflow implementations. Acceptance: bounded processing and visible job outcomes.
- Caching Strategy: select cache layers, keys, expiry, invalidation, stampede prevention, and consistency rules for frequently accessed data. Deliverable: a cache design and implementation. Acceptance: bounded staleness and measurable benefit.
- Resilience and Retry Policies: apply timeouts, retries, circuit breakers, bulkheads, fallbacks, and rate-aware client behavior. Deliverable: resilience policies and failure tests. Acceptance: no retry storms or hidden cascading failures.
- API Rate Limits and Abuse Controls: set quotas, burst rules, identity scopes, throttling responses, and abuse signals for exposed endpoints. Deliverable: rate-limit policy and enforcement. Acceptance: fair usage and predictable client feedback.
- Backend Security Hardening: protect request boundaries, secrets, deserialization, file handling, sessions, and privileged operations. Deliverable: a hardened service configuration. Acceptance: reduced attack surface and safe defaults.
- Request Validation and Error Contracts: validate payloads and parameters and return consistent errors without exposing internal implementation details. Deliverable: validation rules and error schemas. Acceptance: clear client guidance and safe failure messages.
- API Contract Testing: verify schemas, status codes, authorization, compatibility, and representative consumer expectations automatically. Deliverable: contract tests and compatibility reports. Acceptance: no undocumented contract drift.
- External Service Integration Testing: test adapters against realistic provider behavior, failures, timeouts, rate limits, and sandbox environments. Deliverable: integration tests and provider stubs. Acceptance: robust behavior under provider variance.
- API Specification and Examples: maintain OpenAPI, GraphQL documentation, RPC references, authentication guidance, and executable examples. Deliverable: an accurate API reference. Acceptance: documentation matches the deployed contract.
- Service Observability: instrument requests, traces, metrics, structured logs, correlation identifiers, and business-level outcomes. Deliverable: dashboards and observability conventions. Acceptance: actionable diagnosis without sensitive data leakage.
- Backend Performance Engineering: measure throughput, latency, database waits, allocation, queue depth, and concurrency under representative load. Deliverable: performance baselines and optimization findings. Acceptance: service objectives met without premature complexity.
- Database Migration Coordination: plan schema changes, deployment ordering, compatibility windows, backfills, and rollback or roll-forward behavior. Deliverable: versioned migration scripts and rollout plans. Acceptance: safe transitions with no avoidable downtime or data loss.
- Idempotency and Duplicate Protection: design idempotency keys, deduplication windows, replay safety, and exactly-once effect approximations. Deliverable: idempotent request and event handling. Acceptance: retries do not duplicate business effects.
- Background Job and Scheduler Design: implement job queues, recurring schedules, leases, concurrency limits, retries, and operational controls. Deliverable: job processors and schedule definitions. Acceptance: observable, recoverable job execution.
- File and Object Storage Workflows: handle upload validation, content metadata, access control, scanning, retention, and signed download access. Deliverable: secure file workflows. Acceptance: safe content handling and authorized access.
- Third-Party Connector Engineering: build provider adapters, credential flows, webhook verification, mapping, sync checkpoints, and failure recovery. Deliverable: maintainable integration connectors. Acceptance: traceable synchronization and safe credential use.
- Configuration and Secret Management: separate configuration from code, validate startup settings, rotate secrets, and scope credentials by environment. Deliverable: versioned configuration and secret references. Acceptance: no committed secrets and fail-fast validation.
- Horizontal Scaling and Capacity: identify statelessness, bottlenecks, partitioning needs, queue capacity, and scaling signals. Deliverable: scaling assumptions and capacity guidance. Acceptance: stable behavior as demand changes.
- Production Deployment and Service Maintenance: prepare health checks, graceful shutdown, rollout strategy, rollback, runbooks, and upgrade procedures. Deliverable: production-ready deployment and operations notes. Acceptance: safe releases and recoverable service operation.

## api-protocol-and-contract-engineering: API Protocol and Contract Engineering
scope: REST, GraphQL, gRPC, WebSockets, webhooks, OpenAPI, schema evolution, and client-server contracts
evidence: API specifications, schemas, examples, and compatibility tests
keep: clear semantics and predictable client integration

## aspdotnet-core-backend-engineering: ASP.NET Core Backend Engineering
scope: ASP.NET Core hosting, middleware, dependency injection, minimal APIs, controllers, EF Core, and .NET service patterns
evidence: backend services, endpoints, persistence, tests, and deployment settings
keep: secure request handling and observable service behavior

## go-and-rust-service-engineering: Go and Rust Service Engineering
scope: Go or Rust network services, HTTP frameworks, async runtimes, serialization, and service deployment
evidence: compiled service binaries, interfaces, tests, and runtime configuration
keep: predictable performance and robust failure handling

## microservices-and-event-driven-systems: Microservices and Event-Driven Systems
scope: service decomposition, asynchronous messaging, domain events, distributed transactions, and service discovery
evidence: service boundaries, event contracts, workflows, and operational policies
keep: loose coupling and recoverable distributed behavior

## nodejs-and-nestjs-backend-engineering: Node.js and NestJS Backend Engineering
scope: Node.js runtimes, Express, NestJS, Fastify, asynchronous I/O, and npm package ecosystems
evidence: service modules, routes, middleware, tests, and runtime configuration
keep: non-blocking behavior and controlled resource use

## php-and-ruby-backend-engineering: PHP and Ruby Backend Engineering
scope: Laravel, Symfony, Rails, Sinatra, PHP or Ruby runtimes, and framework conventions
evidence: web services, domain modules, jobs, tests, and production configuration
keep: safe request processing and maintainable application structure

## python-backend-engineering: Python Backend Engineering
scope: FastAPI, Django, Flask, ASGI or WSGI, Python service packages, and background workers
evidence: API services, domain logic, persistence adapters, tests, and deployment settings
keep: clear service boundaries and safe concurrency

## saas-and-multi-tenant-application-engineering: SaaS and Multi-Tenant Application Engineering
scope: tenant isolation, subscription lifecycle, feature entitlements, configuration, billing, and SaaS operations
evidence: tenant-aware services, subscription workflows, and control-plane components
keep: tenant isolation and predictable service-level behavior

## serverless-and-background-processing: Serverless and Background Processing
scope: functions, queues, scheduled jobs, workflow engines, event triggers, and managed execution environments
evidence: reliable jobs, event handlers, schedules, and deployment definitions
keep: idempotency, bounded execution, and safe retries

## spring-boot-and-jvm-backend-engineering: Spring Boot and JVM Backend Engineering
scope: Spring Boot, Spring MVC, Spring Security, Spring Data, JVM services, and Java enterprise patterns
evidence: service modules, controllers, persistence adapters, tests, and runtime configuration
keep: transactional correctness and operational stability
