# Programming Languages and Core Software Engineering

## Steps for every technology here
- Runtime and Version Baseline: select supported language, runtime, SDK, compiler, and target versions against lifecycle, platform, and compatibility constraints. Deliverable: a pinned toolchain and support matrix. Acceptance: reproducible builds and supported runtime combinations.
- Requirements Decomposition: translate feature and system requirements into language-level responsibilities, interfaces, constraints, and acceptance conditions. Deliverable: a traceable technical requirements set. Acceptance: coverage, clarity, and testability.
- Project and Module Structure: organize packages, assemblies, modules, namespaces, crates, or source units around cohesive responsibilities and dependency direction. Deliverable: a maintainable project layout. Acceptance: low coupling and clear ownership.
- Type and Interface Design: define types, contracts, public interfaces, generics, traits, protocols, and boundary rules for stable composition. Deliverable: documented interfaces and type definitions. Acceptance: strong contracts and controlled change impact.
- Core Feature Implementation: implement required behavior using idiomatic constructs and explicit boundaries instead of unnecessary abstractions or hidden side effects. Deliverable: working production-oriented source code. Acceptance: behavioral correctness and readability.
- Language Idiom Application: choose language-native patterns for collections, error handling, iteration, modules, pattern matching, and resource management. Deliverable: consistent idiomatic implementation patterns. Acceptance: clarity and alignment with ecosystem conventions.
- Concurrency and Asynchronous Execution: design safe asynchronous work, parallel execution, synchronization, cancellation, and backpressure for the runtime model. Deliverable: a concurrency design and implementation. Acceptance: race freedom, bounded work, and predictable cancellation.
- Memory and Resource Management: manage allocation, ownership, lifetimes, disposal, handles, buffers, and native resources according to the language runtime. Deliverable: explicit resource ownership and cleanup. Acceptance: absence of leaks, use-after-free, and unbounded resource growth.
- Errors and Exception Design: define error categories, exception boundaries, result types, propagation rules, retries, and user-safe failure messages. Deliverable: consistent error contracts and recovery paths. Acceptance: diagnosability without leaking sensitive information.
- Input Validation and Serialization: validate external values and implement safe parsing, serialization, schema evolution, and conversion at trust boundaries. Deliverable: validated input models and serialization rules. Acceptance: rejection of malformed or ambiguous data.
- Dependency and Package Selection: evaluate libraries, package health, licenses, transitive dependencies, maintenance, and alternatives before adoption. Deliverable: a reviewed dependency set. Acceptance: supply-chain risk and upgrade viability.
- Build Configuration: configure compilers, build systems, feature flags, analyzers, profiles, and platform-specific build settings. Deliverable: repeatable build configuration. Acceptance: consistent local and automated builds.
- Performance Profiling: measure representative workloads with suitable profilers and benchmarks before identifying expensive code paths. Deliverable: baseline measurements and profiling findings. Acceptance: evidence-based optimization decisions.
- Runtime and Algorithm Optimization: improve algorithms, allocations, concurrency, data structures, and hot paths while preserving required semantics. Deliverable: measured performance improvements. Acceptance: regression-free gains under representative workloads.
- Static Analysis and Code Standards: configure language analyzers, linters, formatters, compiler warnings, and enforceable repository conventions. Deliverable: automated quality rules. Acceptance: consistent results and actionable diagnostics.
- Secure Coding Practices: apply safe APIs, input handling, cryptographic boundaries, permissions, and language-specific security guidance. Deliverable: secure implementation patterns. Acceptance: reduced attack surface and no known unsafe shortcuts.
- Unit Test Design: build focused tests for pure logic, edge cases, boundary conditions, error paths, and regressions. Deliverable: maintainable unit tests. Acceptance: deterministic behavior and meaningful assertions.
- Integration Test Engineering: test interactions with runtimes, packages, operating systems, external services, and native components. Deliverable: automated integration tests. Acceptance: reliable coverage of real integration boundaries.
- Compatibility and Migration Planning: assess breaking changes across language versions, runtime versions, libraries, ABIs, and application consumers. Deliverable: a migration plan and compatibility notes. Acceptance: controlled upgrades and preserved contracts.
- Debugging and Diagnostics: use debuggers, traces, dumps, compiler diagnostics, runtime inspection, and minimized reproductions to isolate defects. Deliverable: root-cause findings and reproducible cases. Acceptance: evidence-based diagnosis.
- Refactoring and Technical Debt: restructure code incrementally to improve cohesion, testability, naming, complexity, and separation of concerns. Deliverable: reviewable refactoring changes. Acceptance: behavior preservation and lower maintenance cost.
- Code Review and Design Feedback: review correctness, language idioms, API stability, security, tests, and maintainability with specific actionable comments. Deliverable: review findings and approved changes. Acceptance: consistent standards and constructive feedback.
- Package and Library Publishing: prepare versioned packages, metadata, licensing, symbols, signatures, release notes, and registry publication. Deliverable: publishable package artifacts. Acceptance: installability, provenance, and version correctness.
- Developer Documentation: document setup, language conventions, public APIs, examples, troubleshooting, and contribution workflows. Deliverable: developer-facing technical documentation. Acceptance: accuracy against the current implementation.
- Automated Build Pipeline: create CI workflows for restore, compile, lint, test, packaging, artifact retention, and supported target matrices. Deliverable: a repeatable build pipeline. Acceptance: fast feedback and reproducible artifacts.
- Release Packaging: produce versioned binaries or packages with configuration, symbols, licenses, checksums, and deployment metadata. Deliverable: release-ready artifacts. Acceptance: integrity and installation consistency.
- Backward Compatibility Management: preserve or intentionally version public interfaces, data formats, package behavior, and consumer expectations. Deliverable: compatibility policy and change notes. Acceptance: predictable upgrades for downstream users.
- Runtime Deployment Configuration: configure runtime settings, environment variables, process supervision, platform dependencies, and production startup. Deliverable: deployment configuration and operational instructions. Acceptance: parity between tested and deployed environments.
- Production Defect Diagnosis: reproduce failures from logs, traces, dumps, versions, and environment details without relying on unsupported assumptions. Deliverable: a root-cause report and corrective change. Acceptance: safe remediation and regression prevention.
- Lifecycle Maintenance and Upgrades: plan supported upgrades, dependency refreshes, deprecations, security patches, and end-of-life transitions. Deliverable: a maintained lifecycle plan. Acceptance: current support status and manageable upgrade risk.

## c-and-cpp-systems-engineering: C and C++ Systems Engineering
scope: C and C++ standards, compilers, ABI behavior, native dependencies, and platform interfaces
evidence: native libraries, headers, binaries, build definitions, and test harnesses
keep: memory safety, ABI stability, portability, and resource correctness

## csharp-and-dotnet-engineering: C# and .NET Engineering
scope: C# language features, .NET runtimes, SDKs, NuGet packages, and application execution models
evidence: solution structure, source code, packages, tests, and runtime configuration
keep: type safety, runtime support, maintainability, and deployment compatibility

## compiler-toolchain-and-dsl-engineering: Compiler, Toolchain, and DSL Engineering
scope: compiler front ends, parsers, intermediate representations, code generation, build tools, and domain-specific languages
evidence: language specifications, compiler components, diagnostics, generated code, and toolchain tests
keep: semantic correctness, deterministic output, useful diagnostics, and compatibility

## functional-languages-and-beam-engineering: Functional Languages and BEAM Engineering
scope: F#, Haskell, OCaml, Elixir, Erlang, Clojure, and functional programming runtimes
evidence: functional modules, data types, processes, packages, and tests
keep: immutability, explicit effects, fault isolation, and composability

## go-engineering: Go Engineering
scope: Go language features, modules, toolchains, concurrency primitives, and deployment targets
evidence: Go packages, binaries, module metadata, tests, and service configuration
keep: simple concurrency, predictable builds, low operational overhead, and correctness

## java-and-jvm-engineering: Java and JVM Engineering
scope: Java language versions, JVM behavior, build systems, libraries, and runtime configuration
evidence: project modules, source code, build artifacts, tests, and JVM settings
keep: JVM compatibility, predictable behavior, maintainability, and resource use

## javascript-and-typescript-engineering: JavaScript and TypeScript Engineering
scope: JavaScript and TypeScript language behavior, runtimes, modules, package managers, and compilation
evidence: typed modules, package configuration, build outputs, tests, and API types
keep: type correctness, runtime compatibility, bundle safety, and maintainability

## php-and-ruby-engineering: PHP and Ruby Engineering
scope: PHP or Ruby language behavior, package ecosystems, web runtimes, and application conventions
evidence: application modules, dependency manifests, tests, and runtime configuration
keep: secure defaults, framework compatibility, maintainability, and predictable execution

## python-engineering: Python Engineering
scope: Python versions, packaging, interpreters, virtual environments, libraries, and application execution
evidence: Python packages, modules, environments, tests, and developer instructions
keep: reproducibility, typing discipline, dependency safety, and runtime correctness

## rust-engineering: Rust Engineering
scope: Rust ownership, borrowing, traits, crates, compiler behavior, and runtime interfaces
evidence: crate structure, safe abstractions, binaries, tests, and build profiles
keep: memory safety, explicit error handling, compatibility, and performance
