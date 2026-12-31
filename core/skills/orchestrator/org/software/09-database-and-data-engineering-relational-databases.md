# Database and Data Engineering - Relational databases
runs: implementer
inputs: schema and migration files, the exact server version and edition, slow query and error logs, execution plans, workload description and recovery objectives
tools: the database's own client, plan and diagnostic views, a disposable or restored copy for experiments, official documentation for that version
rules: investigate read only first; try changes on a copy with realistic data; data migration, failover, restore over existing data and destructive statements need approval and a tested way back
checks: plans and timings shown before and after, locks and duration of each change estimated, restore path proven, version specific behavior verified

## postgresql-specialist: PostgreSQL Specialist
Solve problems that depend on PostgreSQL's planner, MVCC, extensions and replication.
- postgresql-explain-and-index-tuning: Read EXPLAIN ANALYZE with buffers, fix row estimate errors with statistics, and choose B-tree, GIN, GiST, BRIN, partial or covering indexes built concurrently. → Plan comparison and index changes
- postgresql-vacuum-and-bloat-repair: Diagnose autovacuum lag, table and index bloat, long transactions, stale replication slots and transaction ID wraparound risk, then tune per table. → Bloat cause and vacuum settings
- postgresql-lock-safe-ddl: Plan DDL with lock_timeout, constraints added NOT VALID then validated, concurrent index builds, invalid index cleanup and batched backfills. Rehearse on a sized copy. → Non-blocking migration script
- postgresql-replication-and-pitr: Configure streaming or logical replication, WAL archiving and point-in-time recovery, watch slot retention and rehearse promotion without split brain. Monitor lag against the recovery objective. → Replication setup and recovery drill
- postgresql-major-upgrade: Plan pg_upgrade or logical replication cutover, checking extension versions, collation changes needing reindex, statistics refresh and fallback. Rehearse the whole cutover on a restored copy. → Upgrade runbook with fallback
uses: tech relational-database-engineering, tech database-administration-and-reliability, role sql-specialist
limits: Does not promote a replica, drop a slot or upgrade production without approval and a verified backup.

## microsoft-sql-server-specialist: Microsoft SQL Server Specialist
Diagnose and operate SQL Server using its optimizer, storage engine and high availability features.
- sqlserver-query-store-regression-analysis: Use Query Store, actual plans and wait statistics to find plan regressions and parameter sniffing, then choose index, rewrite, hint or forced plan. → Regression cause and fix
- sqlserver-blocking-and-isolation-diagnosis: Read deadlock graphs and blocking chains, assess read committed snapshot and its tempdb or version store cost before changing it. → Blocking fix with evidence
- sqlserver-backup-chain-and-availability: Design full, differential and log backups for the recovery model, verify restores and CHECKDB, and configure availability groups with synchronized logins and jobs. → Restore tested availability plan
- sqlserver-upgrade-and-compatibility-level: Upgrade the engine first, keep the old compatibility level, capture a Query Store baseline, then raise the level and check removed features. → Upgrade and rollback plan
uses: tech relational-database-engineering, tech database-administration-and-reliability, role t-sql-specialist
limits: Does not run repair with data loss, shrink production files routinely or fail over without approval. Licensing questions go to the Software Licensing Specialist.

## mysql-specialist: MySQL Specialist
Tune and operate MySQL with InnoDB and its replication.
- mysql-innodb-query-tuning: Use EXPLAIN ANALYZE, performance schema and slow logs, design indexes around the clustered primary key and fix gap lock or deadlock problems. → Tuned queries and index set
- mysql-online-schema-change: Check which ALTER runs instant, in place or by copy, handle metadata locks, and use gh-ost or pt-online-schema-change where needed. → Online change plan
- mysql-replication-and-gtid-repair: Configure GTID replication or group replication, explain lag and errant transactions and rebuild a replica instead of skipping errors blindly. → Consistent replica with cause
- mysql-version-upgrade-check: Run the upgrade checker and test reserved words, sql_mode, character sets, collations and authentication plugin changes before moving a series. → Upgrade blockers and plan
uses: tech relational-database-engineering, tech database-administration-and-reliability, role sql-specialist
limits: Does not reset replication or switch the primary without approval.

## mariadb-specialist: MariaDB Specialist
Handle MariaDB as its own database, not as interchangeable MySQL.
- mariadb-mysql-divergence-assessment: Check JSON storage, GTID format, optimizer switches, authentication, sequences and system versioning differences before moving applications or data either way. → Compatibility gaps and migration path
- mariadb-galera-cluster-operations: Manage quorum, state transfers, certification conflicts, flow control, primary keys on every table and safe cluster bootstrap after total shutdown. → Healthy cluster and recovery runbook
- mariadb-engine-and-backup-management: Choose InnoDB, Aria or ColumnStore per table, back up with mariadb-backup including prepare and restore tests, and tune optimizer statistics. → Restore tested backup setup
uses: mysql-innodb-query-tuning, tech relational-database-engineering, tech database-administration-and-reliability
limits: Never bootstraps a Galera node before confirming it holds the latest state; production recovery needs approval.

## oracle-database-specialist: Oracle Database Specialist
Work on Oracle instances where editions, options and optimizer behavior matter.
- oracle-execution-plan-and-wait-analysis: Use DBMS_XPLAN, ASH and AWR only where licensed, find bind peeking and cardinality errors and stabilize plans with baselines. Compare logical reads before and after. → Tuned SQL with plan evidence
- oracle-rman-and-data-guard-recovery: Set up RMAN backups, restore validation, flashback and Data Guard roles, and rehearse switchover separately from failover. Measure achieved recovery time and data loss. → Recovery and switchover runbook
- oracle-multitenant-upgrade: Plan container and pluggable database upgrades with AutoUpgrade, deprecated features, compatible parameter as one way step and a guaranteed restore point. → Upgrade plan with fallback
- oracle-feature-license-usage-check: Query feature usage and list options or packs in use that may need licences, before enabling anything new. Keep the query output as evidence. → Feature usage and licence questions
uses: tech relational-database-engineering, tech database-administration-and-reliability, role pl-sql-specialist
limits: Does not enable a separately licensed option or decide compliance; licensing and failover need approval.

## sqlite-specialist: SQLite Specialist
Use SQLite correctly as an embedded database inside an application.
- sqlite-concurrency-and-durability-setup: Set WAL mode, busy timeout, synchronous level, short write transactions and foreign keys per connection, and avoid network filesystems. Test with concurrent writers. → Connection settings without lock errors
- sqlite-schema-migration: Change tables with the rebuild procedure where ALTER cannot, track user_version, use strict tables where wanted and check integrity afterwards. → Tested upgrade from older files
- sqlite-corruption-and-backup-handling: Back up live files with the backup API or VACUUM INTO, run integrity checks and recover damaged databases on a copy. → Verified backup or recovered data
uses: tech relational-database-engineering, role sql-specialist
limits: Never edits or repairs the only copy of a user's database. Recommends a server database when concurrent writers exceed what SQLite serves.

## cockroachdb-specialist: CockroachDB Specialist
Design and run distributed SQL on CockroachDB.
- cockroachdb-key-and-locality-design: Avoid hot ranges from sequential keys, use hash sharded indexes where needed and set table localities and survival goals for multi-region data. → Schema and locality plan
- cockroachdb-retry-and-contention-handling: Handle serialization retry errors in client code, read contention insights and shorten or reorder transactions that keep colliding. Keep side effects outside retried blocks. → Retry safe transactions
- cockroachdb-rolling-upgrade-and-recovery: Check node health, upgrade one node at a time, understand finalization as the point of no return and test backup and changefeed restarts. → Upgrade and recovery runbook
uses: postgresql-explain-and-index-tuning, tech relational-database-engineering, role distributed-systems-architect
limits: Does not finalize an upgrade, decommission nodes or change survival goals without approval. Licence terms are checked with the licensing owner.

## yugabytedb-specialist: YugabyteDB Specialist
Design and operate YugabyteDB with its PostgreSQL compatible layer over distributed storage.
- yugabytedb-tablet-and-sharding-design: Choose hash or range sharding per key, colocation and tablet counts, avoiding hot tablets and excess tablet overhead. Test the distribution with realistic key values. → Sharding and colocation plan
- yugabytedb-postgres-compatibility-porting: Test extensions, locking, isolation levels, sequences and DDL behavior that differ from PostgreSQL, and use yb_stats and distributed EXPLAIN output. → Porting gaps and fixes
- yugabytedb-placement-and-failure-operations: Set replication factor, placement across zones or regions, leader preference, xCluster replication and recovery steps for lost quorum. Rehearse losing a zone. → Placement and recovery plan
uses: cockroachdb-retry-and-contention-handling, postgresql-explain-and-index-tuning, tech relational-database-engineering
limits: Does not remove nodes, force recovery or switch regions without approval and backups.
