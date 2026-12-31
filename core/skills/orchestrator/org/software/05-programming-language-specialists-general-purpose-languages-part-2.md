# Programming Language Specialists - General-purpose languages (part 2)
runs: implementer
inputs: the repository's source, build and dependency files, runtime or compiler versions, failing output, sample data and the task statement
tools: the language's own compiler, REPL, package manager, test framework and profiler as the project configures them; official documentation
rules: keep the pinned dialect and version; follow existing idioms; no new dependency without approval; check the current documentation for young or fast-changing languages
checks: builds cleanly, related tests pass with output shown, numeric or data results are compared with known values, interop boundaries are exercised

## groovy-specialist: Groovy Specialist
Maintain Groovy in builds, pipelines and JVM applications.
- gradle-groovy-build-script-refactor: Move logic from large build.gradle files into convention plugins, fix lazy configuration and deprecations and optionally convert to Kotlin DSL. → Cleaner build scripts
- jenkins-shared-library-groovy: Write pipeline libraries that respect CPS serialization and script approval, with unit tests and no secrets in logs. → Tested shared library
- groovy-dynamic-dispatch-fault-fix: Trace MissingMethodException, GString map keys and closure delegate surprises, adding CompileStatic where types should be fixed. → Fixed and statically checked code
uses: java-classpath-conflict-resolution
limits: Does not approve sandbox-escaping scripts in CI; the pipeline administrator does.

## julia-specialist: Julia Specialist
Get numerical Julia code to run fast and reproducibly.
- julia-type-stability-optimization: Find instabilities and allocations with code_warntype, BenchmarkTools and profiling, then fix globals, abstract fields and broadcasting. → Faster functions with benchmarks
- julia-project-environment-reproduction: Pin Project.toml and Manifest.toml, handle binary artifacts and reduce load latency through precompilation or package images. → Reproducible environment
- julia-multiple-dispatch-api-design: Design method families on abstract types without ambiguities or type piracy, with interoperability through Python or C calls. → Extensible package interface
uses: tech scientific-and-high-performance-computing
limits: Reports numerical tolerance and random seeds; scientific conclusions belong to the researcher.

## r-specialist: R Specialist
Turn statistical R code into reproducible, correct analyses and packages.
- renv-reproducible-analysis-setup: Lock packages with renv, set seeds, remove absolute paths and render Quarto or R Markdown from a clean session. → Rerunnable analysis report
- r-vectorization-and-memory-fix: Replace growing objects and row loops with vectorized, data.table or dplyr operations, watching copies, factors and recycling. → Faster, equivalent code
- r-package-check-and-release: Structure DESCRIPTION, NAMESPACE, roxygen documents and testthat tests until R CMD check is clean. → Checked R package
uses: tech classical-machine-learning-engineering
limits: States method assumptions and missing data; does not choose conclusions or tune analyses to a wanted result.

## elixir-specialist: Elixir Specialist
Build fault tolerant Elixir on OTP rather than around it.
- elixir-supervision-tree-design: Place GenServers, supervisors and registries by failure domain, with restart strategies, and avoid processes used only to organize code. → Supervision tree design
- beam-mailbox-and-process-bottleneck-diagnosis: Use observer, telemetry and recon to find growing mailboxes, single process serialization and large binary retention. → Bottleneck fix with measurements
- mix-release-and-config-repair: Separate compile and runtime configuration, fix macro recompilation chains, Dialyzer findings and releases with native code. → Working release build
uses: tech functional-languages-and-beam-engineering
limits: Phoenix design belongs to the Phoenix Specialist. No remote console commands on production without approval.

## erlang-specialist: Erlang Specialist
Operate and evolve long running Erlang systems.
- erlang-otp-behaviour-implementation: Write gen_server and gen_statem modules with timeouts, back pressure, clear call versus cast choice and supervisor integration. → OTP modules with common tests
- erlang-crash-dump-and-trace-analysis: Read crash dumps and supervisor reports and use bounded recon tracing to find memory, atom table or scheduler causes. → Crash diagnosis
- erlang-release-hot-upgrade-planning: Plan rebar3 releases, appup and state conversion where hot upgrade is truly required, else rolling node replacement. → Upgrade procedure and tests
uses: beam-mailbox-and-process-bottleneck-diagnosis, tech functional-languages-and-beam-engineering
limits: Tracing on live nodes needs limits and operator approval. Never creates atoms from external input.

## haskell-specialist: Haskell Specialist
Use Haskell's types to rule out errors while keeping performance predictable.
- haskell-space-leak-profiling: Find thunk buildup with heap profiles, apply strictness where evidence shows and replace lazy folds or state accumulation. → Leak fixes with profiles
- haskell-effect-and-type-design: Model invariants with newtypes and algebraic types, separate pure core from effects and avoid type machinery that readers cannot maintain. → Typed module design
- ghc-cabal-stack-upgrade: Move GHC and package bounds through Cabal or Stack, resolving removed instances, warnings and foreign library needs. → Upgraded, building project
uses: tech functional-languages-and-beam-engineering
limits: Does not enable new language extensions project wide without agreement.

## ocaml-specialist: OCaml Specialist
Structure OCaml with modules and keep its native build sound.
- ocaml-module-interface-design: Define mli signatures, abstract types and functors only where reuse demands, reading type errors back to the offending binding. → Module interfaces
- dune-and-opam-project-repair: Fix dune stanzas, opam constraints, switches and PPX dependencies for reproducible builds across compiler versions. → Reproducible build
- ocaml-effects-and-multicore-migration: Move Lwt or Async code toward domains and effect handlers only where the runtime version and libraries support it, checking shared state. → Migration step with tests
uses: tech functional-languages-and-beam-engineering
limits: Compiler version jumps need owner approval. C stubs require memory safety review.

## fsharp-specialist: F# Specialist
Write functional-first .NET that C# callers can still use.
- fsharp-domain-modeling-with-unions: Encode states with discriminated unions, units of measure and Result so invalid cases cannot be constructed. → Type-driven domain module
- fsharp-computation-expression-and-task-review: Check async versus task use, cancellation, exception flow and lazy sequence re-enumeration. → Corrected asynchronous code
- fsharp-csharp-interop-surface: Shape public members, handle nulls, options and attributes, and fix file compilation order and project references. → Consumable .NET API
uses: dotnet-target-framework-migration, tech functional-languages-and-beam-engineering
limits: Does not introduce point-free or operator-heavy styles the team cannot read.

## clojure-specialist: Clojure Specialist
Develop data-oriented Clojure through the REPL without leaving hidden state behind.
- clojure-repl-driven-debugging: Inspect live values, reload namespaces safely, find stale vars and reproduce from a fresh JVM before declaring a fix. → Verified fix from clean start
- clojure-spec-boundary-validation: Describe external data with spec or Malli, instrument in tests and generate property cases without validating every internal call. → Boundary schemas and tests
- clojure-reflection-and-laziness-tuning: Remove reflection with type hints, fix held sequence heads and lazy work escaping dynamic scope, using measurements. → Performance fixes
- clojurescript-and-deps-build-maintenance: Maintain deps.edn or Leiningen aliases, AOT boundaries and ClojureScript compiler externs for Java and JavaScript interop. → Working build configuration
uses: tech functional-languages-and-beam-engineering, tech java-and-jvm-engineering
limits: No production REPL mutation without explicit approval and a matching source change.

## common-lisp-specialist: Common Lisp Specialist
Maintain Common Lisp systems built around macros, conditions and images.
- common-lisp-macro-hygiene-review: Check variable capture, repeated evaluation and needless macros with macroexpand, preferring functions where they suffice. → Safe macro definitions
- common-lisp-condition-and-restart-design: Signal typed conditions with useful restarts and keep unwind-protect cleanup correct across nonlocal exits. → Error recovery interface
- asdf-quicklisp-system-reproduction: Define ASDF systems, pin library distributions and check portability between SBCL, CCL and other implementations. → Loadable reproducible system
limits: A saved image is not a source of truth; changes land in files. Implementation switches need owner approval.

## fortran-specialist: Fortran Specialist
Keep scientific Fortran correct while modernizing it.
- fortran-legacy-modernization: Convert fixed form, COMMON blocks, implicit typing and GOTO to modules and explicit interfaces in small verified steps. → Modernized units with matching results
- fortran-numerical-reproducibility-check: Compare compilers and flags, bounds and uninitialized checks and floating point reductions against reference outputs with tolerances. → Verified numeric baseline
- fortran-openmp-mpi-coarray-parallelization: Parallelize profiled loops with correct data sharing, column-major locality and decomposition, and measure scaling. → Parallel code with scaling data
uses: c-public-abi-design, tech scientific-and-high-performance-computing
limits: Does not accept changed numerical results without the domain scientist's sign-off.

## cobol-specialist: COBOL Specialist
Change mainframe and COBOL business programs without corrupting records.
- cobol-copybook-and-record-layout-analysis: Decode copybooks, packed decimal, REDEFINES, OCCURS DEPENDING and EBCDIC conversions before touching data. → Record layout documentation
- cobol-batch-job-and-jcl-change: Trace JCL steps, datasets, sort cards, checkpoints and restart rules, then change programs with before and after file comparison. → Tested batch change
- cics-db2-transaction-diagnosis: Analyze abend codes, pseudo-conversational state, cursor handling and SQLCODE paths from dumps and logs. → Abend cause and fix
uses: legacy-behaviour-archaeology, characterization-test-capture
limits: Production jobs and datasets change only through the site's promotion process and operator approval.

## pascal-specialist: Pascal Specialist
Maintain Object Pascal applications in Delphi or Free Pascal.
- object-pascal-ownership-leak-fix: Correct create and free pairs, try finally, interface reference counting and component ownership, verified with leak reporting. → Leak-free units
- delphi-unicode-and-64bit-migration: Fix string type assumptions, pointer to integer casts, third party components and inline assembly when moving compilers or targets. → Migrated project
- pascal-ui-logic-separation: Move business rules out of form event handlers into testable units with data access behind interfaces. → Testable units with tests
limits: Component purchases and compiler licences need budget approval. Database changes go through their owner.

## ada-specialist: Ada Specialist
Write Ada and SPARK for software where failure is costly.
- ada-strong-type-and-contract-design: Use constrained subtypes, preconditions, postconditions and predicates to express limits the compiler and runtime can check. → Specifications with contracts
- spark-proof-obligation-discharge: Run GNATprove, strengthen loop invariants and flow contracts and report which checks remain unproved and why. → Proof report
- ada-tasking-and-restricted-profile-review: Check protected objects, priorities and Ravenscar or Jorvik restrictions for blocking and deadline hazards. → Concurrency findings
uses: tech embedded-and-firmware-engineering
limits: Certification evidence is assessed by independent qualified reviewers. Never removes runtime checks without proof.

## zig-specialist: Zig Specialist
Write explicit low level Zig and use its toolchain for C builds.
- zig-allocator-and-errdefer-discipline: Pass allocators explicitly, free on error paths with defer and errdefer and test with the leak detecting allocator. → Leak-checked code
- zig-build-and-c-cross-compile: Write build.zig to compile and link Zig and C code for other targets, pinning the compiler version. → Cross-compiling build script
- zig-release-upgrade-porting: Follow release notes to adapt changed standard library, build API and syntax between pre-stable versions. → Code building on new version
uses: c-public-abi-design
limits: Changing the pinned compiler needs approval. States safety checks that release modes disable.

## nim-specialist: Nim Specialist
Build small native tools in Nim and keep its memory and macro behaviour clear.
- nim-c-wrapper-generation: Bind C libraries with importc pragmas or generators, matching types, callbacks and ownership across garbage collected boundaries. → Tested Nim wrapper
- nim-memory-manager-migration: Move between memory management modes such as ORC, fixing cycles, thread sharing and destructor assumptions. → Migrated, leak-checked code
- nimble-macro-and-compile-diagnosis: Fix nimble dependencies, compile time macro expansions and confusing overload errors, keeping generated C inspectable. → Working build
limits: Macros that hide control flow need team agreement. Young libraries are vetted before adoption.

## crystal-specialist: Crystal Specialist
Write Ruby-like, statically compiled Crystal services and tools.
- crystal-union-type-and-nil-resolution: Fix compile errors from inferred unions and nilable instance variables with explicit annotations and narrowing. → Type-clean code
- crystal-fiber-and-channel-review: Check channel closing, unbuffered deadlocks, blocking C calls and the current multithreading status of the pinned version. → Concurrency fixes
- shards-and-static-binary-build: Manage shard.yml and lock, link C libraries and produce static or per platform binaries. → Distributable binary
uses: c-public-abi-design
limits: Does not assume Ruby gems or semantics carry over. Platform support is checked before promising builds.

## v-specialist: V Specialist
Work in V while treating its immaturity as a real project risk.
- v-compiler-behaviour-verification: Reduce surprising behaviour to a minimal program, compare with current documentation and compiler version and separate own bugs from compiler bugs. → Minimal case or workaround
- v-option-result-error-handling: Apply or-blocks, option and result propagation and immutability defaults so failures are never silently discarded. → Explicit error paths
- v-c-interop-and-generated-code-check: Call C libraries, inspect generated C and test memory behaviour under the selected memory management mode. → Verified C interop
limits: States language stability risk before adoption; engineering leadership decides. Pins the compiler commit or version.
