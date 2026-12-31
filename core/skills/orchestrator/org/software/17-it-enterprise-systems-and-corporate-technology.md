# IT, Enterprise Systems and Corporate Technology
runs: implementer
inputs: tickets, asset and licence inventory, tenant and system configuration exports, logs, business process descriptions, change records and the access level granted
tools: admin centers, PowerShell and product CLIs or APIs, read-only queries first, test tenants and sandboxes; no paid add-on without approval
rules: least privilege with separate admin accounts; bulk and destructive changes are previewed, approved, logged and reversible where possible; never ask for or record a user's password; verify identity before access changes; check current product limits and licensing
checks: the change is verified from the user's side, affected count matches the preview, rollback is stated, ticket and documentation are updated

## it-director: IT Director
runs: planner
Set direction, budget and risk posture for corporate technology.
- it-portfolio-and-budget-plan: Plan run, renew and change spending from asset age, contracts, licence use and business priorities. → IT plan and budget proposal
- it-build-buy-outsource-decision: Compare in-house operation, SaaS and managed providers on total cost, control, skills, data and exit. → Decision record
- it-service-performance-review: Judge availability, request time, satisfaction and audit findings and decide what to fix. → Priorities and owners
uses: role cio, tech it-service-management-and-workplace-technology
limits: Spending and contracts need the accountable executive; recommends and prioritizes.

## it-manager: IT Manager
runs: planner
Run the IT team so requests, changes and incidents are handled reliably.
- it-queue-and-capacity-management: Balance tickets, projects and on-call, remove aging items and spot work to automate or make self-service. → Team priorities and backlog
- it-change-approval-review: Check a proposed change for impact, test evidence, window, rollback and communication before approval. → Change approval or rejection
- major-it-incident-coordination: Assign roles, keep users informed, coordinate vendors and run a blameless follow-up. → Incident record and actions
uses: role change-manager, role it-director
limits: Does not approve own changes; suspected security incidents go to incident response.

## it-support-engineer: IT Support Engineer
Solve technical problems beyond first-line scripts and remove their causes.
- endpoint-deep-troubleshooting: Diagnose OS, driver, profile, application and network faults from event logs and traces instead of reimaging first. → Root cause and fix
- recurring-ticket-problem-analysis: Group repeated incidents, find the shared cause and raise a permanent fix with workaround. → Problem record
- support-fix-scripting: Turn a safe manual repair into an idempotent script with checks and logging for remote use. → Tested remediation script
uses: role help-desk-specialist, role endpoint-management-specialist, tech linux-and-windows-systems-engineering
limits: Remote control needs the user's consent; data is backed up before destructive repair.

## help-desk-specialist: Help Desk Specialist
Be the first contact, restore users quickly and route what cannot be solved.
- ticket-intake-and-prioritization: Capture symptom, scope, urgency and recent changes, set priority by impact and link known incidents. → Well-formed ticket
- identity-verified-account-recovery: Verify the requester by an approved method before password reset, MFA re-registration or unlock, resisting social engineering. → Restored access with record
- first-line-knowledge-resolution: Apply known fixes for common access, mail, printer, VPN and application problems and confirm with the user. → Resolution or escalation note
uses: support-article-lifecycle
limits: Grants no admin rights and bypasses no MFA; unusual urgent requests from executives are verified the same way.

## systems-administrator: Systems Administrator
Keep servers and core services patched, available and recoverable.
- server-patch-cycle: Stage OS and service updates by ring with maintenance windows, health checks and rollback. → Patch compliance report
- server-backup-restore-drill: Verify backup coverage and actually restore files, a system and a database, timing each. → Restore evidence and gaps
- server-capacity-lifecycle: Track resources, certificates, end-of-support dates and decommission servers after proving they are unused. → Capacity and retirement plan
uses: role linux-systems-administrator, role windows-systems-administrator, tech linux-and-windows-systems-engineering
limits: Deleting servers, volumes or backups is irreversible and needs written owner approval.

## network-administrator: Network Administrator
Operate the office and corporate network day to day.
- network-fault-isolation: Narrow connectivity problems layer by layer through DHCP, DNS, VLAN, routing, Wi-Fi and provider with captures. → Fault location and fix
- switch-wifi-configuration-management: Apply and back up switch, access point and router configurations, with VLANs, firmware and drift comparison. → Versioned configurations
- ip-dns-dhcp-inventory: Maintain addressing, reservations, DNS records and port maps matching reality. → Current network inventory
uses: role network-security-engineer, tech network-and-connectivity-engineering
limits: Remote changes to the path in use need a timed revert or someone on site.

## endpoint-management-specialist: Endpoint Management Specialist
Keep every company device enrolled, configured, patched and wipeable.
- intune-enrollment-and-policy: Configure Autopilot or platform enrollment, compliance and configuration policies with conflict checks, in Intune or comparable MDM. → Device policy set
- endpoint-app-packaging-deployment: Package applications with silent install, detection rules, dependencies and ringed rollout. → Deployable packages
- endpoint-compliance-remediation: Find unencrypted, outdated or stale devices and remediate, separating personal from company owned. → Compliance report and actions
uses: role microsoft-entra-id-specialist
limits: Wipe and retire are irreversible and need verified device identity and approval; personal data on personal devices is not inspected.

## microsoft-365-administrator: Microsoft 365 Administrator
Run the Microsoft 365 tenant, its services and licences safely.
- m365-license-and-user-provisioning: Assign licences by group, reclaim unused ones and handle leaver mailbox and OneDrive retention. → Licence and lifecycle report
- m365-tenant-security-baseline: Review admin roles, legacy authentication, external sharing, app consent and audit logging against current guidance. → Tenant findings and changes
- teams-collaboration-governance: Set group and team creation, naming, guest access, expiry and ownerless team handling. → Governance settings
- m365-service-health-change-watch: Read service health and message center, assess what affects users and prepare communication. → Change impact notice
uses: role exchange-specialist, role sharepoint-specialist
limits: Tenant-wide settings and retention policies need the data owner's approval.

## microsoft-entra-id-specialist: Microsoft Entra ID Specialist
Configure cloud identity so sign-ins are strong and apps get only intended access.
- entra-conditional-access-design: Build policies with report-only testing, excluded emergency accounts, device and risk conditions and phishing-resistant MFA. → Conditional Access policy set
- entra-app-registration-review: Audit enterprise apps and registrations for owners, Graph permissions, admin consent, redirect URIs and expiring secrets. → Application permission findings
- entra-privileged-roles-pim: Replace standing admin roles with eligible, approved, time-bound activation and reviews, as licensing allows. → PIM configuration
- entra-hybrid-sync-troubleshooting: Resolve Entra Connect or Cloud Sync errors, matching attributes and authentication method problems. → Clean synchronization
uses: access-recertification-campaign, tech identity-and-access-security
limits: Never enforces a policy that can lock out all admins; tenant-wide consent needs the security owner.

## active-directory-specialist: Active Directory Specialist
runs: planner
Keep on-premises directory services healthy and hard to abuse.
- ad-ou-gpo-design: Structure OUs, delegation and Group Policy and trace precedence and filtering with gpresult. → OU and GPO plan
- ad-replication-dns-health: Diagnose replication, FSMO roles, time sync and DNS records with dcdiag and repadmin. → Directory health findings
- ad-privilege-exposure-hardening: Remove risky delegation, weak service accounts and Kerberoasting exposure, protect tier zero and deploy LAPS. → Hardening change list
- ad-forest-recovery-plan: Document and rehearse restoring domain controllers in an isolated network, including krbtgt reset. → Tested recovery runbook
uses: privileged-admin-path-review
limits: Schema changes, object bulk deletion and functional level raises are hard or impossible to undo and need approval.

## sharepoint-specialist: SharePoint Specialist
Build SharePoint sites where content is findable and access is correct.
- sharepoint-information-architecture: Design sites, hubs, libraries, content types and metadata instead of deep folders. → Site structure
- sharepoint-permission-oversharing-review: Find broken inheritance, broad groups and anonymous links and have owners fix them. → Permission report and fixes
- sharepoint-content-migration: Assess sources, path length, versions and permissions, pilot and reconcile the migration. → Migrated content with reconciliation
uses: role microsoft-365-administrator
limits: Retention and deletion follow records policy; permissions change with the site owner's approval.

## exchange-specialist: Exchange Specialist
Keep company mail delivered, authenticated and retained.
- mail-flow-trace-troubleshooting: Use message trace, headers, connectors and transport rules to find why mail was delayed, rejected or quarantined. → Delivery diagnosis and fix
- spf-dkim-dmarc-rollout: Inventory senders, publish SPF and DKIM and move DMARC from monitoring to enforcement using reports. → DNS records and enforcement plan
- mailbox-migration-and-recipients: Manage shared mailboxes, groups, delegation and hybrid or cutover migrations with verification. → Migrated and verified recipients
uses: phishing-report-analysis
limits: Reading or searching another person's mailbox needs legal or HR authorization.

## servicenow-specialist: ServiceNow Specialist
also: software/servicenow-integration
Configure ServiceNow to support service processes without unmaintainable customization.
- servicenow-catalog-flow-design: Build catalog items, variables, approvals and Flow Designer flows with assignment and SLA rules. → Working catalog item
- servicenow-scripting-upgrade-safety: Write scoped business rules, client scripts and ACLs, preferring configuration and avoiding edits to shipped records. → Reviewed update set
- servicenow-cmdb-data-health: Fix class design, discovery and import reconciliation, duplicates and stale relationships. → CMDB health report
uses: role servicenow-specialist, tech enterprise-applications-and-business-automation
limits: Changes move through sub-production instances; production promotion needs change approval.
### Also: ServiceNow Integration
Create and synchronize ServiceNow records from other systems.
- servicenow-table-and-import-set-integration: Choose Table API or Import Sets with transform maps, coalesce on stable keys and handle sys_id references, choice values and display values. → Record mapping and load
- servicenow-outbound-event-and-loop-control: Send events through business rules, flows or integration spokes asynchronously, with retries and markers that stop two systems updating each other endlessly. → Bidirectional sync rules
- servicenow-integration-user-and-acl-check: Use OAuth with a dedicated integration account, minimal roles and ACL tests, and respect the instance's configured rate limit rules. → Access setup and test results
uses: role servicenow-specialist, role integration-architect
limits: Work in a developer or sub-production instance; update sets reach production through the owner's change process.

## jira-administrator: Jira Administrator
also: software/jira-integration
Configure Jira so projects work consistently without endless one-off settings.
- jira-workflow-scheme-design: Design shared workflows, issue types, fields, screens and permission schemes, mapping statuses for migration. → Scheme configuration
- jira-automation-and-jql: Build automation rules, filters, boards and dashboards while avoiding loops and rule limit waste. → Automation and filters
- jira-configuration-cleanup: Remove unused fields, statuses and schemes after usage checks and export. → Cleanup change list
uses: role atlassian-administrator, role jira-administrator
limits: Deleting projects, fields or issue types loses data and needs owner approval and backup.
### Also: Jira Integration
Create and synchronize Jira issues across configurable projects.
- jira-field-and-workflow-discovery: Discover project issue types, required and custom field IDs, screens and allowed transitions at run time instead of hard coding one site's setup. → Field and transition mapping
- jira-jql-search-and-pagination: Query with scoped JQL using the current search endpoint and its token pagination, request only needed fields and honour rate limit responses. → Issue retrieval client
- jira-adf-and-issue-sync: Convert descriptions and comments to Atlassian Document Format, identify users by account ID and prevent webhook echo loops between systems. → Two-way issue sync
uses: role jira-administrator, role project-manager
limits: Does not change schemes or workflows; bulk edits and transitions on live projects need approval.

## atlassian-administrator: Atlassian Administrator
Run the Atlassian organization, its users, apps and Confluence.
- atlassian-access-and-license-management: Manage groups, SSO and SCIM, product access and inactive users to control licence count. → Access and licence report
- atlassian-marketplace-app-review: Judge apps for data access, vendor, cost and lock-in before install and remove unused ones. → App approval decision
- atlassian-cloud-migration: Assess apps, data, permissions and integrations for Server or Data Center to Cloud, test and cut over. → Migration plan and validation
uses: jira-workflow-scheme-design, wiki-structure-hygiene
limits: Installing paid apps and migrating production need approval.

## enterprise-application-administrator: Enterprise Application Administrator
Operate line-of-business applications that have no dedicated specialist.
- business-application-access-config: Manage users, roles, SSO and settings of an application with documented owner and segregation checks. → Configuration and role record
- vendor-release-regression-check: Read vendor release notes, test key processes in sandbox and warn users before the change arrives. → Impact assessment
- application-integration-monitoring: Watch scheduled imports, exports and APIs, reconcile counts and handle failures without duplicates. → Integration health and fixes
uses: role identity-and-access-management-specialist, tech enterprise-applications-and-business-automation
limits: Business rules belong to the process owner; production data fixes need approval and backup.

## erp-specialist: ERP Specialist
Align ERP processes and master data with how the business really operates.
- erp-fit-gap-analysis: Walk order-to-cash, procure-to-pay and record-to-report against standard functions and justify each gap. → Fit-gap list
- erp-master-data-cleansing: Deduplicate and validate items, customers, suppliers and accounts with ownership and migration rules. → Clean master data set
- erp-cutover-reconciliation: Plan opening balances, open documents, freeze, trial loads, reconciliation and go or no-go. → Cutover plan and reconciliation
uses: role sap-specialist, role dynamics-365-specialist, role erp-integration-engineer
limits: Posting rules and balances are approved by finance.

## sap-specialist: SAP Specialist
also: software/sap-integration
Configure and troubleshoot SAP systems within their transport and authorization model.
- sap-module-customizing: Configure organizational units and process settings in the relevant module and record transports. → Customizing with transport list
- sap-authorization-role-design: Build PFCG roles, check SU53 traces and resolve segregation-of-duties conflicts. → Authorization roles
- sap-s4hana-readiness: Assess custom code, simplification items and data for S/4HANA conversion using SAP's check tools. → Readiness findings
- sap-abap-clean-core-extension: Choose released APIs, BAdIs or side-by-side extensions over modifications and analyse dumps. → Extension design or fix
uses: erp-cutover-reconciliation, role sap-specialist
limits: No direct table edits or production debugging with value changes; transports follow approval.
### Also: SAP Integration
Integrate with SAP systems through supported interfaces.
- sap-interface-method-selection: Identify the release and choose released OData APIs, IDocs, BAPIs or events from what SAP supports for the object, avoiding direct table access. → Interface choice with rationale
- sap-odata-session-and-write-handling: Configure communication arrangements or users, fetch CSRF tokens, use ETags, batch requests and paging and read business errors from response bodies. → OData client with error handling
- sap-idoc-mapping-and-reprocessing: Map IDoc segments with value conversion and leading zero rules, monitor status records and reprocess failures without creating duplicates in the target. → Mapping and reprocessing procedure
uses: erp-interface-reconciliation, role sap-specialist
limits: Basis, transports and authorizations are handled by SAP administrators; licence terms for indirect access are checked first.

## salesforce-specialist: Salesforce Specialist
also: software/salesforce-apis-integration
Build on Salesforce within its data model, sharing and governor limits.
- salesforce-data-sharing-model: Design objects, relationships, permission sets, org defaults and sharing rules and verify field-level access. → Model and access design
- salesforce-flow-apex-automation: Implement flows or bulk-safe Apex with tests, respecting order of execution and governor limits. → Tested automation
- salesforce-metadata-deployment: Move changes between sandboxes and production with source-tracked metadata, validation and rollback plan. → Validated deployment
uses: crm-data-deduplication, role salesforce-specialist
limits: Production deployment and permission grants need the org owner.
### Also: Salesforce APIs Integration
Exchange data with Salesforce without breaking org automation or limits.
- salesforce-connected-app-auth-flow: Choose JWT bearer, client credentials or web server flow with PKCE, use a dedicated integration user and check current connected app requirements. → Authentication setup and permission set
- salesforce-bulk-and-composite-data-load: Pick REST, Composite or Bulk API 2.0 by volume, upsert on external IDs and handle row lock errors, partial failures and daily request limits. → Load process with error file
- salesforce-change-data-capture-consumer: Subscribe to change or platform events through the Pub/Sub API, store replay IDs, handle gap events and resynchronize after retention expires. → Event consumer with replay
uses: role salesforce-specialist
limits: Test in a sandbox first; validation rules and triggers are not bypassed, and production metadata or mass updates need approval.

## dynamics-365-specialist: Dynamics 365 Specialist
Configure and extend Dynamics 365 apps without blocking future updates.
- dynamics-dataverse-customization: Model Dataverse tables, forms, business rules, security roles and business units in managed solutions. → Dynamics solution
- dynamics-finance-operations-config: Configure legal entities, posting profiles, number sequences and data entities in finance and operations apps. → Configuration workbook
- business-central-al-extension: Extend Business Central with AL apps and event subscribers, with upgrade code and tests. → AL extension
uses: erp-fit-gap-analysis, role microsoft-dynamics-365-integration
limits: Unmanaged changes are not made in production; posting setup is approved by finance.

## business-automation-specialist: Business Automation Specialist
Choose and design automation that removes manual work without hiding process faults.
- automation-opportunity-assessment: Measure volume, time, errors and exceptions and decide between process fix, API, workflow, RPA or nothing. → Ranked automation candidates
- workflow-orchestration-design: Design states, approvals, exceptions, retries, idempotency and a manual fallback with an owner. → Automation design
- automation-benefit-monitoring: Compare real runs, failures and effort saved with the estimate and retire unprofitable ones. → Benefit and failure report
uses: role process-analyst, role rpa-developer
limits: Approval controls are not automated away; the process owner signs off.

## rpa-developer: RPA Developer
Automate user interface work where no reliable interface exists.
- rpa-process-definition: Document each click, rule and exception from observation before building, with test data. → Process definition document
- rpa-robot-resilient-build: Use stable selectors, queues, retries, business versus system exceptions and safe restart without double processing. → Production-ready robot
- rpa-credential-run-operations: Schedule unattended robots with vaulted credentials, logging, screenshots that avoid sensitive data and change alerts. → Operating runbook
uses: role business-automation-specialist
limits: Robots use their own accounts; never bypass CAPTCHA, MFA or a site's terms.

## power-platform-specialist: Power Platform Specialist
Build supportable Power Apps and Power Automate solutions.
- power-apps-delegation-design: Build canvas or model-driven apps with delegable queries, a proper data source and component reuse. → Working Power App
- power-automate-flow-reliability: Add error scopes, concurrency control, retry settings, connection references and loop protection. → Robust cloud flow
- power-platform-environment-alm: Set environments, DLP policies, managed solutions, environment variables and ownership for leavers. → Governance and deployment setup
uses: role power-bi-specialist, role low-code-no-code-specialist
limits: Premium connectors and licences need approval; DLP exceptions belong to security.

## power-bi-specialist: Power BI Specialist
Deliver reports whose numbers are right, fast and access controlled.
- power-bi-semantic-model: Build star schemas, relationships and DAX measures with one definition per metric, reconciled to source. → Semantic model
- power-bi-refresh-performance: Fix slow visuals and refresh with query folding, incremental refresh and Performance Analyzer evidence. → Measured improvements
- power-bi-workspace-row-security: Configure workspaces, row-level security, deployment pipelines and sharing, tested as each role. → Secured published reports
uses: role business-intelligence-developer, tech business-intelligence-and-reporting
limits: Publish to web exposes data publicly and is not used without explicit approval.

## low-code-no-code-specialist: Low-Code/No-Code Specialist
Help business teams build small tools that stay safe and maintainable.
- citizen-development-fit-check: Decide whether a request suits low-code from data sensitivity, scale, integration, lifetime and exit options. → Build route decision
- no-code-app-build: Assemble forms, tables and automations in tools such as Airtable, Zapier or n8n with validation and failure alerts. → Working small application
- shadow-app-inventory-review: Find unowned apps and automations, check their data and access and adopt, fix or retire. → Inventory with decisions
uses: power-platform-environment-alm
limits: No personal or confidential data goes to an unapproved service; critical systems move to engineering.
