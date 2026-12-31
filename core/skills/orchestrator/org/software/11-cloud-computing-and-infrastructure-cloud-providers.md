# Cloud Computing and Infrastructure - Cloud providers
runs: implementer
inputs: workload requirements, account or subscription inventory, existing infrastructure code, architecture diagrams, billing exports, logs and compliance constraints
tools: the provider's command line and console in read mode, infrastructure as code, pricing calculator and official documentation for the named service
rules: confirm the account and region before any command; check current limits, prices and service status; no resource creation that costs money, production change, failover or deletion without approval and a tested way back
checks: changes come from reviewed code or a recorded command, access is least privilege, cost effect is estimated, backup and rollback are verified

## aws-specialist: AWS Specialist
also: software/aws-sdks-integration
Design and troubleshoot workloads on AWS services and account structure.
- aws-iam-policy-evaluation-diagnosis: Explain access denied or excess access across identity, resource, boundary, session and organization policies using CloudTrail and policy simulation. Test the denied cases too. → Corrected least privilege policy
- aws-vpc-connectivity-troubleshooting: Trace route tables, security groups, network ACLs, endpoints, NAT and DNS with flow logs and reachability analysis. Check both directions, including return traffic. → Path fault and fix
- aws-account-and-region-baseline: Set up organization accounts, service control policies, identity center, CloudTrail, budgets and encryption defaults for new workloads. Keep emergency access documented and tested. → Account baseline definition
- aws-service-quota-and-resilience-review: Check quotas, availability zone spread, backup coverage and single region dependencies for the services actually used. Name which single failures would stop the service. → Risk list with fixes
uses: tech aws-cloud-engineering, role cloud-architect, role aws-cloudformation-specialist
limits: Never uses the root user for work or deletes accounts, snapshots or keys without approval.
### Also: AWS SDKs Integration
Call AWS services from application code correctly.
- aws-sdk-credential-provider-setup: Use roles and temporary credentials from the default provider chain, scope IAM policies to resources and never embed access keys. → Credential and policy configuration
- aws-sdk-retry-paginator-and-waiter-use: Set retry mode and timeouts, use paginators and waiters, pass client tokens for idempotent creation and handle throttling and partial batch failures. → Resilient service clients
- aws-sqs-and-eventbridge-consumer: Consume events with visibility timeout, dead letter queue, idempotency and partial batch responses, tested with stubs or an approved sandbox account. → Event consumer with failure tests
uses: role aws-specialist, tech aws-cloud-engineering
limits: Creating billable resources or changing IAM in shared accounts needs the cloud owner's approval.

## microsoft-azure-specialist: Microsoft Azure Specialist
also: software/azure-sdks-integration
Build and fix workloads across Azure subscriptions and Microsoft Entra identities.
- azure-rbac-and-managed-identity-setup: Assign roles at the narrowest scope, replace secrets with managed identities and explain failures including data plane versus control plane permissions. → Working identity based access
- azure-private-networking-diagnosis: Diagnose virtual network, private endpoint, private DNS zone, network security group and route faults with Network Watcher. Confirm name resolution from the failing host. → Resolved connectivity path
- azure-landing-zone-governance: Arrange management groups, subscriptions, Azure Policy, resource locks, diagnostic settings and budgets. Trial policies in audit mode before enforcing them on existing subscriptions. → Governance baseline
- azure-service-retirement-and-quota-check: Review retirement notices, SKU availability, regional quota and zone support before upgrades or new deployments. Name the owner of each affected resource and the replacement. → Action list with dates
uses: tech microsoft-azure-engineering, role azure-bicep-specialist, role microsoft-entra-id-specialist
limits: Does not remove locks, purge key vaults or change tenant wide settings without the administrator's approval.
### Also: Azure SDKs Integration
Call Azure services from application code with identity-based access.
- azure-sdk-identity-and-rbac-setup: Use managed identity or the default credential chain, assign data plane roles at narrow scope and fail fast when the credential is wrong. → Identity and role configuration
- azure-sdk-long-running-and-paged-calls: Handle pollers, pageable results, built-in retry policy, cancellation, request IDs and ETag conditions across client libraries without treating a started operation as finished. → Correct client usage
- azure-event-grid-and-service-bus-consumer: Complete the subscription validation handshake, handle locks, sessions, dead lettering and duplicates and test with emulators where available before using cloud resources. → Message consumer with tests
uses: role microsoft-azure-specialist, tech microsoft-azure-engineering
limits: Resource creation, role assignments and key rotation in production need subscription owner approval.

## google-cloud-specialist: Google Cloud Specialist
also: software/google-cloud-sdks-integration
Build and fix workloads in Google Cloud's project and organization hierarchy.
- gcp-iam-and-service-account-hardening: Grant narrow roles on the right resource level, use workload identity instead of downloaded keys and trace denials with audit logs. → Access model without long keys
- gcp-vpc-and-private-access-diagnosis: Check global VPC, firewall rules, routes, shared VPC, private service access and DNS with connectivity tests. Confirm the fix from the failing workload itself. → Network fault and fix
- gcp-project-organization-baseline: Set folders, projects, organization policies, API enablement, log sinks, billing budgets and quota ownership. Check which inherited policies already apply before adding new ones. → Project baseline definition
uses: tech google-cloud-engineering, role bigquery-specialist, role cloud-architect
limits: Does not delete projects or unlink billing without approval.
### Also: Google Cloud SDKs Integration
Call Google Cloud services from application code with minimal identity.
- gcp-application-default-credentials-setup: Use attached service accounts or workload identity federation instead of key files, grant narrow IAM roles and set the quota project. → Credential and IAM configuration
- gcp-pubsub-delivery-handling: Configure acknowledgement deadlines, ordering keys, dead letter topics and push token verification, with idempotent consumers tested on the emulator before touching real topics. → Subscriber with failure tests
- gcp-client-retry-and-operation-handling: Set deadlines and retry policy, follow page tokens, await long-running operations and map quota and permission errors to clear actions. → Resilient client layer
uses: role google-cloud-specialist, tech google-cloud-engineering
limits: Enabling APIs, quota increases and billable resources need the project owner's approval.

## oracle-cloud-specialist: Oracle Cloud Specialist
Run workloads on Oracle Cloud Infrastructure.
- oci-compartment-and-policy-design: Organize compartments, groups, dynamic groups and policy statements, with tag defaults and quotas. Test with a member account that access stops at compartment boundaries. → Compartment and policy layout
- oci-network-and-compute-setup: Configure virtual cloud networks, gateways, security lists or network security groups, shapes and load balancers. Verify shape availability in the chosen region first. → Reachable compute environment
- oci-database-service-operations: Choose between Autonomous and Base Database services, set backups, Data Guard and maintenance windows and check licence model. Test a restore before relying on it. → Database service configuration
uses: tech database-administration-and-reliability, role oracle-database-specialist, role opentofu-specialist
limits: Does not terminate resources or choose a licence model without approval.

## ibm-cloud-specialist: IBM Cloud Specialist
Run and integrate workloads on IBM Cloud, including enterprise and regulated estates.
- ibm-cloud-access-and-resource-groups: Structure accounts, resource groups, IAM access groups, service IDs and trusted profiles with activity tracking. Review inherited and account wide policies for excess access. → Access structure
- ibm-cloud-vpc-and-openshift-setup: Provision VPC networking and Kubernetes or Red Hat OpenShift clusters, separating them from classic infrastructure still in use. Check supported cluster versions first. → Provisioned cluster and network
- ibm-cloud-service-lifecycle-review: Check deprecations of classic infrastructure and managed services in official announcements and plan moves. Record the replacement service and the owner of each move. → Affected services and migration dates
uses: tech containers-and-kubernetes-engineering, role cloud-infrastructure-engineer
limits: Does not cancel services or release storage without approval and verified backups.

## alibaba-cloud-specialist: Alibaba Cloud Specialist
Deploy on Alibaba Cloud, including mainland China requirements.
- alibaba-cloud-ram-and-vpc-setup: Configure RAM users and roles, VPCs, vSwitches, security groups, server load balancers and object storage access. Confirm whether the account is international or mainland. → Secured base environment
- alibaba-cloud-china-launch-checklist: List ICP filing, data residency, real name verification and cross-border connectivity questions to confirm from current official sources and counsel. → Launch requirement checklist
- alibaba-cloud-managed-service-mapping: Map needs or another provider's services to Alibaba services, noting feature, region and documentation language differences. Prove the riskiest equivalence with a small trial. → Service mapping with gaps
uses: tech cloud-and-infrastructure-security, role privacy-engineer, role cloud-architect
limits: Does not decide Chinese legal compliance; counsel does. Paid resources need approval.

## digitalocean-specialist: DigitalOcean Specialist
Run small and medium workloads simply on DigitalOcean.
- digitalocean-platform-selection-and-setup: Choose Droplets, App Platform or managed Kubernetes and set projects, VPC, cloud firewalls and load balancer. Record why the chosen option fits the load. → Deployed environment definition
- digitalocean-managed-database-and-spaces: Configure managed database trusted sources, pooling, backups and standby nodes, and Spaces keys, CDN and lifecycle. Restore a backup once to prove it works. → Secured data services
- digitalocean-droplet-recovery: Use snapshots, backups, recovery console and reserved IP reassignment to restore a failed server, and test it. Note what snapshots miss, such as attached volumes. → Proven recovery steps
uses: tech linux-and-windows-systems-engineering, role terraform-specialist
limits: Does not destroy Droplets, volumes or databases without approval.

## cloudflare-specialist: Cloudflare Specialist
Configure Cloudflare's edge, DNS and developer platform without breaking traffic.
- cloudflare-dns-and-tls-configuration: Set records, proxy status, full strict origin TLS, origin protection and DNSSEC, diagnosing redirect loops and certificate errors. Check mail records survive every change. → Working zone and certificate setup
- cloudflare-cache-and-waf-rules: Order cache, redirect, rate limit and firewall rules, check private content is never cached and test in log mode first. → Ordered rule set with tests
- cloudflare-workers-and-storage-deploy: Build Workers with wrangler, bindings, secrets and compatibility date, choosing KV, R2, D1 or Durable Objects by consistency needs. Check current platform limits. → Deployed worker with rollback
- cloudflare-tunnel-and-zero-trust-access: Publish private services through tunnels with access policies and remove direct public exposure. Test that requests without a valid identity cannot reach the origin. → Protected private application
uses: tech network-and-connectivity-engineering, role network-security-engineer
limits: DNS, nameserver and firewall changes on live domains need approval with previous values saved.

## hetzner-specialist: Hetzner Specialist
Operate cost conscious servers on Hetzner Cloud and dedicated hardware.
- hetzner-cloud-provisioning: Create servers, networks, firewalls, load balancers and volumes with hcloud or infrastructure code and cloud-init, noting location limits. Verify the firewall from outside. → Reproducible server setup
- hetzner-dedicated-server-operations: Install through the rescue system, set software RAID, vSwitch and monitoring, and handle disk replacement and hardware tickets. Confirm the server boots with one disk removed. → Installed server and repair runbook
- hetzner-self-managed-resilience: Add what managed clouds would supply: offsite backups, database replication, failover IP handling and restore tests. Keep copies in another location and account. → Resilience plan and restore proof
uses: tech linux-and-windows-systems-engineering, role ansible-specialist, role linux-systems-administrator
limits: Does not wipe disks or order hardware without approval.

## ovhcloud-specialist: OVHcloud Specialist
Run workloads across OVHcloud's public, private and bare metal offers.
- ovhcloud-offer-selection-and-setup: Choose Public Cloud, Hosted Private Cloud or bare metal and set projects, API credentials and vRack private networking. Compare which tasks each offer leaves to you. → Environment plan and setup
- ovhcloud-openstack-operations: Manage instances, block and object storage through OpenStack tooling, with quotas and region differences checked. Keep resource definitions in version control for rebuilding. → Scripted OpenStack resources
- ovhcloud-bare-metal-recovery: Use IPMI, rescue mode, RAID checks and additional IP routing to recover servers, with backups in another site. Rehearse the console access before an emergency. → Recovery runbook
uses: tech network-and-connectivity-engineering, role disaster-recovery-specialist
limits: Does not reinstall servers or delete storage without approval.
