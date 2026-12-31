# New skills: the owner's request of 2026-12-28

The tasks are `OAP-SKILLS-*`. "Without duplication" was read as: extend the skill that already does most of the job, add a new one only where none does.

| Part | Request | Result | Task |
|---|---|---|---|
| 1 | progress, working time, what remains | new skill progress-report | OAP-SKILLS-PROGRESS |
| 2 | save, merge green work, push, delete merged branches, stop | extends usage-pacing-and-stable-stop | OAP-SKILLS-STOP |
| 3 | list, choose, merge and clean up branches | new skill branch-merge (takes "collapse branches" from git-history-ops) | OAP-SKILLS-BRANCHES-LIST, OAP-SKILLS-BRANCHES-MERGE |
| 4 | architecture and maintainability principles | extends maintainable-code | OAP-SKILLS-MAINTAIN |
| 5 | system design with DESIGN.md | new skill system-design | OAP-SKILLS-DESIGN |
| 6 | technology choice | new skill tech-stack-architect | OAP-SKILLS-STACK |
| 7 | performance | optimize-performance becomes performance-engineering | OAP-SKILLS-PERF |
| 8 | map of the project | extends orient | OAP-SKILLS-MAP |
| 9 | personas test until done | extends audit, with a configurable number of audits; automatic audits are off by default (owner, 2026-12-28) | OAP-SKILLS-AUDIT-ROUNDS |
| 10 | open decisions in a form | extends clarify-form | OAP-SKILLS-DECISIONS |
| 11 | every kind of test | new skill test-suite | OAP-SKILLS-TESTS |
| 12 | teach me | new skill teach-me | OAP-SKILLS-TEACH |

Before all of them: OAP-SKILLS-BUDGET (room for the descriptions). After all of them: OAP-SKILLS-FINAL. Order (owner, 2026-12-28): right after the release of the audit 4 answers, before the audit backlog.

## The request, word for word

> Create claude skills without causing duplication with existing ones (integrate normalize into new or existing ones ,improve new or existing ones if applicable) according to the following rough instructions
>
>
>
> Create a claude skill that accurately
> Answers progress out of completion
> Total working time
> Total working time today
> Total working time in this session
> What is completed in this session
> What remains and a time approximation for completion
>
>
> Create a claude skill that
> -Saves all context necessary to resume
> -Merges green complete work from branches to the main master branch resolves conflicts and pushes
> -delete merged branches that are stale
> -Then stops work to be resumed another time
>
> Create a claude skill to
> Inspect the Git repository and enumerate all available local and remote branches.
> Present an overview of branches, including branch name, author, last commit date, commit history, changes, commit count, and relationship to the target branch.
> Identify potentially relevant branches automatically using available criteria, including commit timestamps, authors, branch names, commit messages, changed files, task references, and development activity.
> Categorize branches as complete, incomplete, explicitly approved, potentially stale, or requiring review.
> Never assume that a branch is safe to merge solely because it has recent commits or appears complete.
> Consider all available information when evaluating branch readiness, including planned task completion, implementation status, build results, test results, code review findings, uncommitted changes, and unresolved dependencies.
> Allow merging of completed branches, incomplete branches, and explicitly approved branches.
> Allow the user to select which branches to merge from the enumerated list.
> Allow the user to specify the exact number of branches to merge.
> Allow automatic branch selection based on the identified criteria.
> Allow the user to select the target branch manually or automatically detect the appropriate main branch.
> Support alternative target branches such as develop, allowing the user to select a development or deployment integration branch instead of main or master.
> Before merging, present the proposed merge plan, including source branches, target branch, selection rationale, readiness status, and potential risks.
> Ask the user how conflicts should be handled: preserve all features from all branches, analyze and resolve conflicts according to intended functionality, or prioritize a specific branch.
> When resolving conflicts, inspect the affected files, understand the changes and their dependencies, and preserve compatible functionality from all involved branches.
> Never blindly accept all changes from one branch or discard changes from another without considering their functional implications.
> If a conflict cannot be confidently resolved, ask the user for guidance and leave the conflicting files untouched.
> Support building, code review, and automated testing when necessary to validate the proposed merges.
> Run relevant tests and builds before considering a merge successful.
> After successful merges, identify and delete the source branches that were successfully merged, including local and remote branches where applicable.
> Never delete branches that were not successfully merged.
> Verify that the target branch contains the intended changes and that the repository is left in a clean state.
> Produce a final summary containing branches examined, selected branches, merged branches, skipped branches, conflicts encountered, conflict resolution decisions, build results, test results, code review findings, deleted branches, and any remaining issues.
> Preserve all relevant context, decisions, unresolved issues, and repository state information necessary to resume the work later.
> Stop working after completing the merge and cleanup process. Do not start unrelated development work.
>
>
>
> Create a Claude Skill that
> Ensures every implementation follows sound architecture, maintainability, simplicity, and separation of concerns throughout the development lifecycle.
> The skill should enforce these principles:
> * SOLID – All five principles, without unnecessary abstractions.
> * DRY – Eliminate duplicated business logic while avoiding premature generalization.
> * KISS – Prefer the simplest solution that satisfies requirements.
> * Clean Architecture – Enforce dependency direction and separation of responsibilities.
> * Separation of Concerns – Keep business logic, infrastructure, presentation, and persistence appropriately isolated.
> * Dependency Injection – Use explicit dependencies and appropriate lifetimes.
> * Domain-Driven Design – Apply domain modeling where complexity justifies it.
> * Maintainability – Optimize for readability, testability, and future changes.
> * Design Patterns – Use patterns only when they solve an actual problem.
> * Technical Debt – Identify unnecessary complexity, architectural violations, and maintainability risks.
> Important: Do not force Clean Architecture, DDD, CQRS, or design patterns into every project. Choose complexity according to actual requirements.
> Mandatory workflow
> Before implementing:
> * Inspect existing architecture.
> * Understand dependencies and responsibilities.
> * Identify the simplest maintainable design.
> * Explain significant architectural decisions.
> After implementing:
> * Check SOLID, DRY and KISS.
> * Detect unnecessary abstractions and duplicated logic.
> * Verify dependency direction.
> * Build and run relevant tests.
> * Report remaining architectural debt.
>
>
>
> Create a claude skill that
> guides Claude through
> Requirements gathering.
> Functional and non-functional requirements.
> Database and API design.
> Architecture diagrams (Mermaid).
> Scalability and capacity estimation.
> Caching, queues and distributed systems.
> Reliability and fault tolerance.
> Architecture Decision Records (ADRs).
> Security and performance considerations.
> Producing a DESIGN.md before implementation.
> And can make the right choices for architectural decisions like
> Clean Architecture
> Domain-Driven Design (DDD)
> SOLID principles
> Microservices vs. Modular Monolith
> Database Design and Optimization
> Distributed Systems
> Event-Driven Architecture
> Scalability and Reliability
> Security Architecture
> Design Patterns
>
>
>
> Create Claude skills that does the following
> Tech Stack Selection Skill
> Recommended skill: tech-stack-architect
> The skill should act as a senior software architect responsible for selecting the most appropriate technologies for a project before implementation begins.
> Its primary objective is to prevent:
> * Unnecessary technology complexity.
> * Overengineering and premature scaling.
> * Incompatible technologies.
> * Unjustified adoption of trendy frameworks.
> * Vendor lock-in.
> * Excessive infrastructure and maintenance costs.
> * Technology choices that conflict with long-term requirements.
> * Budget issues (ex i want only free open source dependencies)
> 1. Required responsibilities
> The skill should:
> * Understand requirements
>     * Business requirements.
>     * Functional and non-functional requirements.
>     * Expected traffic and scalability.
>     * Performance and availability.
>     * Security and compliance.
>     * Development team capabilities.
>     * Budget and infrastructure constraints.
>     * Expected project lifespan.
> * Evaluate technology choices
>     * Programming languages.
>     * Frameworks.
>     * Backend architecture.
>     * Frontend frameworks.
>     * Databases and data storage.
>     * ORM and data access.
>     * Messaging and background processing.
>     * Caching.
>     * Authentication and authorization.
>     * Cloud providers and hosting.
>     * CI/CD and DevOps.
>     * Monitoring and logging.
>     * Testing frameworks.
> * Enforce engineering principles
>     * SOLID.
>     * DRY.
>     * KISS.
>     * YAGNI.
>     * Separation of Concerns.
>     * High Cohesion / Low Coupling.
>     * Maintainability.
>     * Testability.
>     * Security by Design.
> * Compare alternatives Every major technology decision must include:
>     * Recommended option.
>     * Alternative options.
>     * Advantages and disadvantages.
>     * Development complexity.
>     * Operational complexity.
>     * Performance implications.
>     * Long-term maintenance costs.
>     * Vendor lock-in risks.
>     * Reasons for rejecting alternatives.
> * Validate decisions
>     * Verify current official documentation.
>     * Check compatibility between versions.
>     * Check maturity and support lifecycle.
>     * Identify deprecated technologies.
>     * Verify licensing.
>     * Avoid unsupported assumptions.
>     * Distinguish proven facts from estimates.
> 2. Decision-making rules
> The skill must follow these rules:
> Principle	Requirement
> KISS	Prefer the simplest sufficient solution.
> YAGNI	Do not introduce unneeded capabilities.
> SOLID	Prefer maintainable and extensible designs.
> DRY	Avoid unnecessary duplication.
> Cost efficiency	Avoid unnecessary infrastructure.
> Compatibility	Verify technology interoperability.
> Scalability	Scale according to actual requirements.
> Maintainability	Optimize for long-term ownership.
> Critical rule: Never recommend microservices, Kubernetes, distributed caching, event-driven architecture, or additional infrastructure without demonstrating a concrete requirement.
> 3. Required deliverable
> Every evaluation should produce:
> * Project requirements.
> * Recommended technology stack.
> * Architecture recommendation.
> * Technology comparison matrix.
> * Compatibility assessment.
> * Cost and complexity assessment.
> * Risks and trade-offs.
> * Rejected alternatives and reasons.
> * Implementation roadmap.
> * Architecture Decision Records (ADRs).
> My recommendation: Make tech-stack-architect a mandatory architectural evaluation step before starting a new project or introducing a major technology into an existing project.
>
>
> Create claude skills that does the following
> Recommended skill name: performance-engineering
> Purpose: Systematically identify, measure, diagnose, and optimize application performance without introducing unnecessary complexity, regressions, or premature optimizations.
> 1. Performance analysis
> * Identify CPU, memory, I/O, network, and database bottlenecks.
> * Detect inefficient algorithms and unnecessary computations.
> * Identify performance regressions.
> 2. .Framework specific optimization
> * Garbage collection and memory allocations.
> * concurrency
> * collection performance.
> * Object pooling and caching.
> * Dependency injection overhead.
> * Thread pool utilization.
> 3. Database optimization
> * SQL query performance.
> * Entity Framework Core optimization.
> * N+1 query detection.
> * Index analysis.
> * Query plans and execution costs.
> * Connection pooling.
> 4. Architecture optimization
> * Reduce unnecessary abstraction and indirection.
> * Optimize service boundaries.
> * Efficient caching strategies.
> * Background processing.
> * Scalability and throughput.
> 5. Benchmarking and validation
> * Benchmark tools.
> * Load and stress testing.
> * Profiling.
> * Before/after measurements.
> * Performance regression testing.
> 6. Optimization safety
> * Never optimize without evidence.
> * Establish baseline measurements before changes.
> * Preserve SOLID, DRY, KISS and maintainability.
> * Avoid premature optimization.
> * Never sacrifice correctness for speed.
> * Run existing tests after every change.
> * Reject optimizations that provide no measurable benefit.
> Mandatory optimization workflow
> * Inspect the entire relevant codebase.
> * Establish measurable performance baselines.
> * Identify and rank bottlenecks by impact.
> * Propose optimizations with measurable expected benefits.
> * Implement the highest-impact optimization first.
> * Run tests, benchmarks and regression checks.
> * Compare before-and-after measurements.
> * Document improvements, trade-offs and remaining bottlenecks.
>
>
>
> Create a Claude skill that does this
> Produce a document or Print in chat a map of the repo,project
> Where is everything and what anything does
>
>
> Create a Claude skill that
> Creates testing profiles,end user personas and reviewers and audits the app until there are no issues left. Or until other conditions are satisfied
>
>
> Create a claude skill that collects all open decisions to be resolved for me to answer them using the related artifact creation skill if it exists
>
>
>
>
> Create a claude skill that
> Reads a project or a specification for a project or feature and implements all kinds of tests (unit,integration,smoke,live,uat,end to end,headless etc..)
>
>
>
> Create a Claude Skill to
> Read reputable sources,docs
> Select the perfect role,persona to
> Teach,Explain,Visualize,provide example examples to me for
> X
> The correct way
> In a simple hands on practical manner
> regardless of my level
> step by step
> in as few characters as possible
> as quickly as possible
> in one response.
> When working with files include the file paths
> When choosing images select ones that depict correct technique,principles
