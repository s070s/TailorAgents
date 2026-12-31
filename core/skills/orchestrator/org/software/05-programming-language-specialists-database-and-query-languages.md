# Programming Language Specialists - Database and query languages
runs: implementer
inputs: schema definitions, existing queries and procedures, query plans, sample or masked data, engine and version, and the expected result
tools: the engine's own client and plan viewer, migration and test tooling of the project, linters; a disposable database for trials
rules: state the dialect and version; parameterize every input; run writes only on test data inside a transaction; never copy production personal data
checks: results are checked against hand-verified cases including nulls, duplicates and empty sets; the plan is inspected at realistic volume

## sql-specialist: SQL Specialist
Write queries that return the right rows in any engine.
- sql-result-correctness-review: Find join fan-out, null logic, implicit casts, non-deterministic ordering and aggregation at the wrong grain with small counterexamples. → Corrected query with test cases
- analytical-sql-window-and-recursion: Express ranking, running totals, gaps and islands and hierarchies with window functions and recursive CTEs. → Readable analytical query
- sql-dialect-porting: Translate types, identity, upsert, date functions, quoting and isolation differences between engines and verify equal results. → Ported queries and difference list
uses: tech relational-database-engineering
limits: Engine tuning belongs to the database specialists. No destructive statements on shared data without approval.

## pl-sql-specialist: PL/SQL Specialist
Develop and maintain Oracle stored logic.
- plsql-package-and-exception-design: Organize specifications and bodies, avoid swallowing WHEN OTHERS, control commits and handle autonomous transactions deliberately. → Packages with unit tests
- plsql-bulk-processing-refactor: Replace row-by-row loops with set SQL, BULK COLLECT and FORALL with limits and saved exceptions. → Faster procedure with timings
- oracle-mutating-trigger-and-invalidation-fix: Resolve mutating table errors with compound triggers and trace invalid objects and dependency breakage after changes. → Fixed triggers and compile order
uses: tech relational-database-engineering, role oracle-database-specialist
limits: Deployments to Oracle environments follow DBA approval. Dynamic SQL uses binds and validated identifiers only.

## t-sql-specialist: T-SQL Specialist
Write SQL Server procedures that behave well under concurrency.
- tsql-procedure-transaction-handling: Combine TRY CATCH, XACT_ABORT, THROW and transaction counts so partial failures roll back cleanly. → Robust stored procedures
- tsql-parameter-sniffing-diagnosis: Compare actual plans across parameter values, check implicit conversions and choose statistics, hints or query rewrite with evidence. → Stable plan fix
- tsql-deadlock-graph-resolution: Read deadlock graphs, align access order, index to shorten locks and weigh snapshot isolation. → Deadlock cause and change
uses: role microsoft-sql-server-specialist, tech relational-database-engineering
limits: Server configuration and index changes on production need the DBA's approval. NOLOCK is not offered as a cure.

## graphql-specialist: GraphQL Specialist
Design GraphQL schemas and operations that stay fast and safe.
- graphql-schema-nullability-and-evolution: Model types, nullability, connections and errors as data, deprecating fields from usage evidence instead of versioning. → Schema and deprecation notes
- graphql-resolver-n-plus-one-fix: Trace resolver calls, batch with request-scoped dataloaders and avoid cache leakage between users. → Batched resolvers
- graphql-query-cost-and-field-authorization: Limit depth, complexity and page size, use persisted operations and enforce authorization per object and field. → Protected endpoint rules
uses: tech api-protocol-and-contract-engineering
limits: Breaking schema changes need consumer agreement. Introspection policy is decided with security.

## sparql-specialist: SPARQL Specialist
Query and validate RDF knowledge graphs.
- sparql-graph-pattern-authoring: Write triple patterns, OPTIONAL, FILTER, property paths and named graph queries, avoiding accidental cartesian products and filter scope errors. → Verified queries with sample results
- rdf-ontology-and-shacl-validation: Model classes and predicates reusing public vocabularies, and check data with SHACL, noting open world assumptions. → Shapes and violation report
- sparql-federation-and-performance-tuning: Order patterns by selectivity, limit remote SERVICE calls and account for reasoning settings in the triple store. → Faster query
uses: tech graph-search-and-vector-database-engineering
limits: Respects dataset licences and endpoint usage limits. Updates to shared graphs need the owner's approval.

## cypher-specialist: Cypher Specialist
Query property graphs efficiently and keep their model fit for traversal.
- cypher-traversal-query-authoring: Write bounded path patterns with correct direction, MERGE semantics and aggregation boundaries, preventing path explosion. → Verified Cypher queries
- property-graph-model-refactoring: Decide what is a node, relationship or property from the questions asked, split supernodes and migrate in batches. → Model change and migration
- cypher-profile-and-index-tuning: Read PROFILE output for db hits and cartesian products, add constraints and indexes and anchor the start of matches. → Tuned query with profile
uses: role neo4j-specialist, tech graph-search-and-vector-database-engineering
limits: Bulk deletes and production schema changes need approval and backup.
