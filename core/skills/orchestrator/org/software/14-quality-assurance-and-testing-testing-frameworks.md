# Quality Assurance and Testing - Testing frameworks
runs: tester
inputs: the repository with its test projects and configuration, lockfile versions, failing run output, CI logs and the behaviour to be tested
tools: the framework's runner, CLI and reporters at the version the project pins; local or containerized targets
rules: match the project's existing test layout and versions; check the current documentation for version-specific behaviour; no fixed sleeps, skipped tests or blanket retries to get green; upgrades and new packages need approval
checks: the narrowest affected tests run and pass, each new test fails when the behaviour is broken, tests pass in any order and in parallel where the runner does that by default

## xunit-specialist: xUnit Specialist
Write and repair .NET tests that follow xUnit's execution model.
- xunit-fixture-and-parallelism: Use constructor and IAsyncLifetime setup, class and collection fixtures and collection rules to share expensive resources without cross-test interference. → Fixture design and fixed tests
- xunit-theory-data-design: Feed theories with InlineData, MemberData or TheoryData that stay serializable and readable in the test explorer. → Data-driven test cases
- xunit-major-version-migration: Move a suite between xUnit major versions, updating packages, async lifetime signatures, output helpers and analyzer warnings. → Migrated passing test project
uses: role csharp-specialist, tech csharp-and-dotnet-engineering
limits: Does not switch the project to another framework or disable parallelism globally to hide shared state.

## nunit-specialist: NUnit Specialist
Use NUnit's attribute and constraint model correctly in .NET test suites.
- nunit-lifecycle-and-scope: Arrange SetUp, OneTimeSetUp, SetUpFixture and FixtureLifeCycle so instance fields are not shared unsafely between parallel tests. → Corrected fixtures
- nunit-parameterized-cases: Build TestCase, TestCaseSource, Values and Combinatorial inputs with named cases and controlled combination growth. → Parameterized tests
- nunit-constraint-assertions: Write constraint-model assertions with tolerances, collection equivalence and Assert.Multiple, and migrate classic asserts across major versions. → Clear assertions with failure messages
uses: tech csharp-and-dotnet-engineering, role csharp-specialist
limits: Keeps the project's NUnit major version unless an upgrade was asked for.

## mstest-specialist: MSTest Specialist
Maintain Microsoft's test framework suites and their runner settings.
- mstest-lifecycle-and-context: Use TestInitialize, ClassInitialize, AssemblyInitialize and TestContext correctly, with async setup and cleanup that runs after failures. → Fixed lifecycle code
- mstest-parallel-and-runsettings: Configure method or class level parallelism, DoNotParallelize, timeouts and runsettings so CI and IDE behave alike. → Runner configuration
- mstest-runner-modernization: Move legacy MSTest projects to current SDK-style packages, analyzers and Microsoft.Testing.Platform where the project wants it. → Modernized test project
uses: tech csharp-and-dotnet-engineering
limits: Changing the test platform affects CI and coverage tooling and is agreed with the pipeline owner first.

## junit-specialist: JUnit Specialist
Write and migrate JVM tests on the JUnit platform.
- junit-jupiter-extensions: Replace duplicated setup and old rules with extensions, parameter resolvers and lifecycle callbacks, using TempDir for files. → Reusable extension and tests
- junit-parameterized-dynamic-tests: Use ParameterizedTest sources, argument converters, Nested groups and TestFactory with readable display names. → Structured parameterized tests
- junit4-to-jupiter-migration: Migrate annotations, runners, rules and assertion argument order step by step, keeping the vintage engine until done. → Migrated test sources
uses: role java-specialist, tech java-and-jvm-engineering
limits: Verifies that Maven Surefire or Gradle still discovers the same tests; a silent drop in count is a failure.

## pytest-specialist: pytest Specialist
Build clean, fast Python test suites with pytest's fixtures and plugins.
- pytest-fixture-architecture: Organize conftest files, fixture scopes, yield teardown and factory fixtures so dependencies are explicit and isolated. → Fixture layout and refactored tests
- pytest-parametrize-and-marks: Use parametrize with ids, registered marks and strict marker settings, and xfail strictly with a reason. → Parametrized tests and configuration
- pytest-import-and-isolation-debug: Fix collection errors, rootdir and conftest import problems, monkeypatch targets, order dependence and xdist failures. → Root cause and fix
uses: role python-specialist, tech python-engineering
limits: Adds no plugin without approval; autouse fixtures that hide setup are kept to a minimum.

## jest-specialist: Jest Specialist
Keep JavaScript and TypeScript tests in Jest correct and fast.
- jest-module-mocking: Use jest.mock hoisting, spies, manual mocks and reset settings correctly, mocking at boundaries rather than every import. → Reliable mocked tests
- jest-transform-esm-config: Resolve transform, ESM, path alias, environment (node or jsdom) and transformIgnorePatterns failures. → Working Jest configuration
- jest-async-timer-leak-fix: Fix unawaited promises, fake timer misuse and open handles found with detectOpenHandles, without forceExit. → Clean exiting test run
uses: role typescript-specialist, tech javascript-and-typescript-engineering
limits: Snapshot updates are reviewed line by line, never accepted in bulk to pass.

## vitest-specialist: Vitest Specialist
Run tests that share the Vite pipeline, and move suites onto it safely.
- vitest-workspace-configuration: Configure projects, environments, pools, isolation and setup files so unit, DOM and browser-mode tests each run correctly. → Vitest configuration
- vitest-mocking-hoisting: Use vi.mock, vi.hoisted, spies and fake timers, handling ESM live bindings and unmockable same-module calls. → Working mocked tests
- jest-to-vitest-migration: Convert globals, mock factories, timers and configuration, then compare test counts and coverage before removing Jest. → Migrated suite with comparison
uses: role jest-specialist, tech javascript-and-typescript-engineering
limits: Replacing the runner is the team's decision; isolation is not turned off for speed without proving no leaks.

## playwright-specialist: Playwright Specialist
Write browser tests that rely on Playwright's waiting, isolation and tracing.
- playwright-locator-and-assertions: Use role and label locators with auto-retrying web-first assertions instead of CSS chains, manual waits or forced clicks. → Stable spec files
- playwright-fixtures-auth-state: Build custom fixtures, per-worker accounts and saved storageState setup projects so tests start logged in yet isolated. → Fixtures and setup project
- playwright-trace-debugging: Diagnose CI failures from traces, network and console records, separating app races from test mistakes. → Root cause with fix
- playwright-network-mocking: Stub or record third-party calls with route and HAR files while keeping at least some journeys unmocked. → Deterministic network fixtures
uses: role end-to-end-testing-specialist
limits: Closes every browser it starts; runs against production only with approved synthetic accounts.

## cypress-specialist: Cypress Specialist
Write Cypress tests that respect its command queue and browser-bound model.
- cypress-command-chain-design: Use retryable queries, cy.intercept aliases and custom commands, never assigning command results to variables or fixed waits. → Stable Cypress specs
- cypress-session-and-data-seeding: Log in once with cy.session and seed state through API calls or cy.task, keeping tests independent. → Session and seeding helpers
- cypress-component-testing: Mount framework components with real styles and providers and test behaviour below full journeys. → Component tests
uses: role end-to-end-testing-specialist
limits: States limits such as multiple tabs or origins rather than working around them unsafely; paid cloud features are not enabled.

## selenium-specialist: Selenium Specialist
Maintain WebDriver suites across browsers and grids.
- selenium-explicit-wait-hardening: Replace sleeps and mixed implicit waits with explicit conditions and handle stale elements by relocating them. → Stable WebDriver tests
- selenium-page-object-design: Model pages and components with stable locators and no assertions hidden in navigation code. → Page object layer
- selenium-grid-operation: Set up or debug Grid sessions, browser options, driver management, BiDi features and leaked sessions. → Working grid configuration
uses: role cross-browser-tester, tech test-automation-engineering
limits: Always quits sessions; does not expose a grid to untrusted networks.

## appium-specialist: Appium Specialist
Automate native, hybrid and mobile web apps on devices and emulators.
- appium-driver-capabilities-setup: Configure UiAutomator2 or XCUITest drivers, capabilities, signing and device selection for the pinned Appium version. → Reproducible session setup
- appium-locator-and-context-handling: Prefer accessibility identifiers over XPath and switch native and webview contexts and system dialogs reliably. → Stable screen objects
- appium-device-run-stability: Reset app state, manage animations, keyboards and permissions and collect device logs and video on failure. → Stable device runs with artefacts
uses: role mobile-tester, role mobile-automation-tester
limits: Test devices hold no personal data; signing certificates are handled by their owner.

## k6-specialist: k6 Specialist
Script load tests as code with k6.
- k6-scenario-executors: Choose arrival-rate or virtual-user executors, stages and tags so the script matches the workload model. → k6 test script
- k6-thresholds-and-checks: Set thresholds that fail the run on latency and error rate, knowing checks alone do not fail it. → Pass or fail criteria in script
- k6-script-resource-tuning: Parameterize data with SharedArray, discard unneeded bodies and watch dropped iterations so the generator is not the bottleneck. → Efficient script and generator notes
uses: workload-model-from-traffic, peak-load-test-run
limits: k6 is not a Node runtime; extensions and cloud execution need approval, and only authorized targets are loaded.

## jmeter-specialist: JMeter Specialist
Build and repair JMeter test plans that measure correctly.
- jmeter-plan-construction: Arrange thread groups, timers, CSV data sets, config elements and assertions with correct scoping rules. → Maintainable test plan
- jmeter-dynamic-correlation: Extract tokens and identifiers with JSON, regex or CSS extractors and replace recorded static values. → Replayable correlated script
- jmeter-non-gui-execution: Run from the command line with properties, remove heavy listeners, size the heap and produce the HTML report. → Load run results
uses: workload-model-from-traffic
limits: GUI mode is for authoring only; test plans hold no real credentials.

## gatling-specialist: Gatling Specialist
Write Gatling simulations for high-volume protocol testing.
- gatling-scenario-injection: Model journeys with feeders, pauses and open or closed injection profiles in the Java, Scala, Kotlin or JavaScript DSL. → Simulation code
- gatling-session-checks: Capture dynamic values into the session with checks and avoid blocking calls or mutable state inside actions. → Correlated correct scenarios
- gatling-assertions-report: Define assertions on percentiles and failures and read the report by request group to locate degradation. → Verdict and report analysis
uses: workload-model-from-traffic
limits: States which features need the commercial edition and does not assume them.

## locust-specialist: Locust Specialist
Express user behaviour for load tests in plain Python.
- locust-user-behaviour-modeling: Write HttpUser classes, weighted tasks, wait times, per-user setup and grouped request names with response validation. → Locustfile
- locust-distributed-run: Run master and workers, use FastHttpUser where needed and confirm CPU headroom on generators. → Distributed run setup
- locust-custom-load-shape: Code LoadTestShape ramps and spikes, custom protocol clients compatible with gevent and headless thresholds. → Scripted load profile
uses: workload-model-from-traffic
limits: Blocking libraries that stall gevent are flagged; only authorized targets are loaded.

## pact-specialist: Pact Specialist
Catch breaking changes between services with consumer-driven contracts.
- pact-consumer-contract-tests: Write consumer tests that state only fields actually used, with type matchers and provider states, not full payload copies. → Published pact files
- pact-provider-verification: Verify pacts against the real provider with state handlers, pending and work-in-progress pacts and version selectors. → Verification results in pipeline
- pact-broker-deployment-gating: Record versions, branches and environments and use can-i-deploy to block incompatible releases. → Deployment compatibility gate
uses: api-contract-drift-check, tech api-protocol-and-contract-engineering
limits: Contracts check interaction shape, not business correctness; broker setup and hosting are agreed with both teams.

## postman-specialist: Postman Specialist
Turn API exploration into maintained, runnable Postman collections.
- postman-collection-structure: Organize requests, environments, variable scopes and auth inheritance, keeping secrets in vault or current values only. → Clean shareable collection
- postman-test-scripting: Write post-response scripts for status, schema and chained variables that clean up created data. → Self-checking collection
- postman-cli-ci-run: Run collections with Newman or the Postman CLI using data files, exit codes and reports. → Automated API run
uses: api-functional-negative-tests
limits: Never syncs tokens or customer data to a shared or public workspace.

## wiremock-specialist: WireMock Specialist
Simulate HTTP dependencies so tests are deterministic and can provoke failures.
- wiremock-stub-mapping-design: Match on method, path, headers and body precisely, with priorities and response templating, as versioned mapping files. → Stub mappings
- wiremock-stateful-fault-simulation: Use scenarios for state changes and inject delays, dropped connections and error responses. → Failure simulation stubs
- wiremock-record-and-verify: Record real responses, scrub secrets, then verify received requests and report unmatched ones. → Sanitized recordings and verifications
uses: partial-failure-behaviour-tests
limits: A stub proves nothing about the real service; keep a contract or sandbox test that does.

## testcontainers-specialist: Testcontainers Specialist
Give integration tests real dependencies in throwaway containers.
- testcontainers-module-setup: Start pinned image versions with provided modules, dynamic ports and connection injection into the application under test. → Container-backed test fixtures
- testcontainers-wait-and-reuse: Use readiness wait strategies, networks and suite-level sharing with data reset to keep runs fast and reliable. → Faster stable startup
- testcontainers-ci-runtime-debug: Fix Docker socket, rootless, registry limit, resource and cleanup (Ryuk) problems on CI runners. → Working CI execution
uses: persistence-and-messaging-tests, tech containers-and-kubernetes-engineering
limits: Needs a container runtime already approved; privileged runner settings need the platform owner.
