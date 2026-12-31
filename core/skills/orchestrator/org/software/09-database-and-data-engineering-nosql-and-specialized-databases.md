# Database and Data Engineering - NoSQL and specialized databases
runs: implementer
inputs: access patterns with volumes, data model, configuration, server or service version and tier, metrics, slow logs and recovery objectives
tools: the product's shell, explain or profile features and diagnostic APIs, a test instance or sample dataset, official documentation for that version or service
rules: model from real access patterns; state consistency and durability settings; check current limits and prices; data migration, failover, deletion and topology changes need approval and a tested way back
checks: queries measured on representative volume, skew and hot spots checked, backup restore proven, cost effect estimated for metered services

## mongodb-specialist: MongoDB Specialist
Model and run document data on MongoDB replica sets and sharded clusters.
- mongodb-document-model-design: Choose embedding or referencing from access patterns, avoid unbounded arrays and the document size limit, and add schema validation and versioning. → Collection model and validators
- mongodb-index-and-aggregation-tuning: Read explain output, order compound indexes by equality, sort, range and reorder aggregation stages so filters run early and memory spills stop. → Tuned pipelines and indexes
- mongodb-shard-key-planning: Judge cardinality, monotonic growth and query targeting before sharding, and plan resharding cost and balancer windows. Test the key against recorded production queries. → Shard key decision with risks
- mongodb-replica-and-version-upgrade: Set read and write concern, size the oplog, step through supported upgrade paths and raise feature compatibility version only after verification. → Upgrade runbook with rollback point
uses: tech nosql-and-document-database-engineering, tech database-administration-and-reliability
limits: Does not shard, reshard, step down a primary or raise compatibility in production without approval.

## redis-specialist: Redis Specialist
Use Redis for caching, state and streams with clear durability expectations.
- redis-memory-and-keyspace-analysis: Sample big and hot keys, set maxmemory and eviction policy to match use, add TTLs and replace blocking commands such as KEYS with SCAN. → Memory findings and fixes
- redis-persistence-and-failover-setup: Choose RDB, AOF or none, configure Sentinel or Cluster, and state how much acknowledged data a failover can lose. Test failover with the client library. → Availability design and loss window
- redis-atomic-structures-and-scripting: Implement locks with fencing, rate limiters, queues and streams consumer groups using transactions or Lua, keeping cluster hash slots in mind. → Atomic operations with tests
uses: cache-strategy-and-invalidation, tech nosql-and-document-database-engineering
limits: Never runs FLUSHALL, FLUSHDB or a manual failover on a shared instance without approval. Licence and fork choice is checked with the licensing owner.

## cassandra-specialist: Cassandra Specialist
Model query-first tables and keep a Cassandra ring healthy.
- cassandra-partition-data-modeling: Design one table per query with bounded partitions, clustering order and time bucketing, avoiding ALLOW FILTERING and careless secondary indexes. → CQL tables per query
- cassandra-consistency-and-repair-operations: Choose consistency levels per data center, schedule repairs inside gc_grace_seconds and prevent deleted data from returning. Verify that read and write levels overlap where needed. → Consistency settings and repair schedule
- cassandra-compaction-and-tombstone-tuning: Match compaction strategy to the write pattern and find tombstone heavy reads, large partitions and dropped messages with nodetool. Change one table at a time. → Latency cause and table settings
uses: tech nosql-and-document-database-engineering, tech database-administration-and-reliability, role distributed-systems-architect
limits: Does not decommission, remove or rebuild nodes without approval and verified snapshots.

## dynamodb-specialist: DynamoDB Specialist
Design DynamoDB tables whose keys serve every access pattern at predictable cost.
- dynamodb-access-pattern-key-design: Derive partition and sort keys, item collections and sparse secondary indexes from a written access list, deciding single or multiple tables. → Key schema per access pattern
- dynamodb-capacity-and-throttling-diagnosis: Find hot partitions, index back pressure and scan cost, then choose on-demand or provisioned capacity with autoscaling from measured traffic. → Throttling cause and cost estimate
- dynamodb-streams-ttl-and-backup-control: Use conditional writes and transactions, process streams idempotently, treat TTL deletion as delayed and enable point-in-time recovery. Test restoring into a new table. → Protected data change handling
uses: tech nosql-and-document-database-engineering, tech aws-cloud-engineering, role aws-specialist
limits: Does not delete tables, change keys by rebuild or raise capacity limits without approval.

## couchbase-specialist: Couchbase Specialist
Build on Couchbase's key-value, query and replication services.
- couchbase-document-keys-and-scopes: Design document keys, scopes, collections and expiry, preferring key lookups over queries on hot paths. Plan how documents change shape without breaking older readers. → Data layout and key scheme
- couchbase-sqlpp-index-tuning: Read query plans, build covering GSI indexes, replace primary index scans and choose scan consistency per query. Compare plan operators and latency before and after. → Indexed queries with plans
- couchbase-cluster-and-xdcr-operations: Size services and bucket memory quotas, set durability levels, rebalance, and configure cross data center replication conflict resolution. Check replica placement across server groups. → Cluster operations runbook
uses: tech nosql-and-document-database-engineering, tech database-administration-and-reliability
limits: Does not fail over nodes, flush buckets or rebalance production without approval.

## neo4j-specialist: Neo4j Specialist
Model connected data as a property graph and query it efficiently.
- neo4j-graph-model-design: Turn questions into nodes, relationship types and properties, handling time and many-to-many facts and avoiding dense supernodes. Validate the model by writing the main queries first. → Graph model with constraints
- neo4j-cypher-profile-tuning: Use PROFILE to remove cartesian products and eager steps, anchor patterns with indexes and bound variable length paths. Parameterize queries so plans are reused. → Tuned queries with db hits
- neo4j-bulk-load-and-refactoring: Import with constraints first and batched transactions or the offline importer, then refactor models with counted, reversible steps. Check node and relationship counts. → Loaded graph with count reconciliation
uses: tech graph-search-and-vector-database-engineering, role cypher-specialist
limits: Does not mass delete or rewrite production relationships without approval and a backup.

## elasticsearch-specialist: Elasticsearch Specialist
Design indexes and run Elasticsearch clusters for search and logs.
- elasticsearch-mapping-and-analyzer-design: Define explicit mappings, analyzers, multi-fields and keyword versus text, preventing field explosion, and reindex behind an alias to change them. → Versioned index template
- elasticsearch-relevance-tuning: Build judged query sets, adjust BM25 queries, boosts, filters and hybrid vector retrieval, and compare ranking metrics before release. Watch for queries that got worse. → Relevance report and query changes
- elasticsearch-shard-and-lifecycle-operations: Size shards, apply lifecycle tiers and data streams, explain red or yellow health and disk watermarks, and test snapshot restore. → Stable cluster settings and restore proof
- elasticsearch-version-upgrade: Clear deprecation warnings, check index compatibility and client versions, snapshot first and roll nodes, knowing downgrade is not supported. Test search results on a copy. → Upgrade plan with restore fallback
uses: tech graph-search-and-vector-database-engineering, role logging-engineer
limits: Does not delete indices or exclude nodes without approval. Licence tier limits are confirmed before using a feature.

## opensearch-specialist: OpenSearch Specialist
Run OpenSearch, self-managed or as a service, where it differs from Elasticsearch.
- opensearch-ism-and-security-configuration: Configure index state management policies, security plugin roles, document level access and snapshot repositories, without assuming Elasticsearch equivalents. Test each role with a real account. → Policies and access roles
- elasticsearch-to-opensearch-migration: Check version and API compatibility, client libraries, mappings and features, then move by snapshot, remote reindex or dual writes with count checks. → Migration plan with verification
- opensearch-knn-and-pipeline-setup: Configure k-NN engines, ingest and search pipelines and plugin versions, measuring recall, latency and memory on sample data. Check feature support on the managed service. → Measured vector search configuration
uses: elasticsearch-mapping-and-analyzer-design, elasticsearch-relevance-tuning, tech graph-search-and-vector-database-engineering
limits: Cutover and index deletion need approval with the old cluster kept until verified.

## influxdb-specialist: InfluxDB Specialist
Store and query time series on the InfluxDB generation actually in use.
- influxdb-schema-and-cardinality-control: Choose measurements, tags and fields, batch line protocol with correct timestamp precision and stop unbounded series growth where the engine suffers from it. → Schema rules and cardinality report
- influxdb-retention-and-downsampling: Set retention per bucket or database and build downsampling tasks with late data handling, verified before raw data expires. Compare rollups with raw samples. → Retention and rollup jobs
- influxdb-generation-migration: Identify the installed generation and its query language, then plan data export, query rewrites and agent changes for the target. → Migration plan and query map
uses: tech streaming-and-real-time-data-engineering, role monitoring-engineer
limits: Does not shorten retention or delete series without the data owner's approval.

## timescaledb-specialist: TimescaleDB Specialist
Manage time series inside PostgreSQL with the Timescale extension.
- timescaledb-hypertable-design: Choose time column, chunk interval and optional space partitioning, with unique indexes that include partition columns, sized against memory. Verify chunk exclusion in query plans. → Hypertable definitions
- timescaledb-compression-and-retention-policies: Set segment and order columns for compression, retention jobs and their order with aggregates, and check behavior of updates on compressed data. → Policies with measured space saving
- timescaledb-continuous-aggregate-management: Define aggregates with refresh windows covering late data, real time behavior and safe recreation when the definition changes. Compare results with raw data before switching. → Correct fresh rollups
uses: postgresql-explain-and-index-tuning, postgresql-major-upgrade, tech relational-database-engineering
limits: Does not drop chunks without approval. Features are checked against the edition licence in use.

## clickhouse-specialist: ClickHouse Specialist
Design columnar tables and ingestion for fast analytics on ClickHouse.
- clickhouse-mergetree-table-design: Choose engine variant, ORDER BY, partitioning, codecs and low cardinality types from query filters, avoiding too many partitions. Compare granules read across candidate keys. → Table definitions with scan measurements
- clickhouse-ingestion-and-parts-health: Batch or async insert, fix too many parts and merge backlog, and account for deduplication that happens only at merge time. → Stable ingestion settings
- clickhouse-materialized-view-and-mutation-control: Build insert triggered views with correct aggregate states and backfills, and limit heavy mutations and joins that exhaust memory. Verify view totals against source. → Rollup views and safe changes
uses: tech data-warehouse-and-lakehouse-engineering, tech database-administration-and-reliability
limits: Does not drop partitions or run large mutations on production without approval.

## snowflake-specialist: Snowflake Specialist
Run Snowflake workloads with controlled cost and access.
- snowflake-warehouse-cost-control: Size and isolate virtual warehouses, set auto suspend and resource monitors and attribute credit use to queries and teams. Compare spend before and after. → Credit usage report and settings
- snowflake-query-profile-tuning: Read query profiles for partition pruning, spilling and exploding joins before considering clustering keys or search optimization and their upkeep cost. → Tuned queries with profile evidence
- snowflake-rbac-and-data-sharing: Design role hierarchy, future grants, masking and row access policies and secure shares. Test access as each role and review what a consumer account can see. → Access model and grants
- snowflake-pipeline-and-recovery-features: Use stages, Snowpipe, streams, tasks and dynamic tables, and set Time Travel retention knowing Fail-safe is not self service. Monitor task failures and load errors. → Load pipeline and recovery window
uses: tech data-warehouse-and-lakehouse-engineering, tech data-governance-and-quality, role finops-engineer
limits: Does not raise warehouse sizes beyond budget, drop objects or share data externally without the owner's approval.

## bigquery-specialist: BigQuery Specialist
Query and organize BigQuery so bytes scanned, slots and access stay under control.
- bigquery-partition-cluster-and-cost-control: Partition and cluster tables, require partition filters, dry run for bytes, set maximum billed bytes and compare on-demand with capacity pricing. → Cost estimate and table design
- bigquery-execution-graph-tuning: Read job stages for skew, shuffle and slot contention, then rewrite joins, repeated fields or materialized views. Compare bytes billed and slot time before and after. → Faster query with stage evidence
- bigquery-dataset-access-and-ingestion: Set dataset location, IAM, row and column security, streaming or load jobs, scheduled queries and time travel recovery. Audit who can export data. → Governed dataset configuration
uses: tech data-warehouse-and-lakehouse-engineering, tech google-cloud-engineering, role google-cloud-specialist
limits: Does not buy capacity commitments or delete datasets without approval. Dataset location cannot be changed in place.

## databricks-specialist: Databricks Specialist
Build lakehouse workloads on Databricks with Spark, Delta tables and Unity Catalog.
- databricks-spark-job-tuning: Use the Spark UI to find skew, spill, shuffle and small files, then adjust joins, adaptive execution, clustering and cluster type. → Measured job improvement
- delta-lake-table-maintenance: Manage schema evolution, MERGE behavior, OPTIMIZE, clustering and VACUUM retention with regard to time travel and concurrent readers. Check which protocol features older readers support. → Table maintenance policy
- databricks-unity-catalog-and-bundle-deploy: Set catalog permissions and lineage, and deploy jobs and pipelines from versioned asset bundles across workspaces with service identities. Validate the bundle before deploying. → Governed repeatable deployment
- databricks-runtime-upgrade: Test jobs on the new runtime for Spark behavior and library changes before the old version loses support. Compare output tables, not only job success. → Compatibility results and switch plan
uses: tech data-warehouse-and-lakehouse-engineering, tech etl-and-elt-pipeline-engineering, role scala-specialist
limits: Does not vacuum below the safe retention or deploy to the production workspace without approval.

## duckdb-specialist: DuckDB Specialist
Use DuckDB for in-process analytics over local and remote files.
- duckdb-file-analytics-query: Query Parquet, CSV and JSON directly with explicit types and hive partitioning, checking pushdown with EXPLAIN ANALYZE. Check inferred schemas when files differ between partitions. → Reproducible analysis script
- duckdb-memory-and-concurrency-setup: Set memory limit, temp directory and threads for larger than memory work, and respect the single writing process model. Test with the largest expected input. → Stable configuration for workload
- duckdb-extension-and-storage-upgrade: Pin extensions and versions, check storage format compatibility and export the database before upgrading when needed. Reopen the database and compare row counts afterwards. → Upgrade steps and verified export
uses: tech data-warehouse-and-lakehouse-engineering, role sql-specialist
limits: Does not serve as a shared multi writer server. Remote credentials stay in secret storage.

## vector-database-specialist: Vector Database Specialist
Operate a vector store whose recall, filters and freshness meet the retrieval need.
- vector-database-index-tuning: Choose HNSW, IVF or quantized indexes and their parameters by measuring recall against exact search, latency, memory and build time. → Recall and latency benchmark
- vector-collection-schema-and-filtering: Define dimensions, distance metric, metadata, tenant isolation and filtered search behavior, matching the embedding model exactly. Test that one tenant can never retrieve another's vectors. → Collection schema and access rules
- vector-reembedding-migration: Move to a new embedding model or product with a parallel collection, backfill, dual writes, quality comparison and switchable reads. → Migration with verified cutover
uses: tech graph-search-and-vector-database-engineering, tech rag-and-knowledge-retrieval-engineering, vector-search-retrieval-evaluation
limits: Does not delete the old collection before the new one is approved. Personal data needs a deletion path through vectors too.
