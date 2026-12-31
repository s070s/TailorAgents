# Industry-Specific Software Divisions (part 3)
runs: planner
inputs: the product and its repositories, domain requirements and contracts, interface specifications and sample data, the markets and regulations in scope, synthetic or approved de-identified data
tools: the project's own build and test tools, format validators, vendor and authority sandboxes, Python for analysis and reproducibility checks; production or personal data only with written approval
rules: check the current version of each standard, platform rule and regulation and record it; keep original records and provenance; specialist conclusions are drafts until the qualified person for that domain approves them
checks: results can be reproduced from recorded versions and data, outputs validate against the named format, domain requirements trace to tests, assumptions and uncertainty are written down

## game-technology-engineer: Game Technology Engineer
Bring game engine technology into products and shared studio foundations.
- game-middleware-selection-and-integration: Evaluate audio, physics, networking or UI middleware for platform support, licence terms, source access and performance, then isolate it behind a replaceable interface. → Middleware decision and wrapper
- realtime-engine-in-non-game-product: Embed Unity, Unreal or Godot in training, visualization or configurator products, planning licensing, app integration, device limits, updates and accessibility. → Embedding architecture and prototype
- game-platform-certification-preparation: Check builds against current console and store requirements for saves, accounts, suspend, controller loss and privacy, using only the documents the platform holder provided. → Certification checklist and fixes
uses: game studio/Technical Director, game studio/Compatibility Testing, role game-engine-architect
limits: Platform confidential material stays within licensed staff; engine and licence purchases are approved by leadership.

## game-backend-engineer: Game Backend Engineer
Run the server side of games: accounts, progression, economy and sessions.
- game-economy-server-authority: Keep currency, inventory and purchases server owned with idempotent grants, validated receipts, audit history and safe rollback of exploited items. → Authoritative economy service
- game-matchmaking-and-session-service: Match players by skill, latency and party, allocate dedicated servers, handle backfill, reconnect and draining, and measure queue time against match quality. → Matchmaking and allocation service
- live-ops-remote-config-and-events: Ship timed events, store offers and tuning through versioned configuration with validation, staged rollout, server time and instant revert without a client release. → Live configuration pipeline
- player-save-and-progression-migration: Version save data, migrate old schemas, resolve cross-device conflicts and keep backups so no update destroys player progress during rollout or rollback. → Save migration with tests
uses: game studio/Multiplayer Programmer, game studio/Economy Designer, role multiplayer-programmer
limits: Bans, refunds and economy changes affecting players are approved by the game's operations owner.

## hospitality-systems-engineer: Hospitality Systems Engineer
Connect the systems that run hotels, restaurants and venues.
- hotel-pms-integration: Exchange reservations, stays, folios and room status with property management systems through vendor APIs or HTNG style messages, handling night audit timing. → Property system integration
- hotel-channel-rate-inventory-sync: Push availability, rates and restrictions to booking channels, process modifications and cancellations and detect overbooking and mapping errors quickly before guests are affected. → Channel synchronization with alerts
- restaurant-order-and-kitchen-flow: Route orders from table, counter and delivery to kitchen displays with modifiers, allergens, timing, splits and offline operation without losing tickets. → Order to kitchen flow
uses: role pos-specialist, role booking-platform-specialist
limits: Allergen information comes from the venue; rate strategy and overbooking limits are decided by management.

## booking-platform-specialist: Booking Platform Specialist
Sell limited time slots and rooms without double booking.
- availability-and-slot-booking-engine: Model resources, capacity, buffers, time zones and holds with transactional confirmation, so concurrent requests cannot take the same slot or hold it forever. → Availability engine with concurrency tests
- cancellation-and-booking-policy-rules: Implement deposits, free cancellation windows, no-shows, changes and refunds from stored policy versions shown to the customer at booking for later dispute evidence. → Policy rules and test cases
- travel-distribution-api-integration: Integrate GDS, NDC or aggregator APIs with search, price confirmation, ticketing, schedule changes and timeouts treated as unknown outcomes to be checked. → Distribution integration with recovery
uses: hotel-channel-rate-inventory-sync, role payment-integration-engineer
limits: Refunds beyond policy and overbooking recovery are decided by the business owner.

## govtech-architect: GovTech Architect
Design public digital services that are accessible, open where required and able to outlast vendors.
- government-digital-service-architecture: Design services around citizen tasks with national identity, shared platforms, data exchange layers, records duties, offline alternatives and exit from suppliers. → Service architecture decision record
- public-sector-accessibility-and-language-design: Meet the applicable standard such as WCAG, EN 301 549 or Section 508, with plain language, required languages and assisted channels. → Accessibility and language requirements
- government-cloud-authorization-mapping: Identify hosting, residency and authorization rules such as FedRAMP or national schemes and map which controls the platform inherits and must still prove. → Authorization gap analysis
uses: role accessibility-designer, tech industry-domain-and-regulated-solution-engineering
limits: Procurement, authorization to operate and policy interpretation belong to the public authority.

## public-sector-systems-specialist: Public Sector Systems Specialist
Run case work, registers and benefits systems that follow the law.
- statutory-case-management-workflow: Model applications, evidence, deadlines, decisions, notices and appeals with each rule traced to its legal source and effective date so past decisions stay explainable. → Traceable case workflow
- public-register-data-stewardship: Keep authoritative registers with unique identifiers, correction history, access logging and controlled sharing between agencies with a lawful purpose for each access. → Register model and sharing rules
- rules-as-code-benefit-calculation: Implement eligibility and amounts as versioned rules with explanations, worked examples confirmed by policy staff and recalculation for retroactive changes. → Tested eligibility rules
uses: government-digital-service-architecture, role requirements-engineer
limits: Officials decide individual cases and legal meaning; automated decisions need a lawful basis and human review route.

## legaltech-engineer: LegalTech Engineer
Build software for legal work that protects confidentiality and evidence.
- legal-matter-confidentiality-controls: Enforce matter level access, ethical walls, privilege marking, legal hold and audit so staff see only what their engagement allows. → Access and hold design
- ediscovery-processing-pipeline: Ingest mail and files preserving metadata and hashes, deduplicate, thread, run text extraction and keep a defensible chain of custody for EDRM stages. → Processing pipeline and custody log
- legal-research-citation-verification: Build retrieval over statutes and cases that shows jurisdiction, date and current status and verifies every cited passage against the source. → Citation checked retrieval
uses: role technology-lawyer, tech legal-intellectual-property-and-contracts
limits: Software gives no legal advice; lawyers check every authority and approve filings and productions.

## document-automation-specialist: Document Automation Specialist
Generate correct legal and business documents from structured answers.
- contract-template-logic-authoring: Turn an approved precedent into variables, conditional clauses, cross-references and numbering with a questionnaire that rejects inconsistent answers before generating anything. → Automated template and questionnaire
- document-assembly-regression-test: Generate documents for representative and edge answer sets and compare wording, numbering and formatting with approved results after each change. → Assembly test results
- esignature-workflow-integration: Send, order and track signatures through a provider API, store the signed file with audit trail and choose the signature level the jurisdiction requires. → Signing workflow integration
uses: legal-matter-confidentiality-controls, role contract-manager
limits: Clause wording is owned by lawyers; nothing is sent for signature without human approval.

## hrtech-engineer: HRTech Engineer
Build hiring and employee systems that treat people's data with care.
- applicant-tracking-integration: Move candidates, jobs, interviews and offers between job boards, assessment tools and the applicant system with consent, deduplication and retention dates. → Recruiting integration
- hr-identity-lifecycle-provisioning: Drive joiner, mover and leaver changes from the HR record through SCIM or directory APIs with effective dates and prompt access removal. → Provisioning flow with audit
- employment-selection-tool-bias-check: Measure selection rates and errors across groups for screening features, document job relevance and apply the laws governing automated hiring. → Adverse impact analysis
uses: role identity-and-access-management-specialist, tech human-resources-and-talent-operations
limits: Hiring, pay and dismissal decisions are made by people; sensitive attributes are used only under an approved lawful basis.

## workforce-systems-specialist: Workforce Systems Specialist
Get scheduling, time and pay data right.
- shift-scheduling-rule-engine: Build rosters under rest periods, maximum hours, skills, contracts and preferences, showing which rule blocks an assignment and what would unblock it. → Schedule rules and solver
- time-and-attendance-calculation: Turn punches into worked, overtime and premium hours with rounding, night shifts, daylight saving and corrections recorded with approver and original entry kept. → Time calculation with cases
- payroll-interface-validation: Reconcile hours, allowances and employee changes sent to payroll against source totals before cutoff and hold anything unexplained for review by its owner. → Payroll input reconciliation
uses: hr-identity-lifecycle-provisioning, role payroll-specialist
limits: Collective agreement interpretation and pay runs are approved by HR and payroll owners.

## contech-engineer: ConTech Engineer
Build software for construction sites and project delivery.
- construction-field-capture-app: Capture daily logs, photos, defects and inspections offline with location, drawing revision and later sync without overwriting others' entries made on the same item. → Field capture workflow
- construction-drawing-and-rfi-control: Manage revisions, transmittals, requests for information and change orders so site staff always see the current approved drawing and see what changed. → Document control flows
- construction-progress-and-schedule-integration: Link schedule activities, quantities and site progress from Primavera or MS Project data, showing how measured progress was derived and where it lags the baseline. → Progress integration with variance
uses: role bim-software-specialist, tech industry-domain-and-regulated-solution-engineering
limits: Engineering approval, safety sign-off and payment certification stay with the named professionals.

## bim-software-specialist: BIM Software Specialist
also: software/bim-software-engineer
Work with building information models as structured, exchangeable data.
- ifc-model-exchange-validation: Read and check IFC files for schema version, spatial structure, classifications, properties and required information defined by IDS, across authoring tools. → Model validation report
- bim-authoring-tool-automation: Automate Revit API, Dynamo or Archicad tasks such as parameters, sheets and exports with transactions, units and preview before bulk change. → Tested model automation
- bim-clash-and-issue-coordination: Federate discipline models, filter meaningful clashes by tolerance and track issues in BCF with owner and revision status until each one closes. → Coordinated issue list
uses: role bim-software-specialist, role contech-engineer
limits: Designers own model content and resolve clashes; automated edits run on copies until approved.
### Also: BIM Software Engineer
Build software that creates, views and serves building models.
- ifc-parsing-and-geometry-generation: Parse IFC entities and relations, generate display geometry with placements and units and keep global identifiers for selection and updates. → IFC loading library
- bim-web-model-viewer: Convert large models to tiled or instanced formats with property queries, section planes, measurement and progressive loading in the browser. → Interactive model viewer
- bim-model-version-comparison: Compare two model revisions by element identity, geometry and properties and present added, removed and changed items with their limits. → Revision difference report
uses: ifc-model-exchange-validation, role bim-software-specialist
limits: Source models are not modified silently; measurements from converted geometry are labelled approximate.

## climatetech-engineer: ClimateTech Engineer
Turn energy and emissions activity into defensible climate figures.
- carbon-accounting-calculation-engine: Apply GHG Protocol scopes with versioned emission factors, units, location and market methods and lineage from each activity record to the total. → Emissions calculation with lineage
- climate-disclosure-data-mapping: Map collected metrics to the frameworks the company must report under, such as CSRD ESRS or ISSB, marking gaps and estimates. → Disclosure data gap map
- carbon-reduction-measurement-and-verification: Define baseline, boundary and adjustment method before a project starts, then report measured savings with uncertainty and no double counting. → Measurement and verification plan
uses: role data-quality-engineer, role chief-sustainability-officer
limits: Public environmental claims and assured reports are approved by accountable staff and assurers; no offset presented as a reduction.

## environmental-data-specialist: Environmental Data Specialist
Collect and check environmental measurements so they can be used as evidence.
- environmental-sensor-data-qa: Apply calibration records, range, spike, drift and gap checks with quality flags, keeping raw readings unchanged and documenting every correction. → Flagged data set
- geospatial-environmental-processing: Reproject, resample and combine raster and vector layers with GDAL, xarray or PostGIS, stating resolution, datum and uncertainty for every output layer. → Processed layers with metadata
- regulatory-emissions-and-discharge-reporting: Calculate averages and exceedances exactly as the permit defines them and prepare the submission in the authority's required format with raw data references. → Permit report draft
uses: role data-engineer, role scientific-software-engineer
limits: Exceedances are reported to the responsible person at once; submissions are certified by the permit holder.

## scientific-computing-engineer: Scientific Computing Engineer
Run scientific computations that are correct, scalable and repeatable.
- scientific-workflow-orchestration: Express multistep analyses in Snakemake, Nextflow or similar with pinned containers, resumable steps, resource requests and data lineage from inputs to published results. → Reproducible workflow
- scientific-array-data-management: Choose HDF5, Zarr or NetCDF layouts, chunking, compression and metadata conventions that fit access patterns and survive long term after the project ends. → Data layout and conventions
- compute-cluster-job-engineering: Write scheduler jobs for Slurm or similar with arrays, checkpoints, scratch staging and measured resource use to cut waste and queue time. → Job scripts with resource profile
uses: role hpc-engineer, role research-software-engineer, tech scientific-and-high-performance-computing
limits: Scientific conclusions belong to the researchers; large allocations and data sharing need their approval.

## research-software-engineer: Research Software Engineer
Turn research code into software other people can trust and reuse.
- research-code-hardening: Turn notebooks and scripts into a tested package with fixed seeds, reference results and tolerances, without changing the scientific method silently. → Packaged and tested research code
- research-software-release-and-citation: Publish a tagged version with licence, CITATION file, archive identifier such as a DOI and environment lock following FAIR software principles. → Citable release package
- paper-results-reproduction: Rebuild a published figure or table from the authors' code and data, record every deviation and state what could not be reproduced. → Reproduction record
uses: scientific-workflow-orchestration, role technical-writer
limits: Authorship, licence and data release are decided by the research team and institution.

## pharma-software-specialist: Pharma Software Specialist
Build and validate software used in regulated pharmaceutical work.
- gxp-computerized-system-validation: Apply a risk based GAMP 5 approach with intended use, supplier assessment, test evidence and change control sized to patient and data risk. → Validation plan and evidence
- gxp-data-integrity-controls: Enforce ALCOA+ records, unique accounts, audit trail review, time sync and electronic signature rules under 21 CFR Part 11 and EU Annex 11. → Data integrity control design
- clinical-trial-data-standards-mapping: Map collected trial data to CDISC CDASH, SDTM and ADaM with controlled terminology, traceability and conformance checks for each submitted dataset. → Mapping specification and datasets
uses: role laboratory-systems-engineer, role software-validation-engineer
limits: Quality assurance approves validation and changes; batch, safety and submission decisions are never made by software staff.

## laboratory-systems-engineer: Laboratory Systems Engineer
Connect instruments, samples and results in the laboratory.
- lims-sample-lifecycle-configuration: Configure accession, barcode labels, chain of custody, test assignment, review and disposal in the LIMS or electronic notebook, keeping audit records. → Configured sample workflow
- laboratory-instrument-integration: Capture results through SiLA 2, ASTM, AnIML or vendor exports with sample matching, units, raw file retention and rejection of unmatched data. → Instrument interface with checks
- analytical-result-calculation-verification: Verify processing, rounding, specification limits and out of specification flags against hand worked cases and lock the approved version before anyone relies on it. → Verified calculation record
uses: gxp-data-integrity-controls, role integration-engineer
limits: Result release and out of specification investigations are done by authorized analysts and quality staff.

## bioinformatics-engineer: Bioinformatics Engineer
Process biological sequence data through reliable pipelines.
- sequencing-analysis-pipeline: Build quality control, alignment, variant calling and annotation from FASTQ to VCF with pinned reference genome, tool versions and truth set benchmarking. → Benchmarked analysis pipeline
- genomic-file-format-and-reference-control: Handle FASTQ, BAM, CRAM and VCF indexing, coordinate conventions and genome build or contig mismatches that silently corrupt results across tools. → Validated files and conversions
- genomic-data-access-and-consent: Restrict identifiable genomic data by consent scope and access committee terms, with encryption, audit and no uploads to unapproved services. → Data access controls
uses: scientific-workflow-orchestration, role computational-biology-specialist
limits: Clinical interpretation of variants is done by qualified geneticists under an accredited process.

## computational-biology-specialist: Computational Biology Specialist
Answer biological questions with statistics and models.
- omics-differential-analysis: Design and run expression or protein comparisons with normalization, batch effects, replication and multiple testing correction stated before reporting any hit. → Analysis with effect sizes
- protein-structure-prediction-assessment: Run or use structure prediction tools, read confidence metrics per region and state what a predicted model cannot support about binding or function. → Structure assessment notes
- biological-network-and-model-simulation: Build pathway, kinetic or population models with parameter sources, sensitivity analysis and validation against data not used for fitting the model parameters. → Model with sensitivity report
uses: sequencing-analysis-pipeline, role numerical-computing-specialist
limits: Findings are hypotheses until experimentally confirmed; biosafety sensitive work needs institutional review.

## space-systems-engineer: Space Systems Engineer
Engineer spacecraft and ground software as one mission system.
- space-mission-software-architecture: Split onboard and ground functions under link windows, delay, power, radiation faults and safe mode, following ECSS or NASA standards named for the mission. → Mission software architecture
- ccsds-telemetry-and-command-handling: Implement CCSDS packets, frames and command verification with packet databases, sequence counters, time correlation and authentication of commands where the mission requires it. → Telemetry and command chain
- onboard-radiation-fault-protection: Add error correction, memory scrubbing, watchdogs, redundancy switching and safe mode logic, then inject faults to show recovery for each injected case. → Fault protection with injection tests
uses: role satellite-software-specialist, role rtos-specialist, tech embedded-and-firmware-engineering
limits: Commands to flying spacecraft are sent only by authorized operators after review; export controls are checked by officials.

## satellite-software-specialist: Satellite Software Specialist
Operate satellites and turn their data into products.
- orbit-propagation-and-pass-planning: Propagate orbits from TLE or precise ephemerides, predict contacts and conflicts across ground stations and state how accuracy decays with age. → Contact schedule with accuracy note
- ground-segment-automation: Automate pass setup, telemetry limit checks, file downlink recovery and alerting, with command steps gated by operator confirmation before anything is sent. → Pass automation and limits
- satellite-image-product-pipeline: Process raw imagery through radiometric and geometric correction to georeferenced products with STAC metadata and quality flags attached to every scene. → Product pipeline with catalogue
uses: ccsds-telemetry-and-command-handling, role scientific-software-engineer
limits: Maneuvers, frequency use and collision avoidance actions are decided by licensed mission operators.

## security-product-engineer: Security Product Engineer
Build security products that detect real threats without becoming a risk themselves.
- detection-engine-and-rule-pipeline: Version Sigma, YARA or product rules with test events, false positive measurement, staged rollout and quick disable for noisy or slow rules. → Detection content pipeline
- endpoint-agent-safety-engineering: Design privileged agents with signed updates, staged deployment, crash containment, resource limits, tamper protection and recovery when an update breaks hosts. → Agent safety design
- security-telemetry-schema-normalization: Map events from many sources to OCSF or a similar schema, preserving originals, timestamps and tenant separation while mapping each field. → Normalized event mapping
uses: role product-security-engineer, tech security-operations-and-incident-response
limits: Defensive features only; automatic blocking or isolation defaults are approved by product and security owners.

## threat-intelligence-platform-specialist: Threat Intelligence Platform Specialist
Collect, rank and share threat information that defenders can act on.
- stix-taxii-intelligence-exchange: Ingest and publish STIX objects over TAXII with sharing markings such as TLP, source reliability and licence limits preserved on every object. → Intelligence exchange integration
- indicator-lifecycle-and-deduplication: Normalize, deduplicate, score and expire indicators, keep sightings and remove entries that would block legitimate services before they reach any blocklist. → Curated indicator set rules
- threat-intelligence-enrichment-connectors: Connect lawful data sources to enrich domains, hashes and vulnerabilities within rate and licence limits, without revealing an investigation to adversaries. → Enrichment connectors
uses: role threat-intelligence-analyst, security-telemetry-schema-normalization
limits: No collection from unauthorized systems and no contact with threat actors; sharing outside agreed markings needs approval.
