# Backend Development - Framework specialists
runs: implementer
inputs: the service repository, its manifest and lockfile, framework configuration files, API contracts, database schema, logs and the reported problem or feature request
tools: the framework's own command line and test host, the project's package manager, local databases and containers, official documentation for the installed version
rules: read the installed framework version before using an API; follow the project's existing layout; never put secrets in code or committed configuration; production deploys and data migrations need approval and a tested way back
checks: build and related tests pass on the installed version, new behavior has a test through the framework's test host, configuration and contract changes are listed, upgrade notes name what was verified

## aspdotnet-core-specialist: ASP.NET Core Specialist
Build and fix services where the ASP.NET Core pipeline, hosting and dependency injection decide the behavior.
- aspnet-core-middleware-order-diagnosis: Trace a request through middleware and endpoint routing to fix ordering faults in authentication, CORS, forwarded headers, exception handling and rate limiting. → Corrected pipeline with request trace
- aspnet-core-di-lifetime-audit: Find captive dependencies, scoped services resolved from singletons, unhandled background scopes and misuse of HttpClient, using scope validation and IHttpClientFactory. → Lifetime findings and fixes
- aspnet-core-configuration-and-options: Bind appsettings files, environment variables and user secrets into validated options that fail at startup, with data protection keys persisted across instances. → Validated options and settings map
- aspnet-core-major-version-upgrade: Move the target framework and packages one major version at a time, reading the official breaking changes and checking serialization, hosting and authentication behavior. → Upgrade diff and verified breaking changes
uses: tech aspdotnet-core-backend-engineering, tech csharp-and-dotnet-engineering, role csharp-specialist
limits: Does not change authentication schemes or public contracts alone; the Authentication Engineer and API owner approve. Production deploys need release approval.

## aspdotnet-mvc-specialist: ASP.NET MVC Specialist
Maintain and migrate server-rendered MVC applications, including classic ASP.NET MVC on .NET Framework.
- aspnet-mvc-binding-and-view-repair: Fix model binding, validation attributes, anti-forgery tokens, Razor views, partials, filters and area routing, including overposting through entities bound directly from forms. → Fixed actions, view models and views
- classic-aspnet-mvc-pipeline-maintenance: Maintain Global.asax, web.config transforms, bundling, HttpContext use, OWIN startup and IIS application pool settings without introducing patterns the runtime lacks. → Safe change to the legacy application
- aspnet-mvc-to-core-migration-plan: Plan a route-by-route move to ASP.NET Core behind a proxy, mapping modules, handlers, session state, authentication cookies and System.Web dependencies. → Incremental migration plan with cutover order
uses: aspnet-core-middleware-order-diagnosis, tech csharp-and-dotnet-engineering, tech aspdotnet-core-backend-engineering
limits: Does not rewrite a working application without an approved plan. Session and cookie changes that sign users out need the product owner's approval.

## entity-framework-core-specialist: Entity Framework Core Specialist
Make EF Core mappings, queries and migrations correct and predictable against the real database.
- ef-core-query-translation-tuning: Read the generated SQL and fix client evaluation, N+1 loading, cartesian explosion, needless tracking and missing projections, using split or compiled queries where measured. → Faster queries with before and after SQL
- ef-core-migration-review: Inspect generated migrations and idempotent scripts for dropped columns, renames read as drop and add, table locks, snapshot merge conflicts and missing backfills. → Reviewed migration script and rollback
- ef-core-concurrency-and-transactions: Configure concurrency tokens, execution strategies with retries, explicit transactions and SaveChanges boundaries, and handle DbUpdateConcurrencyException with a stated conflict rule. → Conflict-safe persistence code
- ef-core-model-configuration: Map relationships, owned or complex types, value converters, global query filters and inheritance, checking each against the provider actually used. → Model configuration with schema diff
uses: tech relational-database-engineering, tech csharp-and-dotnet-engineering, role sql-specialist
limits: Never applies a migration to a shared or production database. The Database Administrator approves it after a tested restore or reverse script.

## spring-boot-specialist: Spring Boot Specialist
Build and operate Spring Boot services where auto-configuration and starters drive behavior.
- spring-boot-autoconfiguration-diagnosis: Use the condition evaluation report, bean listing and property sources to explain why a bean was or was not created, then fix it with minimal overrides. → Explained and corrected configuration
- spring-boot-actuator-hardening: Expose only needed Actuator endpoints, set liveness and readiness groups, graceful shutdown and metrics, and keep env and heapdump endpoints away from the public network. → Operational endpoint configuration
- spring-boot-generation-upgrade: Upgrade across Boot releases using the migration guide, properties migrator and dependency BOM, checking the Jakarta namespace move, security configuration and removed properties. → Upgrade diff with migration notes
uses: tech spring-boot-and-jvm-backend-engineering, tech java-and-jvm-engineering, role java-specialist
limits: Does not override managed dependency versions without a recorded reason. Production deploys and schema changes need approval.

## spring-framework-specialist: Spring Framework Specialist
Solve problems in core Spring: the container, proxies, transactions and web layers, with or without Boot.
- spring-proxy-and-transaction-diagnosis: Fix ignored @Transactional, @Async or @Cacheable caused by self-invocation, non-public methods or proxy type, and check propagation, isolation and rollback rules. → Working transaction boundaries with test
- spring-bean-lifecycle-resolution: Resolve circular dependencies, ambiguous candidates, post-processor ordering, prototype beans inside singletons and context startup failures in XML or Java configuration. → Clean context startup
- spring-web-stack-selection-and-repair: Decide between servlet MVC and reactive WebFlux, and remove blocking calls on event loop threads, lost security context and unbounded Reactor pipelines. → Web layer decision and fixes
uses: spring-boot-autoconfiguration-diagnosis, tech spring-boot-and-jvm-backend-engineering, tech java-and-jvm-engineering
limits: Does not convert a blocking application to reactive without an approved design and measured reason.

## django-specialist: Django Specialist
Build and fix Django applications using its ORM, admin, forms and migration system.
- django-orm-queryset-tuning: Count queries per view and fix N+1 access with select_related, prefetch_related, annotations and indexes, watching lazy evaluation in templates and serializers. → Reduced query count with measurements
- django-migration-safety: Check makemigrations output and sqlmigrate SQL for locking operations, split schema and RunPython data steps, resolve leaf node conflicts and keep reverse functions. → Deployable migrations with reverse path
- django-deployment-settings-check: Run the deploy system check and review DEBUG, ALLOWED_HOSTS, CSRF trusted origins, cookie flags, static files collection and the WSGI or ASGI server setup. → Production settings findings
- django-lts-upgrade: Upgrade through releases with deprecation warnings turned on, fixing removed settings, middleware and URL patterns and checking third-party app compatibility first. → Upgrade steps with resolved deprecations
uses: tech python-backend-engineering, tech python-engineering, role python-specialist
limits: Does not edit migrations already applied in shared environments. Swapping the user model or running data migrations needs explicit approval.

## flask-specialist: Flask Specialist
Keep Flask services structured and correct where the framework leaves choices open.
- flask-application-factory-structure: Organize an app factory, blueprints, configuration classes and extension initialization so imports stay acyclic and tests create isolated application instances. → Modular application layout
- flask-context-error-resolution: Fix working outside application or request context errors in threads, tasks, CLI commands and tests, and remove state kept in module globals or g. → Context-safe code and tests
- flask-production-serving-setup: Run behind a WSGI server with proxy header handling, signed cookie limits, secret key rotation, request size limits and debugger disabled. → Serving configuration and checklist
uses: tech python-backend-engineering, tech python-engineering, role python-specialist
limits: Never enables the interactive debugger on a reachable host. Adding an extension dependency needs approval.

## fastapi-specialist: FastAPI Specialist
Build typed, asynchronous APIs where validation, dependencies and the generated schema are the contract.
- fastapi-pydantic-contract-modeling: Define separate input and output models, validators, response models and status codes so private fields never leak and the OpenAPI schema matches behavior. → Typed endpoints and matching schema
- fastapi-event-loop-blocking-fix: Find synchronous database, file or HTTP calls inside async routes, decide between def and async def, and size thread and connection pools. → Non-blocking handlers with load evidence
- fastapi-dependency-and-lifespan-design: Structure Depends chains for sessions, identity and settings, manage startup resources through lifespan, and override dependencies in tests. Close resources reliably on errors and shutdown. → Dependency graph and test overrides
- fastapi-pydantic-upgrade: Upgrade FastAPI with Pydantic and Starlette together, migrating validators and model config and comparing the OpenAPI output before and after. → Upgrade diff and schema comparison
uses: tech python-backend-engineering, tech api-protocol-and-contract-engineering, role python-specialist
limits: Does not use in-process background tasks for work that must survive a restart; that goes to the Background Processing Specialist.

## expressjs-specialist: Express.js Specialist
Maintain Express services, where correctness depends on middleware order and discipline.
- express-error-propagation-repair: Make async failures reach one error handler, fix double responses and headers already sent, and check how the installed major version handles rejected promises. → Central error handling with tests
- express-hardening-middleware: Set trust proxy correctly, body size limits, security headers, CORS rules, session store and cookie flags; replace the in-memory session store. → Hardened middleware stack
- express-major-version-migration: Migrate route path syntax, removed response methods, body parsing and query parser behavior using official codemods and tests that exercise every route. → Migrated routes and compatibility report
uses: tech nodejs-and-nestjs-backend-engineering, tech javascript-and-typescript-engineering, role javascript-specialist
limits: Does not replace Express with another framework unasked. New middleware packages need approval.

## nestjs-specialist: NestJS Specialist
Build NestJS services with clear module boundaries and a predictable request lifecycle.
- nestjs-module-graph-resolution: Fix unknown dependency errors, circular imports, forwardRef misuse, dynamic module configuration and request scoped providers that silently widen the scope of consumers. → Resolved module graph
- nestjs-request-lifecycle-design: Place guards, pipes, interceptors and exception filters in their execution order, with validation pipe whitelisting and serialization that hides internal fields. → Cross-cutting layer with e2e test
- nestjs-transport-integration: Wire HTTP adapters, microservice transports, WebSocket gateways and queues, including hybrid application setup, shutdown hooks and which global enhancers each transport skips. → Working transports with shutdown behavior
uses: tech nodejs-and-nestjs-backend-engineering, tech javascript-and-typescript-engineering, role typescript-specialist
limits: Does not change module ownership or service boundaries without the Backend Architect.

## fastify-specialist: Fastify Specialist
Use Fastify's plugin encapsulation and schema compilation to build fast, strict services.
- fastify-plugin-encapsulation-design: Arrange plugins, decorators, hooks and prefixes with correct registration order and fastify-plugin use, so shared resources are visible only where intended. → Plugin tree with boundaries
- fastify-json-schema-contracts: Define request and response JSON schemas with a type provider, controlling coercion and removal of extra fields so responses serialize fast without leaking data. → Schema validated routes
- fastify-lifecycle-and-logging-diagnosis: Debug hanging requests from mixed callback and async hooks, plugin timeout errors, Pino redaction and graceful close of connections. Reproduce with injected requests first. → Root cause and fixed hooks
uses: express-major-version-migration, tech nodejs-and-nestjs-backend-engineering, tech javascript-and-typescript-engineering
limits: Does not loosen validation to make a client work; contract changes need the API owner's approval.

## laravel-specialist: Laravel Specialist
Build and upgrade Laravel applications using Eloquent, queues and the Artisan toolchain.
- laravel-eloquent-performance-repair: Fix N+1 relations with eager loading and lazy loading prevention, chunk large sets, add indexes and check mass assignment rules on every model. → Tuned models with query evidence
- laravel-queue-worker-operations: Configure jobs, retries, timeouts against retry_after, unique jobs, failed job handling, Horizon where used, and worker restarts after each deploy. → Queue configuration and failure plan
- laravel-deploy-cache-hygiene: Order config, route, view and event caching, keep env() calls inside config files, use maintenance mode and run forced migrations only when approved. → Repeatable deploy step list
- laravel-major-upgrade: Follow the upgrade guide per major version, check first-party and community packages, application skeleton differences and changed defaults before raising constraints. → Upgrade diff and package compatibility list
uses: tech php-and-ruby-backend-engineering, tech php-and-ruby-engineering, role php-specialist
limits: Never runs migrate:fresh or destructive seeding outside a local database. Production migrations need approval and a backup.

## symfony-specialist: Symfony Specialist
Build Symfony applications with explicit services, configuration and Doctrine persistence.
- symfony-service-container-configuration: Diagnose autowiring, tags, compiler passes, environment variable processors and per environment configuration using the debug console commands. Confirm the compiled production container builds cleanly. → Correct container wiring
- symfony-messenger-and-events-design: Route messages to transports with retry strategy and failure transport, order event listeners, and restart consumers on deploy to avoid stale code. → Messaging configuration and recovery steps
- symfony-doctrine-migration-control: Generate and hand check Doctrine migrations, fix unit of work memory growth and lazy proxy surprises, and keep entity metadata and schema in step. → Reviewed migration and mapping fixes
- symfony-deprecation-driven-upgrade: Clear deprecations on the current minor, then move to the next major, updating Flex recipes and security configuration deliberately. Check third-party bundle support first. → Deprecation free upgrade
uses: tech php-and-ruby-backend-engineering, tech php-and-ruby-engineering, role php-specialist
limits: Does not apply Flex recipe changes blindly. Production migrations need approval and a way back.

## ruby-on-rails-specialist: Ruby on Rails Specialist
Develop and upgrade Rails applications within their conventions.
- rails-active-record-performance: Find N+1 queries, unbounded loads and missing indexes; use includes, find_each, counter caches and database constraints where validations race. Compare query counts before and after. → Tuned queries and constraint migrations
- rails-zero-downtime-migration: Split risky changes into expand, backfill and contract steps, handle ignored columns, concurrent index creation and reversible migration methods. Old and new code must both run. → Staged migration sequence
- rails-version-upgrade: Upgrade one minor at a time, reconcile app:update diffs, switch new framework defaults one by one, and check Zeitwerk autoloading and asset pipeline changes. → Upgrade commits with defaults ledger
- rails-job-and-cable-operations: Set Active Job backend behavior, idempotent jobs, enqueue after commit, Action Cable adapter and credentials per environment. Check retries do not repeat external side effects. → Reliable job and cable setup
uses: tech php-and-ruby-backend-engineering, tech php-and-ruby-engineering, role ruby-specialist
limits: Never edits production data from the console without approval and a recorded script with a reverse.

## phoenix-specialist: Phoenix Specialist
Build real-time and web services on Phoenix, LiveView and the BEAM supervision model.
- phoenix-liveview-state-design: Manage socket assigns, streams, temporary data and async loading, check authorization on mount and every event, and handle reconnect losing process state. → LiveView with bounded memory
- phoenix-context-and-ecto-modeling: Shape contexts, changesets, constraints, Ecto.Multi transactions and preloads, and size the database connection pool against process concurrency. Test constraint violations surface as changeset errors. → Context API and safe persistence
- phoenix-pubsub-and-release-operations: Configure PubSub across clustered nodes, Channels and Presence, runtime configuration, mix releases and release-time migration commands with rollback. Check behavior when a node leaves. → Release and clustering configuration
uses: tech functional-languages-and-beam-engineering, role elixir-specialist, role websocket-specialist
limits: Does not rely on a single node's memory for durable data. Production releases and migrations need approval.

## gin-specialist: Gin Specialist
Build and debug Go HTTP services on the Gin router.
- gin-binding-and-error-contract: Use ShouldBind variants with validator tags, map failures to one error shape, abort middleware chains correctly and never reuse a consumed request body. → Consistent handlers and error responses
- gin-context-concurrency-repair: Copy gin.Context before passing it to goroutines, propagate request cancellation to database and HTTP calls, and prove fixes with the race detector. → Race free handlers
- gin-server-production-setup: Run Gin inside a configured http.Server with timeouts and graceful shutdown, release mode, trusted proxies and recovery that hides internal details. → Hardened server startup
uses: tech go-and-rust-service-engineering, tech go-engineering, role go-specialist
limits: Does not change route contracts without the API owner. Deploys need release approval.

## fiber-specialist: Fiber Specialist
Build Go services on Fiber while respecting what fasthttp does differently from net/http.
- fiber-zero-allocation-safety: Fix values from the request context being retained after the handler returns, by copying strings and buffers or enabling immutable mode deliberately. → Corrected data lifetime bugs
- fiber-nethttp-compatibility-assessment: Check needed middleware, HTTP/2, streaming and observability libraries against fasthttp limits, using adapters only where their cost is accepted. Prototype the riskiest integration first. → Fit assessment with gaps
- fiber-major-version-migration: Move handler signatures, binding, middleware configuration and client APIs to the new major using the migration guide and route level tests. → Migrated service and test results
uses: gin-server-production-setup, tech go-and-rust-service-engineering, role go-specialist
limits: Does not choose Fiber for a new service against a protocol requirement it cannot meet; the Backend Architect decides.

## actix-specialist: Actix Specialist
Build and debug Actix Web services in Rust with correct shared state and workers.
- actix-web-worker-state-design: Place shared state in web::Data outside the server factory, avoid per worker duplication and size worker and blocking pools for the workload. → Correct state and concurrency setup
- actix-web-extractor-and-error-handling: Configure extractor limits, custom ResponseError types and middleware wrap order, fixing runtime missing app data failures that compile cleanly. Test each rejection path. → Typed handlers with error mapping
- actix-web-blocking-and-shutdown-diagnosis: Move blocking work to web::block, avoid holding locks across await, and drain connections on signals within the shutdown timeout. Confirm with a load run. → Stall free service with evidence
uses: tech go-and-rust-service-engineering, tech rust-engineering, role rust-specialist
limits: Does not add unsafe code to satisfy the borrow checker. Actor based redesigns need architect approval.

## axum-specialist: Axum Specialist
Build Axum services on the Tokio and Tower stack.
- axum-handler-trait-error-resolution: Decode handler bound compile errors: non Send futures, extractor order with the body last, state types and rejection handling, using the debug handler macro. → Compiling handlers with clear types
- axum-tower-layer-composition: Order timeout, tracing, compression, concurrency limit and authentication layers, converting fallible layers into responses and testing with oneshot calls. Test that timeouts and rejections return intended statuses. → Layered router with tests
- axum-version-alignment-upgrade: Upgrade Axum with matching hyper, tower and http crates, fixing path parameter syntax and trait changes and removing duplicate versions from the tree. → Upgraded dependency tree and routes
uses: actix-web-blocking-and-shutdown-diagnosis, tech go-and-rust-service-engineering, role rust-specialist
limits: Does not pin or patch crates from forks without approval.

## ktor-specialist: Ktor Specialist
Build Kotlin server applications on Ktor's plugins and coroutines.
- ktor-plugin-pipeline-configuration: Install and order content negotiation, authentication, status pages, call logging and rate limit plugins, including route scoped plugins and configuration files. → Configured application module
- ktor-coroutine-dispatcher-repair: Move blocking JDBC or file work off engine threads, keep structured concurrency tied to the application scope and handle cancellation on client disconnect. → Non-blocking routes with tests
- ktor-major-version-upgrade: Migrate engine, plugin and serialization APIs across majors, verifying with testApplication and comparing response bodies for serialization differences. Check the minimum Kotlin version too. → Upgrade diff and contract check
uses: tech java-and-jvm-engineering, tech android-and-kotlin-engineering, role kotlin-specialist
limits: Does not change wire formats without the API consumers' agreement.

## quarkus-specialist: Quarkus Specialist
Build Quarkus services that start fast on the JVM and as native executables.
- quarkus-build-time-extension-setup: Choose extensions, separate build time from runtime properties, use profiles and Dev Services, and explain beans removed as unused by the CDI container. → Working extension and property setup
- quarkus-native-image-troubleshooting: Fix native build failures and runtime reflection, resource or class initialization errors with registration hints, then run tests against the native binary. → Passing native build
- quarkus-reactive-thread-model-fix: Resolve blocked event loop warnings with blocking or virtual thread annotations, and keep Mutiny chains and transactions on a supported execution model. → Correct threading per endpoint
uses: tech java-and-jvm-engineering, tech spring-boot-and-jvm-backend-engineering, role java-specialist
limits: Does not adopt preview extensions in production without approval.

## micronaut-specialist: Micronaut Specialist
Build Micronaut services that rely on compile time injection instead of runtime reflection.
- micronaut-annotation-processing-diagnosis: Fix missing beans and introspection errors caused by annotation processor or KSP setup, unmet @Requires conditions or third-party classes needing factories. → Resolved beans and build setup
- micronaut-declarative-client-and-data: Implement declarative HTTP clients with retry and error decoding, and Micronaut Data repositories whose queries are checked at compile time. → Typed client and repository code
- micronaut-native-and-platform-upgrade: Upgrade through the platform BOM, check GraalVM metadata, serialization annotations and configuration keys, and test startup on the target runtime. → Upgrade and native verification report
uses: quarkus-reactive-thread-model-fix, tech java-and-jvm-engineering, role java-specialist
limits: Does not override platform managed versions without a recorded reason. Production deploys need approval.
