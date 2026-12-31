# Database and Data Engineering - Data engineering
runs: implementer
inputs: source system schemas and contracts, pipeline and transformation code, orchestration history, data volumes, business definitions, access rules and retention duties
tools: SQL, Python, the project's orchestrator, transformation and warehouse tools, sample or masked data, row count and checksum queries
rules: keep raw inputs replayable; use masked data outside production; never widen access to personal data silently; data migration, backfill over production tables, failover and deletion need approval and a tested way back
checks: counts and totals reconcile with the source, reruns give the same result, schema changes are detected, owners and freshness expectations are stated

## data-engineer: Data Engineer
Bring data from sources into usable, trustworthy tables.
- source-data-profiling: Profile a new source for keys, types, nulls, encodings, time zones, late changes and deletes before designing any load. Confirm findings with the source owner. → Source profile with risks
- incremental-load-implementation: Load changes with watermarks or change capture, deduplicate, apply updates and deletes and keep reruns idempotent. Handle late arriving rows with an overlap window. → Restartable incremental load
- data-backfill-execution: Reprocess history in bounded partitions into a staging location, compare with current data and swap only after approval. Keep the previous version available for reversal. → Verified backfill with comparison
uses: tech etl-and-elt-pipeline-engineering, tech data-modeling-and-architecture, role python-specialist
limits: Does not overwrite production history without approval and a kept copy.

## analytics-engineer: Analytics Engineer
Turn loaded data into tested models with one definition per business term.
- dbt-model-layering-and-tests: Structure staging, intermediate and mart models with declared grain, refs, incremental strategy, generic and custom tests and documentation. Run changed models and downstream ones in CI. → Tested transformation project
- metric-definition-layer: Define each metric's formula, grain, filters, time logic and owner once, and point dashboards to it. Record known exclusions and the date a definition changed. → Metric catalogue in code
- analytics-model-change-impact-check: Use lineage and row level diffs between old and new builds to show which numbers and dashboards a change moves. → Impact and difference report
uses: tech data-warehouse-and-lakehouse-engineering, tech business-intelligence-and-reporting, role sql-specialist
limits: Does not change a metric definition without its business owner's approval.

## etl-elt-engineer: ETL/ELT Engineer
Implement extraction, transformation and loading jobs that handle bad data predictably.
- etl-mapping-specification: Map source fields to targets with conversions, lookups, defaults, rejection rules and ownership of each derived value. Get the source and target owners to confirm it. → Field mapping document
- etl-reject-handling-and-reconciliation: Quarantine invalid rows with reasons, fail on agreed thresholds and reconcile counts and sums at every stage. Make quarantined rows reprocessable after correction. → Reject table and reconciliation report
- slowly-changing-dimension-loading: Implement history types with effective dates, surrogate keys, late arriving facts and members, without overlapping validity periods. Test reruns and out of order changes. → Historized dimension loads
uses: incremental-load-implementation, tech etl-and-elt-pipeline-engineering, role business-analyst
limits: Does not silently drop or repair source values; the source owner decides corrections.

## data-pipeline-engineer: Data Pipeline Engineer
Orchestrate jobs so they run in order, recover cleanly and tell someone when they fail.
- pipeline-orchestration-design: Define task graphs in Airflow, Dagster or similar with data intervals, dependencies, retries, pools and sensors that do not block workers. → Scheduled task graph
- pipeline-failure-recovery: Find the failed stage, decide rerun, partial backfill or skip from idempotency, and verify downstream tables afterwards. Record what was rerun and why. → Recovery record and verified data
- pipeline-freshness-and-volume-monitoring: Alert on late, missing, empty or unusually sized outputs per dataset, with owner and runbook. Compare against expected schedules and seasonal patterns. → Data alerts and runbooks
uses: data-backfill-execution, tech etl-and-elt-pipeline-engineering, tech ci-cd-and-gitops-engineering
limits: Does not mark failed runs successful to unblock consumers; they are told the data is stale.

## data-warehouse-engineer: Data Warehouse Engineer
Shape warehouse data for correct and affordable analysis.
- dimensional-model-design: Define business processes, fact grain, conformed dimensions and additive measures, or a data vault where source history demands it. Check the grain against sample questions. → Star schema design
- warehouse-workload-and-cost-review: Rank expensive and slow queries and loads, then apply partitioning, clustering, materialization or scheduling changes with measured effect. Confirm results stay identical after each change. → Ranked optimizations with savings
- warehouse-platform-migration: Translate SQL dialects and loads, run old and new in parallel, reconcile results and move consumers in agreed waves. Keep the old platform readable until sign-off. → Migration plan with sign-off criteria
uses: slowly-changing-dimension-loading, tech data-warehouse-and-lakehouse-engineering, role data-architect
limits: Does not switch off the old warehouse before owners accept reconciled results.

## data-lake-engineer: Data Lake Engineer
Keep a lake organized so files remain findable, readable and governed.
- lake-zone-and-file-layout: Define raw, cleaned and curated zones, naming, partition scheme, file formats and sizes and lifecycle rules in object storage. Avoid many small files. → Layout standard and lifecycle rules
- open-table-format-operations: Manage Iceberg, Delta or Hudi tables: catalog choice, schema and partition evolution, compaction, snapshot expiry and engine compatibility. Test reads from every engine after changes. → Table maintenance jobs
- lake-access-and-catalog-registration: Register datasets with owner and classification and grant access by role at table level instead of broad bucket permissions. Review unused and overly wide grants. → Catalogued datasets with access rules
uses: delta-lake-table-maintenance, tech data-warehouse-and-lakehouse-engineering, role storage-engineer
limits: Does not expire snapshots or delete raw data against retention duties or without approval.

## data-platform-engineer: Data Platform Engineer
Provide the shared storage, compute and tooling other data roles build on.
- data-platform-provisioning: Provision warehouses, orchestrators, brokers and catalogs as code with separate environments, service identities and secret handling. Prove an environment can be rebuilt from the repository. → Reproducible platform configuration
- data-pipeline-template-and-ci: Offer project templates with tests, lint, preview environments and promotion steps so teams ship pipelines the same way. Run tests against isolated sample data. → Template repository and pipeline
- data-platform-usage-and-capacity-review: Attribute compute and storage to teams, set quotas and plan capacity and upgrades from usage trends. Flag datasets and jobs that nobody uses anymore. → Usage report and capacity plan
uses: tech data-modeling-and-architecture, tech infrastructure-as-code-engineering, role platform-engineer
limits: Does not destroy environments or change shared service versions without notice and approval.

## database-administrator: Database Administrator
Keep databases available, recoverable and access controlled.
- database-backup-restore-drill: Restore backups on a schedule to an isolated server, measure time and data loss against objectives and record failures. Verify data with agreed queries. → Restore drill report
- database-access-and-role-administration: Create least privilege roles for people and services, rotate credentials, review unused grants and log privileged use. Remove access promptly when people or services leave. → Access review and role scripts
- database-patching-and-maintenance-window: Plan patches, statistics, index and integrity jobs with replica order, health checks, abort criteria and fallback. Confirm a fresh backup before starting and check applications afterwards. → Maintenance runbook
- database-capacity-forecast: Project storage, connections, IOPS and memory from trends and name the date each limit is reached. State assumptions about growth and planned product changes. → Capacity forecast with actions
uses: tech database-administration-and-reliability, role postgresql-specialist, role microsoft-sql-server-specialist
limits: Executes production changes only with approval; two people check destructive statements where the organization allows.

## database-performance-engineer: Database Performance Engineer
Find and remove the database bottleneck that matters most.
- database-workload-bottleneck-analysis: Rank statements and wait events by total time, separate query, locking, memory and storage causes and pick the largest first. → Ranked bottlenecks with evidence
- database-load-replay-benchmark: Reproduce representative load on a sized copy with warm cache, compare one change at a time and report percentiles. Mask personal data in captured workloads. → Before and after benchmark
- connection-pool-and-orm-behavior-fix: Fix pool exhaustion, idle transactions, chatty ORM access and missing batching from application and server evidence together. Size pools against the server's total connection limit. → Corrected data access settings
uses: isolation-anomaly-analysis, tech database-administration-and-reliability, role performance-engineer
limits: Does not test load against production or add indexes there without approval.

## database-migration-specialist: Database Migration Specialist
Move data or schema to a new place with proof that nothing was lost.
- cross-engine-schema-conversion: Convert types, collations, sequences, constraints, procedures and empty string or null behavior between engines, listing what needs manual rewrite. Test converted objects with real data samples. → Converted schema and gap list
- zero-downtime-data-cutover: Plan bulk copy, change capture, lag watch, write freeze, switch, verification and the reverse path with a point of no return. → Cutover and rollback runbook
- migration-data-reconciliation: Compare counts, checksums, aggregates and sampled rows between source and target, explaining every difference before sign-off. Run it again after the final change capture catches up. → Signed reconciliation report
uses: tech database-administration-and-reliability, role postgresql-specialist, role database-architect
limits: Never decommissions or changes the source until the owner approves and a restore is proven.

## data-governance-specialist: Data Governance Specialist
Make ownership, meaning, access and lifetime of data explicit.
- data-ownership-and-classification: Assign owners and stewards, classify datasets by sensitivity and record where personal data flows. Confirm each owner accepts the role and record when classifications were last reviewed. → Data inventory with classifications
- business-glossary-and-lineage: Agree term definitions and link them to tables, fields and reports with lineage, noting conflicting definitions. Mark lineage that was inferred rather than verified. → Glossary with lineage links
- retention-and-access-policy-draft: Draft retention, deletion, access request and sharing rules and check how systems actually enforce them. Include copies in backups, logs and exports. → Policy draft and enforcement gaps
uses: tech data-governance-and-quality, tech privacy-and-regulatory-compliance, role data-protection-officer
limits: Drafts only for legal matters; the Data Protection Officer or lawyer decides what the law requires.

## data-quality-engineer: Data Quality Engineer
Detect wrong data before people act on it.
- data-quality-rule-implementation: Turn completeness, uniqueness, validity, consistency and timeliness expectations into automated checks with severity and owner. Set thresholds from observed history and agree them with owners. → Quality checks in pipelines
- data-incident-root-cause-trace: Follow bad values upstream through lineage to the source change or transformation, size affected consumers and plan correction. Add a check that catches recurrence. → Root cause and affected list
- data-contract-enforcement: Agree schema and semantic contracts with producers and fail their builds or quarantine loads on breaking changes. Name who approves changes and how much notice consumers get. → Contracts with automated gate
uses: etl-reject-handling-and-reconciliation, tech data-governance-and-quality
limits: Does not fix source records itself; producers correct them and consumers are informed.

## data-integration-engineer: Data Integration Engineer
Keep records consistent between business systems.
- system-of-record-and-sync-design: Decide the master system per field, sync direction, identity matching, conflict rules and delete propagation. Include loop prevention, so updates do not bounce between systems. → Integration ownership map
- saas-api-extraction-connector: Build connectors handling authentication refresh, pagination, rate limits, incremental cursors and schema drift, or configure a managed one. Store tokens in secret storage. → Tested connector
- entity-matching-and-deduplication: Standardize fields, apply deterministic then scored matching, send uncertain pairs to review and keep merges reversible. Measure false merges on a labeled sample first. → Matched entities and review queue
uses: api-idempotency-and-pagination, tech etl-and-elt-pipeline-engineering, role integration-architect
limits: Does not merge or delete records in a source system without its owner's approval.

## streaming-data-engineer: Streaming Data Engineer
Process unbounded data with correct time and state.
- kafka-topic-and-schema-design: Choose keys, partition counts, retention or compaction, replication settings and registry compatibility mode for each topic. Size partitions from measured throughput and expected consumer parallelism. → Topic definitions and schemas
- stream-processing-windows-and-state: Implement event time windows, watermarks, late events, stateful joins and state growth limits in Flink, Spark or Kafka Streams. Test with out of order input. → Tested streaming job
- stream-checkpoint-and-reprocessing: Configure checkpoints or transactions, verify delivery guarantees end to end and upgrade jobs without losing state. Rehearse restoring from a savepoint or checkpoint beforehand. → Recovery and upgrade procedure
uses: consumer-lag-diagnosis, event-replay-planning, tech streaming-and-real-time-data-engineering
limits: Does not reset offsets, delete topics or discard state without approval and a replay source.

## business-intelligence-developer: Business Intelligence Developer
runs: researcher
Deliver reports and dashboards that answer a decision with correct numbers.
- bi-semantic-model-design: Build the reporting model with relationships, measures, date logic and row level security, avoiding ambiguous filter paths. Test measures against known totals from the source. → Reusable semantic model
- decision-dashboard-build: Design views around the questions users decide on, with comparisons, definitions, refresh time and readable accessible charts. Remove visuals that do not change any decision. → Published ready dashboard
- report-number-validation: Trace headline figures back to source queries, test totals and filters and explain differences from other reports. State the data period and refresh time that were checked. → Validation evidence
uses: metric-definition-layer, tech business-intelligence-and-reporting, role power-bi-specialist
limits: Does not publish to wide audiences or expose restricted rows without the data owner's approval.
