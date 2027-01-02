# Industry-Specific Software Divisions (part 2)
runs: implementer
inputs: the product and its repositories, system and safety requirements, interface control documents and message dictionaries, recorded or simulated field data, the list of standards and regulations the programme is bound to
tools: the project's own toolchain, static analyzers, simulators, test benches and protocol decoders, Python for log and data analysis; qualified tools where the standard demands them
rules: check the current edition of every standard and regulation and record which one the contract names; safety and security work stays inside written scope; no test against live vehicles, aircraft, grids, networks or customer sites without authorization
checks: requirements, design, code and tests trace both ways, failure and degraded modes have tests, units, frames and time bases are stated, evidence can be reproduced from tagged versions

## automotive-software-engineer: Automotive Software Engineer
Develop vehicle software to automotive safety, security and process expectations.
- autosar-component-integration: Define software components, ports, runnables and ARXML configuration for Classic or Adaptive AUTOSAR, then integrate them against the basic software and timing budget. → Integrated component and configuration
- misra-compliance-and-deviation-record: Run MISRA C or C++ checking with the agreed edition, fix violations and document justified deviations with scope, rationale and approver. → Compliance report with deviations
- iso26262-software-safety-work-products: Derive software safety requirements from the assigned ASIL, plan freedom from interference, coverage and reviews and keep traceability for the safety case. → Safety work product drafts
- automotive-ota-update-design: Design signed update campaigns with vehicle state preconditions, A/B or rollback, dependency checks and records expected under UNECE R155 and R156. → OTA update design
uses: role cpp-specialist, tech embedded-and-firmware-engineering
limits: Deviations, safety case and release for road use are approved by qualified safety and engineering authorities.

## adas-engineer: ADAS Engineer
Build driver assistance functions and show where they fail.
- adas-sensor-fusion-pipeline: Fuse camera, radar and lidar with time synchronization, calibration and coordinate frames, tracking objects with uncertainty and detecting a blocked or drifting sensor. → Fusion pipeline with diagnostics
- adas-operational-design-and-sotif-analysis: State the operating domain and analyze ISO 21448 triggering conditions such as weather, occlusion and misuse, with the intended degradation for each. → Triggering condition catalogue
- adas-scenario-replay-validation: Replay recorded and simulated scenarios, measure false and missed detections and reaction timing by condition and keep regressions tied to scenario identifiers. → Scenario validation results
uses: role computer-vision-engineer, iso26262-software-safety-work-products
limits: Never claims autonomy beyond the validated domain; road testing and release need certified safety staff approval.

## vehicle-systems-specialist: Vehicle Systems Specialist
runs: planner
Understand how the vehicle's control units talk and diagnose them.
- vehicle-network-signal-analysis: Decode CAN, CAN FD, LIN and Automotive Ethernet traffic with DBC or ARXML files, finding timing, bus load, counter and checksum faults. → Network analysis findings
- uds-diagnostics-and-dtc-design: Specify UDS services, sessions, security access, data identifiers and trouble codes with set, clear and freeze frame conditions for workshop use. → Diagnostic specification
- vehicle-function-allocation: Allocate functions across control units and zones, define signals, wake and sleep behaviour, power modes and what happens when a partner is silent. → Function and signal allocation
uses: role automotive-firmware-engineer, role embedded-systems-architect
limits: No writes, flashing or actuation on a drivable vehicle without authorization and a safe test setup.

## aerospace-software-engineer: Aerospace Software Engineer
runs: planner
Produce airborne and ground software with certification grade evidence.
- do178c-objective-and-evidence-plan: Map the assigned design assurance level to DO-178C objectives, independence, plans and evidence, including supplements for models, object orientation or formal methods. → Certification evidence plan draft
- structural-coverage-and-traceability-closure: Close requirement to code to test traceability, measure statement, decision or MC/DC coverage as the level requires and explain dead or deactivated code. → Coverage and trace closure report
- airborne-tool-qualification-assessment: Decide whether a build, test or generation tool needs DO-330 qualification from what its failure could miss or insert, and list the evidence. → Tool qualification assessment
uses: role ada-specialist, role software-verification-engineer
limits: Certification credit is granted by the authority and its delegates; independent verification is never done by the author.

## flight-systems-specialist: Flight Systems Specialist
Get flight functions, timing and failure behaviour right.
- flight-software-partitioning-design: Design ARINC 653 style time and space partitions, health monitoring and inter-partition messages so one application cannot disturb another or starve it. → Partition and schedule design
- avionics-bus-interface-handling: Implement ARINC 429, MIL-STD-1553 or AFDX interfaces from the interface control document with scaling, validity bits, rates and stale data detection. → Tested bus interface
- flight-control-failure-mode-testing: Exercise sensor disagreement, mode transitions, reversion, saturation and restart in simulation and hardware benches against the system safety assessment, recording every result. → Failure mode test results
uses: do178c-objective-and-evidence-plan, role rtos-specialist
limits: Flight worthiness, safety assessment and any aircraft installation are approved by certified engineers and authorities.

## defense-systems-engineer: Defense Systems Engineer
Engineer defense software to contract, interoperability and accreditation requirements.
- defense-contract-requirement-compliance: Extract applicable military standards, data item descriptions and security clauses from the contract and map each to deliverables and evidence. → Compliance matrix
- tactical-data-interface-integration: Implement contractually specified unclassified or cleared message standards with validation, degraded link handling and interoperability tests against reference tools before any field use. → Interface implementation and tests
- disconnected-environment-delivery: Package software, dependencies, signatures and software bill of materials for air-gapped installation, with offline verification, update and rollback steps written for the site operator. → Offline delivery package
uses: role system-architect, tech software-supply-chain-and-secure-sdlc
limits: Handles only material the person is cleared to share; export control, classification and fielding are decided by authorized officials.

## secure-systems-architect: Secure Systems Architect
runs: planner
Design systems that keep high value data separated and trustworthy under attack.
- security-domain-separation-design: Define trust domains, one-way or guarded transfers, hardware roots of trust and least privilege so compromise of one domain stays contained. → Domain separation architecture
- accreditation-control-evidence-package: Map design to the required framework such as NIST SP 800-53 or Common Criteria, state inherited and residual controls and assemble assessor evidence. → System security plan draft
- secure-boot-and-key-custody-design: Design boot chain verification, firmware signing, key generation, storage, rotation, zeroization and recovery without private keys reaching developers or logs. → Boot and key custody design
uses: role security-architect, role cryptography-engineer
limits: Defensive design only within written authorization; risk acceptance and accreditation belong to the authorizing official.

## energy-systems-engineer: Energy Systems Engineer
Build software for generation, storage and energy markets.
- energy-asset-telemetry-integration: Connect meters, inverters and batteries through Modbus, SunSpec, DNP3 or IEC 61850 with units, sign conventions, quality flags and gap filling rules. → Asset telemetry integration
- energy-forecast-and-dispatch-model: Forecast load and generation with weather inputs and schedule storage within power, state of charge and market constraints, comparing with a naive baseline. → Dispatch schedule with error measures
- interval-meter-data-settlement: Validate, estimate and edit interval readings, handle daylight saving and late data and reconcile energy totals with settlement statements to the cent. → Settlement data with exceptions
uses: role smart-grid-specialist, tech industry-domain-and-regulated-solution-engineering
limits: Commands to physical assets need operator authorization and limits; market bids are approved by traders.

## smart-grid-specialist: Smart Grid Specialist
Connect utility operations, field devices and distributed energy safely.
- substation-and-scada-protocol-integration: Model points and reports for IEC 61850, IEC 60870-5 or DNP3, with time synchronization, select before operate and lost communication behaviour. → Point list and integration tests
- grid-model-and-cim-exchange: Exchange network topology and assets using the IEC Common Information Model, checking connectivity, identifiers, switch states and version differences before loading. → Validated grid model exchange
- distributed-energy-and-demand-response-control: Implement OpenADR or IEEE 2030.5 signals with enrolment, opt-out, verification of delivered response and a safe default when signals stop. → Demand response control design
uses: energy-asset-telemetry-integration, role infrastructure-security-engineer
limits: Follows applicable critical infrastructure rules such as NERC CIP; switching and protection settings are controlled by grid operators.

## telecom-software-engineer: Telecom Software Engineer
Build carrier-grade signalling, media and charging software.
- sip-and-ims-call-flow-engineering: Implement and trace SIP registration, call setup, codecs, timers and failures across IMS elements, with packet captures and interoperability tests. → Call flow implementation and traces
- telecom-charging-and-mediation: Collect usage records, deduplicate, rate and charge online or offline, and reconcile volumes between network, mediation and billing, explaining every gap. → Mediation rules and reconciliation
- carrier-grade-availability-design: Design redundancy, overload control, graceful restart and in-service upgrade so signalling storms and node loss degrade service in a planned way. → Resilience design with test cases
uses: role network-architect, role distributed-systems-engineer
limits: Lawful interception and subscriber data access are handled only under legal authority by cleared staff.

## 5g-specialist: 5G Specialist
Apply 5G core and radio architecture to real services.
- five-g-core-service-integration: Integrate with service-based core functions such as AMF, SMF, UPF and NEF over their 3GPP interfaces in a lab core, checking the release in use. → Lab integration with traces
- network-slice-and-qos-design: Map application needs for latency, throughput and reliability to slices, QoS flows and edge placement, and define how delivery is measured. → Slice requirement and design sheet
- private-5g-deployment-assessment: Assess spectrum licensing, coverage, devices, SIM management, backhaul and alternatives such as Wi-Fi before proposing a private network for the same site. → Feasibility assessment
uses: role edge-computing-engineer, tech network-and-connectivity-engineering
limits: Spectrum use and live network changes need the licence holder's and operator's approval.

## network-oss-bss-specialist: Network OSS/BSS Specialist
Connect operator systems from product order to activated, billed service.
- tmf-open-api-order-orchestration: Model product, service and resource orders with TM Forum Open APIs, decomposition, fallout handling and state visible to customer care. → Order orchestration design
- network-inventory-reconciliation: Compare inventory records with discovered network state, classify orphaned, missing and stranded resources and feed corrections through controlled change with an audit record. → Inventory discrepancy report
- fault-alarm-correlation-rules: Normalize alarms, suppress symptoms of one root fault using topology and map impact to services and customers before any alarm is hidden. → Correlation rules with test events
uses: telecom-charging-and-mediation, role integration-architect
limits: Does not reconfigure live network elements; provisioning changes follow the operator's change approval.

## logistics-systems-engineer: Logistics Systems Engineer
Move goods with software that knows where each unit is.
- warehouse-management-workflow: Implement receiving, putaway, picking, packing and shipping with barcode or RFID scans, exception handling and offline handheld behaviour and stock corrections. → Warehouse task flows
- carrier-and-edi-integration: Exchange orders, labels, manifests and tracking through carrier APIs and EDIFACT or X12 messages, handling acknowledgements, rejects and duplicate status events. → Carrier and EDI interfaces
- route-and-load-planning-optimization: Model vehicles, time windows, driver hours, capacity and depots, compare solver plans with current practice and show infeasible orders with reasons. → Route plans with constraint report
uses: role retail-systems-engineer, tech industry-domain-and-regulated-solution-engineering
limits: Dangerous goods, customs and driver hour rules are confirmed by qualified staff before plans are used.

## supply-chain-software-specialist: Supply Chain Software Specialist
Give planners visibility and decisions across suppliers, stock and demand.
- supply-chain-event-visibility: Model shipment and product events with GS1 identifiers and EPCIS, merging partner data with different delays and flagging missing milestones. → Event visibility model
- demand-and-supply-planning-logic: Build forecast, net requirement and allocation logic with lead time variability and capacity, keeping planner overrides visible and measured against actual results. → Planning calculation with backtest
- supplier-disruption-exposure-analysis: Trace parts and sites across known supplier tiers to show single sources, affected orders and time until stockout per site. → Exposure analysis
uses: replenishment-rule-implementation, role data-engineer
limits: Plans are recommendations; purchase orders and supplier changes are approved by procurement.

## mobility-software-engineer: Mobility Software Engineer
Build passenger transport and shared mobility services.
- public-transit-data-feeds: Produce and consume GTFS, GTFS Realtime, NeTEx or SIRI, validating stops, calendars, trips and realtime matching to schedules and service alerts. → Validated transit feeds
- trip-booking-and-fare-calculation: Implement trip states, pricing, ticket or unlock validation, cancellations and capping with server authority and clear behaviour when phones lose signal. → Trip and fare engine
- location-and-geofence-processing: Clean GPS traces, match them to roads, apply zones and estimate arrival times while limiting location retention and precision to what is needed. → Location pipeline with privacy rules
uses: role android-engineer, role ios-engineer, tech privacy-and-regulatory-compliance
limits: Vehicle remote actions that affect safety and fare policy changes need operator approval.

## fleet-systems-specialist: Fleet Systems Specialist
Keep vehicle fleets tracked, maintained and compliant.
- fleet-telematics-ingestion: Ingest OBD, J1939 or vendor telematics, handle offline bursts, clock drift and device swaps, and derive trips, idling and fault events. → Telemetry ingestion and trip records
- fleet-maintenance-scheduling-rules: Trigger service from distance, hours, time and fault codes, track work orders and downtime and never silently skip a safety inspection. → Maintenance rules and schedule
- driver-hours-and-compliance-records: Record duty, driving and rest with the applicable tachograph or electronic logging rules, preserving originals and annotating every edit with its reason. → Hours compliance report
uses: location-and-geofence-processing, role logistics-systems-engineer
limits: Driver monitoring needs a lawful purpose and notice; disciplinary or safety grounding decisions are human.

## proptech-architect: PropTech Architect
runs: planner
Design platforms for property listings, transactions and building operations.
- property-data-platform-design: Define property, unit, ownership, lease and listing identity across registries and portals, using RESO standards where the market uses them. → Property data architecture
- smart-building-integration-design: Connect building systems over BACnet, Modbus or Matter with point naming, read and write separation, tenant privacy and manual override. → Building integration design
- listing-and-valuation-data-provenance: Track source, licence, freshness and transformations of listing and valuation data, and show uncertainty for automated estimates next to each value. → Provenance and usage rules
uses: role solution-architect, tech industry-domain-and-regulated-solution-engineering
limits: Valuations, fair housing questions and legal title matters are decided by qualified professionals.

## property-management-systems-specialist: Property Management Systems Specialist
Run leases, rent, maintenance and tenant requests accurately.
- lease-and-rent-ledger-implementation: Implement lease terms, proration, indexation, deposits, arrears and move-out statements with effective dates and worked examples per jurisdiction and lease type. → Rent ledger with test cases
- service-charge-and-utility-apportionment: Allocate shared costs by area, meter or agreed key, handle vacancies and late invoices and show each tenant the calculation. → Apportionment statement
- maintenance-request-dispatch-flow: Route tenant requests by urgency, safety and contractor, with access consent, photos, deadlines and closure confirmed by the tenant or manager. → Dispatch workflow
uses: property-data-platform-design, role customer-support-specialist
limits: Eviction, deposit deductions and rent increases are decided by the manager under local law.

## agritech-engineer: AgriTech Engineer
Build farm software that works in the field and on poor connectivity.
- farm-device-offline-telemetry: Collect soil, weather, machine and livestock sensor data over LoRaWAN or cellular with battery limits, buffering, calibration and fault detection. → Field telemetry pipeline
- farm-record-and-traceability-system: Record fields, crops, inputs, treatments, withholding periods and harvest lots so audits and recalls can be answered quickly and completely. → Farm records data model
- machinery-task-data-exchange: Exchange field boundaries and task files with ISOBUS ISO 11783 equipment and vendor platforms, checking units, projections and machine compatibility. → Task file import and export
uses: role iot-engineer, tech iot-and-robotics-engineering
limits: Chemical application limits and animal welfare actions are decided by qualified farm staff.

## precision-agriculture-specialist: Precision Agriculture Specialist
Turn field measurements into actions that vary by location.
- crop-imagery-vegetation-index-analysis: Process satellite or drone imagery with cloud masking, radiometric correction and ground checks before drawing conclusions from vegetation indices about crop condition. → Field condition maps
- variable-rate-prescription-map: Combine yield, soil and imagery into management zones and rate maps within label and machine limits, with control strips to test them. → Prescription map and trial design
- yield-monitor-data-cleaning: Remove lag, overlap, turns and sensor errors from harvest data and calibrate against weighed loads before comparing fields or seasons. → Cleaned yield maps
uses: machinery-task-data-exchange, role scientific-software-engineer
limits: An agronomist and the farmer approve rates; no claim of yield gain without a comparison trial.

## media-systems-engineer: Media Systems Engineer
Build the pipelines that move media from production to distribution.
- media-ingest-transcode-pipeline: Validate incoming files and transcode with FFmpeg or cloud services into defined renditions, checking sync, loudness, colour metadata and restartable jobs. → Processing pipeline with quality checks
- media-asset-management-and-metadata: Model assets, versions, rights, identifiers such as EIDR and sidecar captions so the right master is found and nothing expired is published. → Asset and metadata model
- broadcast-delivery-compliance-check: Check files and streams against the recipient's delivery specification, including codecs, container, loudness, captions and timecode, listing each failure with its timecode. → Delivery compliance report
uses: role streaming-platform-specialist, role video-editor
limits: Publishing and takedown follow rights owner approval; masters are never overwritten.

## streaming-platform-specialist: Streaming Platform Specialist
Deliver live and on demand video that starts fast and keeps playing.
- adaptive-bitrate-packaging-and-delivery: Package HLS or DASH with CMAF, choose ladder, segment length and CDN caching, and balance latency against rebuffering for the target audience. → Packaging and delivery configuration
- drm-and-entitlement-integration: Integrate Widevine, FairPlay or PlayReady licence flow with entitlement, concurrency and region rules, testing each target device family and its failure messages. → Protected playback integration
- playback-quality-telemetry-analysis: Measure startup time, rebuffering, bitrate and errors by device, network and CDN to isolate where viewers suffer and why they leave. → Playback quality findings
- live-stream-event-readiness: Rehearse ingest redundancy, encoder failover, CDN switching, capacity and on-call roles before a scheduled live event with a stated fallback for each failure. → Live event runbook
uses: media-ingest-transcode-pipeline, role performance-engineer
limits: Does not bypass content protection; live event go or no-go and regional rights are human decisions.

## entertainment-software-engineer: Entertainment Software Engineer
Build interactive and live entertainment software.
- live-show-control-integration: Connect media servers, lighting and audio through timecode, OSC, MIDI or Art-Net with cue lists, manual override and a safe stop. → Show control integration
- event-ticketing-and-seat-inventory: Handle onsale queues, seat holds, expiry, payment, transfers and scanning so one seat is never sold or admitted twice under peak demand. → Seat inventory and admission flow
- audience-interaction-feature: Build voting, second screen or live chat with rate limits, moderation, timing fairness and bot resistance at broadcast-scale bursts without losing votes. → Interaction feature with load test
uses: role game-technology-engineer, role websocket-specialist
limits: Pyrotechnics, rigging and crowd safety controls stay with certified operators, never with this software alone.

## digital-content-specialist: Digital Content Specialist
Manage content catalogues, rights and publication across channels.
- content-rights-and-availability-windows: Model licences by territory, language, platform and dates so publication and removal happen automatically and exceptions are visible before they happen. → Rights window rules
- content-catalog-metadata-delivery: Prepare titles, descriptions, ratings, artwork and localized fields to each platform's feed specification and fix rejected items until each platform accepts them. → Platform metadata feeds
- content-provenance-and-labelling: Keep source, edits, credits and permissions per item, apply content credentials such as C2PA and label AI generated material where required. → Provenance record and labels
uses: media-asset-management-and-metadata, role copyright-verification
limits: Licence interpretation and age ratings are decided by legal and rating authorities.
