# Databases, Data Engineering, and Analytics

## Steps for every technology here
- Source Profiling and Discovery: profile source systems, formats, distributions, null patterns, volumes, update cadence, and data ownership before design. Deliverable: a source inventory and profiling report. Acceptance: known limitations and representative sampling.
- Data Contract Definition: specify field names, types, semantics, optionality, freshness, ownership, and compatibility expectations at data boundaries. Deliverable: versioned data contracts. Acceptance: unambiguous meaning and controlled schema change.
- Conceptual and Logical Modeling: model entities, relationships, measures, identifiers, and business concepts independently of storage technology. Deliverable: conceptual and logical models. Acceptance: consistent business definitions and cardinality.
- Physical Schema Design: translate logical models into tables, collections, partitions, constraints, and indexes for actual access patterns. Deliverable: deployable physical schemas. Acceptance: integrity and efficient access.
- Query and Access-Pattern Design: design retrieval, aggregation, filtering, joins, and pagination around measured application and analytical workloads. Deliverable: optimized query patterns. Acceptance: bounded scans and correct results.
- Data Ingestion Engineering: implement extraction, validation, checkpointing, deduplication, and source-change handling for incoming data. Deliverable: restartable ingestion jobs. Acceptance: complete and traceable ingestion.
- Transformation and ELT Modeling: transform raw data into standardized, reusable, documented layers with explicit business rules. Deliverable: tested transformation models. Acceptance: reproducibility and consistent definitions.
- Stream Processing Design: design event-time handling, windows, late data, state stores, checkpoints, and recovery for streaming workloads. Deliverable: stream processing topology. Acceptance: correct handling of replay and late events.
- Batch Orchestration and Scheduling: define task dependencies, schedules, retries, backfills, concurrency, and operational ownership. Deliverable: observable orchestration workflows. Acceptance: restartability and predictable scheduling.
- Data Quality Rule Engineering: create checks for completeness, validity, uniqueness, referential integrity, freshness, and business invariants. Deliverable: automated quality tests and thresholds. Acceptance: actionable detection of incorrect data.
- Data Lineage and Cataloging: record source-to-consumer lineage, definitions, owners, classifications, and transformation history. Deliverable: searchable catalog and lineage graph. Acceptance: traceability and ownership.
- Metadata and Master Data Management: manage reference data, identifiers, golden records, metadata standards, and controlled stewardship workflows. Deliverable: master data rules and metadata assets. Acceptance: deduplication and consistent identity.
- Data Governance and Stewardship: assign accountability, define data policies, review access, and establish issue resolution and change procedures. Deliverable: governance roles and operating procedures. Acceptance: clear ownership and enforceable controls.
- Privacy and Sensitive Data Handling: classify personal or confidential fields, minimize collection, apply masking, and define retention and deletion workflows. Deliverable: data classification and handling rules. Acceptance: privacy obligations and least exposure.
- Data Access Control: apply role-based or attribute-based access, row and column restrictions, service identities, and audit trails. Deliverable: approved data permissions. Acceptance: least privilege and verifiable access.
- Database Performance Tuning: inspect query plans, indexes, locks, memory, storage, statistics, and workload contention to isolate bottlenecks. Deliverable: tuning recommendations and measured changes. Acceptance: improved performance without altered results.
- Partitioning and Lifecycle Management: choose partition keys, retention tiers, clustering, archival, and deletion policies based on workload and lifecycle. Deliverable: partition and retention configuration. Acceptance: predictable performance and compliant retention.
- Consistency and Transaction Strategy: select isolation, atomicity, replication, conflict handling, and consistency guarantees for data operations. Deliverable: documented consistency model. Acceptance: explicit guarantees and safe concurrent updates.
- Replication and High Availability: configure replicas, failover, quorum, recovery points, and read routing for the selected database platform. Deliverable: replication and failover design. Acceptance: tested failover and understood data-loss bounds.
- Backup and Restore Validation: define backup frequency, encryption, retention, restore procedures, and periodic recovery exercises. Deliverable: verified backup and restore runbooks. Acceptance: successful recovery within stated objectives.
- Warehouse and Lakehouse Layering: separate raw, standardized, curated, and serving layers with documented transformation ownership. Deliverable: layered analytical data architecture. Acceptance: traceable transformations and reusable datasets.
- Analytical Semantic Modeling: define reusable measures, dimensions, grain, relationships, hierarchies, and metric definitions for reporting. Deliverable: a governed semantic model. Acceptance: consistent calculations across reports.
- Dashboard and Report Engineering: design decision-focused dashboards with clear metrics, filters, time context, and accessible visual presentation. Deliverable: validated reports and dashboards. Acceptance: accurate interpretation and useful decision support.
- Experiment and Metric Analysis: define event schemas, populations, denominators, attribution windows, and statistical safeguards for product analysis. Deliverable: metric specifications and analysis datasets. Acceptance: reproducible calculations and valid comparisons.
- Feature Data Preparation: build training and evaluation datasets with leakage checks, temporal splits, feature definitions, and reproducible transformations. Deliverable: versioned ML-ready datasets. Acceptance: valid splits and no unintended target leakage.
- Data Observability: monitor freshness, volume, schema drift, distribution changes, pipeline health, and downstream impact. Deliverable: data quality dashboards and alerts. Acceptance: early detection with actionable ownership.
- Data Cost Optimization: reduce compute, storage, transfer, scan volume, retention waste, and duplicated transformations. Deliverable: measured cost optimization backlog. Acceptance: lower cost without hidden quality loss.
- Data Migration and Cutover: plan schema conversion, historical backfill, validation, dual runs, cutover, and rollback for platform changes. Deliverable: migration scripts and reconciliation evidence. Acceptance: no unexplained data discrepancies.
- Data Platform Documentation: document source contracts, models, transformations, lineage, quality expectations, and operating procedures. Deliverable: maintained data documentation. Acceptance: documentation matches pipeline behavior.
- Data Product Lifecycle Management: define dataset purpose, owner, consumers, service expectations, versioning, deprecation, and support model. Deliverable: a governed data product specification. Acceptance: reliable consumption and clear lifecycle management.

## business-intelligence-and-reporting: Business Intelligence and Reporting
scope: Power BI, Tableau, Looker, semantic models, dashboards, operational reporting, and decision metrics
evidence: semantic models, dashboards, and reports
keep: accurate metrics and interpretable visualizations

## data-governance-and-quality: Data Governance and Quality
scope: data stewardship, cataloging, lineage, retention, privacy, quality rules, and access governance
evidence: data policies, quality rules, and lineage records
keep: trusted data and accountable ownership

## data-modeling-and-architecture: Data Modeling and Architecture
scope: conceptual, logical, and physical models, data contracts, ownership, and lifecycle across platforms
evidence: data models, dictionaries, and architecture decisions
keep: consistent definitions and traceable lineage

## data-warehouse-and-lakehouse-engineering: Data Warehouse and Lakehouse Engineering
scope: Snowflake, BigQuery, Databricks, Delta Lake, Iceberg, warehouse layers, and lakehouse architecture
evidence: warehouse models, lakehouse tables, and data products
keep: governed access and efficient analytical workloads

## database-administration-and-reliability: Database Administration and Reliability
scope: database installation, configuration, access, replication, backup, recovery, upgrades, and operational monitoring
evidence: database runbooks and reliability controls
keep: recoverability and predictable administration

## etl-and-elt-pipeline-engineering: ETL and ELT Pipeline Engineering
scope: batch ingestion, transformation, orchestration, incremental loads, and data warehouse pipelines
evidence: reproducible data pipelines
keep: accurate transformations and restartability

## graph-search-and-vector-database-engineering: Graph, Search, and Vector Database Engineering
scope: Neo4j, graph query models, Elasticsearch, OpenSearch, vector indexes, and similarity retrieval
evidence: graph models, search indexes, vector collections, and query services
keep: relevance, index quality, and explainable retrieval behavior

## nosql-and-document-database-engineering: NoSQL and Document Database Engineering
scope: MongoDB, DynamoDB, Cassandra, Couchbase, Redis, document stores, key-value stores, and wide-column systems
evidence: collections, access patterns, indexes, and persistence adapters
keep: access-pattern fit and controlled consistency

## relational-database-engineering: Relational Database Engineering
scope: PostgreSQL, SQL Server, MySQL, MariaDB, Oracle, SQLite, relational schemas, and SQL execution
evidence: schemas, queries, migrations, indexes, and database tests
keep: integrity, consistency, and query efficiency

## streaming-and-real-time-data-engineering: Streaming and Real-Time Data Engineering
scope: Kafka, Pulsar, event streams, stream processors, delivery semantics, and real-time analytics
evidence: stream topologies and event contracts
keep: ordering, replayability, and bounded processing
