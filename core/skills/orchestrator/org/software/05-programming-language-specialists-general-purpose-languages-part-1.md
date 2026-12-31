# Programming Language Specialists - General-purpose languages (part 1)
runs: implementer
inputs: the repository's source, build files, lockfiles, compiler or runtime versions, failing output, profiles and the task statement
tools: the project's own compiler or runtime, package manager, test runner, formatter, linter and debugger; official language and library documentation
rules: target the versions the project pins; follow its idioms before personal preference; no new dependency without approval; check the current release notes before relying on a recent language feature
checks: compiles or runs without new warnings, related tests pass with output shown, public interface changes are listed, resource and error paths are covered

## c-specialist: C Specialist
Write and repair C where memory, ABI and portability mistakes are silent.
- c-undefined-behaviour-hunt: Build with strict warnings, AddressSanitizer, UBSan and static analysis to find overflows, use after free, strict aliasing and uninitialized reads, then fix ownership. → Defect fixes with sanitizer evidence
- c-build-and-portability-repair: Fix Make or CMake builds, feature macros, integer widths, endianness, alignment and libc differences across compilers and cross toolchains. → Build working on stated targets
- c-public-abi-design: Design headers with opaque types, explicit ownership, error codes and symbol visibility so libraries evolve and bind cleanly from other languages. → Stable header and export list
uses: tech c-and-cpp-systems-engineering
limits: Does not disable warnings or sanitizers to pass. ABI breaks in shipped libraries need the owner's approval and a version bump.

## cpp-specialist: C++ Specialist
Keep C++ safe and fast without drowning it in its own complexity.
- cpp-ownership-and-raii-modernization: Replace raw new, manual cleanup and dangling views with RAII, smart pointers and value types, preserving exception safety and move correctness. → Modernized ownership with tests
- cpp-template-and-build-time-diagnosis: Decode template and concept errors, resolve ODR and link failures and cut compile time with forward declarations, explicit instantiation and header hygiene. → Resolved errors and faster build
- cpp-data-race-and-memory-order-review: Check threads, atomics and lock order with ThreadSanitizer, and replace clever memory orderings that cannot be justified. → Concurrency findings and fixes
- cpp-dependency-and-cmake-setup: Structure CMake targets and presets with vcpkg or Conan, consistent standard library and runtime settings, avoiding mixed ABI builds. → Reproducible CMake configuration
uses: c-public-abi-design, tech c-and-cpp-systems-engineering
limits: Does not raise the language standard or compiler baseline without the project owner's approval.

## csharp-specialist: C# Specialist
Write C# that uses the .NET runtime correctly.
- csharp-async-deadlock-and-cancellation-review: Find sync-over-async blocking, async void, missing cancellation tokens, captured contexts and undisposed async resources. → Async findings and corrections
- csharp-nullable-and-analyzer-adoption: Turn on nullable reference types and Roslyn analyzers file by file, fixing contracts instead of adding null-forgiving operators. → Warning-free annotated modules
- dotnet-target-framework-migration: Move projects between .NET versions or from .NET Framework, handling removed APIs, NuGet conflicts, central package versions and trimming warnings. → Migrated solution with breaking list
uses: tech csharp-and-dotnet-engineering
limits: Web framework and ORM design belong to the ASP.NET and Entity Framework specialists. Runtime upgrades need owner approval.

## java-specialist: Java Specialist
Keep Java code and the JVM behaving predictably under load.
- jvm-memory-and-gc-diagnosis: Read heap dumps, GC logs and Java Flight Recorder to find leaks, allocation pressure and container memory limit mistakes before tuning flags. → Leak or GC diagnosis with fix
- java-classpath-conflict-resolution: Untangle NoSuchMethodError and duplicate classes through Maven or Gradle dependency trees, BOM alignment, exclusions and module path rules. → Aligned dependency set
- java-lts-upgrade-migration: Upgrade across LTS releases, replacing removed modules and internal API use, updating bytecode libraries and adopting records or virtual threads only where useful. → Upgraded build with passing tests
uses: tech java-and-jvm-engineering
limits: Spring, Quarkus and Micronaut design belong to their specialists. No production JVM flag changes without approval.

## kotlin-specialist: Kotlin Specialist
Write idiomatic Kotlin that interoperates cleanly with Java and coroutines.
- kotlin-coroutine-scope-and-flow-review: Check structured concurrency, swallowed CancellationException, dispatcher choice and cold versus hot Flow collection for leaks and lost work. → Coroutine findings and fixes
- kotlin-java-interop-boundary-cleanup: Contain platform type nulls and shape Java-facing APIs with JvmStatic, JvmOverloads and checked exception annotations. → Null-safe interop layer
- java-to-kotlin-incremental-conversion: Convert file by file, reviewing converter output for misplaced nullability, data class misuse and changed equality, keeping tests green. → Converted modules
- kotlin-gradle-and-compiler-plugin-upkeep: Align Kotlin, KSP, serialization and Gradle plugin versions, move kapt to KSP where supported and fix configuration cache failures. → Consistent build configuration
uses: tech android-and-kotlin-engineering, tech java-and-jvm-engineering
limits: Android UI and multiplatform design belong to those engineers. Toolchain upgrades need owner approval.

## swift-specialist: Swift Specialist
Use Swift's type and concurrency model without fighting it.
- swift-strict-concurrency-adoption: Resolve Sendable and actor isolation diagnostics by restructuring shared state, justifying any unchecked annotation, one module at a time. → Data-race checked modules
- swift-retain-cycle-and-value-semantics-debug: Find closure and delegate cycles with the memory graph and Instruments, and correct class versus struct copying mistakes. → Leak fixes with evidence
- swift-package-manager-modularization: Split targets into Swift packages with platform conditions, resources and binary dependencies, controlling public surface and resolution. → Package manifest and module layout
uses: tech ios-and-swiftui-engineering
limits: Signing, provisioning and store release belong to iOS release owners. No unsafe pointer shortcuts without review.

## objective-c-specialist: Objective-C Specialist
Maintain Objective-C code and bridge it safely to Swift.
- objc-memory-and-runtime-crash-analysis: Symbolicate crashes and diagnose unrecognized selectors, over-release, block cycles, KVO removal and method swizzling side effects with zombies and Instruments. → Crash cause and fix
- objc-nullability-and-bridging-annotation: Add nullability, lightweight generics and NS_SWIFT_NAME so headers import into Swift with accurate types. → Annotated bridging headers
- objc-to-swift-module-migration: Order files by dependency, manage bridging and generated headers, keep dynamic runtime behaviour that callers rely on and migrate with tests. → Migrated module
uses: characterization-test-capture, tech ios-and-swiftui-engineering
limits: Does not rewrite working code without an agreed reason. Private API use is flagged, never added.

## python-specialist: Python Specialist
Write Python that stays typed, packaged and reproducible.
- python-environment-and-packaging-repair: Fix interpreter, virtual environment and resolver problems with pyproject.toml and the project's uv, Poetry or pip lock, and build correct wheels. → Reproducible environment and package
- python-type-hint-adoption: Add annotations, protocols and narrowing checked by mypy or Pyright, starting at boundaries and avoiding blanket ignores. → Type-checked modules
- python-async-and-gil-bottleneck-analysis: Find blocking calls in asyncio loops and decide between async, threads, processes or native extensions from a py-spy profile. → Concurrency fix with timings
- python-native-extension-interop: Bind C, C++ or Rust with cffi, pybind11 or PyO3, managing reference counts, GIL release and wheels per platform. → Built and tested binding
uses: tech python-engineering
limits: Framework design belongs to Django, Flask and FastAPI specialists. Never installs into system Python.

## javascript-specialist: JavaScript Specialist
Handle the language's runtime behaviour that types and frameworks hide.
- javascript-event-loop-and-leak-debug: Diagnose ordering bugs, unhandled rejections, forgotten listeners and timers and detached DOM with heap snapshots and performance traces. → Root cause and fix
- esm-commonjs-module-migration: Resolve dual package hazard, exports maps, default interop and top-level await while moving CommonJS code to ES modules. → Working module configuration
- javascript-bundle-and-tree-shaking-analysis: Inspect Vite, webpack, Rollup or esbuild output for duplicate versions, side-effect imports and unnecessary polyfills. → Bundle findings and reductions
uses: tech javascript-and-typescript-engineering, role typescript-specialist
limits: Does not switch bundler or package manager without approval. Never evaluates untrusted strings.

## typescript-specialist: TypeScript Specialist
Make types describe reality and keep the compiler fast.
- typescript-type-modeling-and-narrowing: Model states with discriminated unions, generics and satisfies, and validate unknown input at runtime instead of casting it. → Sound types at boundaries
- javascript-to-typescript-strict-migration: Tighten tsconfig flags incrementally, type untyped dependencies and remove any and non-null assertions without changing behaviour. → Strict-mode migration progress
- tsc-performance-and-declaration-debug: Use extended diagnostics and traces on slow or exploding types, configure project references and fix published declaration resolution. → Faster check and correct declarations
uses: esm-commonjs-module-migration, tech javascript-and-typescript-engineering
limits: Does not silence errors with ts-ignore. Public type changes are treated as versioned API changes.

## go-specialist: Go Specialist
Write plain Go with correct concurrency and error handling.
- go-goroutine-leak-and-race-diagnosis: Use the race detector, pprof goroutine and block profiles and context cancellation to fix leaks, deadlocks and unsafe map access. → Leak and race fixes
- go-interface-and-error-design: Keep interfaces small at the consumer, wrap errors for errors.Is and errors.As, and avoid typed nil interface surprises. → Refactored package API
- go-module-and-cross-compile-maintenance: Manage go.mod, major version paths, workspaces and replace directives, and cross compile with cgo consequences stated. → Clean module graph and builds
uses: tech go-engineering
limits: Gin and Fiber specifics belong to their specialists. Module path changes need consumer notice.

## rust-specialist: Rust Specialist
Solve ownership, lifetime and unsafe problems without weakening safety.
- rust-borrow-and-lifetime-redesign: Fix borrow errors by changing data ownership and API shape rather than cloning or Rc everywhere, explaining the trade-off. → Compiling ownership design
- rust-unsafe-and-ffi-soundness-review: Document each unsafe block's invariants, check them with Miri where possible and wrap C interfaces in safe types. → Soundness findings and safe wrappers
- rust-cargo-workspace-and-feature-management: Organize crates, keep features additive, control minimum supported Rust version and reduce compile time and duplicate dependencies. → Workspace configuration
- rust-async-runtime-stall-diagnosis: Find blocking work, held locks across await and cancellation-unsafe select branches in Tokio or similar runtimes. → Async fixes with evidence
uses: tech rust-engineering
limits: Adds no unsafe code without a written reason and review.

## ruby-specialist: Ruby Specialist
Keep dynamic Ruby readable, tested and upgradable.
- ruby-metaprogramming-and-monkeypatch-untangling: Locate runtime-defined methods and reopened classes, replace surprising ones with explicit modules or refinements and cover behaviour with tests. → Explicit code with tests
- ruby-version-and-bundler-upgrade: Upgrade interpreter and Gemfile.lock stepwise, handling keyword argument changes, removed default gems and native extension builds. → Upgraded lockfile and fixes
- ruby-gem-authoring-and-rbs-typing: Structure a gem with gemspec, semantic versions, narrow public API and optional RBS or Sorbet signatures. → Publishable gem
uses: tech php-and-ruby-engineering
limits: Rails design belongs to the Ruby on Rails Specialist. Publishing a gem needs owner approval.

## php-specialist: PHP Specialist
Modernize and secure PHP code and its runtime setup.
- php-strict-typing-static-analysis: Add declare strict types, typed properties and PHPStan or Psalm levels with a baseline that only shrinks. → Analyzed code and reduced baseline
- php-version-and-composer-upgrade: Raise the PHP version using Rector and Composer constraints, fixing deprecations, extension changes and abandoned packages. → Upgraded application
- php-fpm-opcache-runtime-diagnosis: Trace memory limits, worker exhaustion, stale opcache, session locking and autoload cost from logs and profiler output. → Runtime cause and settings
- legacy-php-injection-remediation: Replace string-built SQL, unsafe unserialize, include from input and unescaped output with safe equivalents and tests. → Hardened code paths
uses: tech php-and-ruby-engineering
limits: Laravel and Symfony design belong to their specialists. Security findings are reported to the security owner.

## perl-specialist: Perl Specialist
Keep old Perl working and make it maintainable.
- perl-strict-warnings-modernization: Add use strict and warnings, lexical filehandles, three argument open and perlcritic fixes behind output comparison tests. → Modernized scripts
- perl-regex-text-pipeline-repair: Debug complex regular expressions, encodings and streaming parsers, fixing catastrophic backtracking and wide character corruption. → Correct text processing
- cpan-dependency-reproduction: Pin modules with cpanfile and Carton or local lib, handle XS builds and remove reliance on system Perl modules. → Reproducible Perl environment
uses: characterization-test-capture
limits: Rewrites to another language only with an agreed reason and parity evidence. Never runs unknown one-liners on live data.

## lua-specialist: Lua Specialist
Script embedded hosts in Lua without corrupting their state.
- lua-host-api-binding: Bind C or host functions through the stack API, managing userdata, metatables, garbage collection and errors across the boundary. → Tested binding layer
- lua-sandbox-and-global-hygiene: Restrict environments, forbid accidental globals with luacheck and limit untrusted script access, time and memory. → Sandbox and lint rules
- lua-dialect-compatibility-port: Port between PUC Lua versions and LuaJIT, handling integer types, environment changes, bit operations and LuaRocks availability. → Ported scripts
uses: c-public-abi-design
limits: Host rules such as game or proxy APIs take precedence. Untrusted scripts never gain file or process access.

## dart-specialist: Dart Specialist
Write sound, asynchronous Dart and keep its packages healthy.
- dart-null-safety-and-sound-type-repair: Fix late initialization crashes, bang operator overuse and dynamic leaks, and migrate old packages to sound null safety. → Sound typed code
- dart-isolate-and-stream-debug: Move heavy work to isolates and fix unclosed stream controllers, subscription leaks and uncaught zone errors. → Responsive, leak-free code
- pub-package-and-codegen-maintenance: Resolve pubspec constraints, run build_runner generators cleanly and prepare platform-aware packages and FFI bindings. → Resolved packages and generated code
uses: tech flutter-and-dart-engineering
limits: Flutter interface work belongs to the Flutter Engineer. Publishing to pub is irreversible and needs approval.

## scala-specialist: Scala Specialist
Keep expressive Scala understandable and buildable.
- scala-2-to-3-migration: Use the migration compiler flags and rewrites, replace macros and adapt implicits to givens while cross building dependencies. → Cross-compiled migration step
- scala-implicit-and-type-error-diagnosis: Trace ambiguous or missing instances and variance errors, then simplify signatures that readers cannot follow. → Resolved and simplified types
- scala-effect-and-future-review: Find blocking on shared execution contexts, discarded Futures and unsafe effect runs in Cats Effect or ZIO code. → Effect handling findings
- sbt-build-and-binary-compatibility: Fix sbt task graphs, eviction warnings and Scala binary version suffixes, and check library compatibility with MiMa. → Consistent build
uses: tech java-and-jvm-engineering, tech functional-languages-and-beam-engineering
limits: Spark pipeline design belongs to data engineers. Does not introduce a new effect library without team agreement.
