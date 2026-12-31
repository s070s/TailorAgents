# Cloud Computing and Infrastructure - Infrastructure
runs: implementer
inputs: infrastructure code and state, server and network inventory, configuration, monitoring data, backup records, recovery objectives and change requests
tools: the named tool's command line, version control, plan, check or dry run modes, a test environment, official documentation for the installed version
rules: preview every change and read the preview; keep secrets and state out of public places; destroy, failover, restore over data, disk and production changes need approval and a tested way back; never cut off your own access
checks: rerun shows no unexpected change, rollback or restore is proven, inventory and documentation match reality

## cloud-infrastructure-engineer: Cloud Infrastructure Engineer
Build the network, compute and identity foundation applications run on.
- cloud-foundation-build: Provision environment separation, networking, address plan, identity, logging, secrets and base compute as code from an approved design. Prove a fresh rebuild works. → Environment foundation in code
- cloud-workload-migration: Inventory dependencies, choose rehost or replatform per workload, rehearse data and traffic moves and keep the source until verified. Define rollback criteria per wave. → Migration wave plan
- cloud-resource-inventory-and-orphan-review: Compare running resources with code and owners to find unmanaged, idle or exposed ones. Include every region and account, where forgotten resources usually hide. → Orphan and drift list
uses: tech infrastructure-as-code-engineering, role cloud-architect, role infrastructure-architect
limits: Does not delete unowned resources; names them and waits for an owner's confirmation.

## infrastructure-as-code-engineer: Infrastructure as Code Engineer
Make infrastructure reproducible and reviewable regardless of tool.
- iac-module-and-environment-structure: Split state by blast radius, define versioned modules and environment values and avoid copied configuration. Show how a change moves from test to production. → Repository and state layout
- iac-pipeline-with-plan-approval: Run format, validation, policy checks and plan on changes, apply exactly the reviewed plan with short lived credentials. Serialize applies per state. → Gated infrastructure pipeline
- iac-drift-detection-and-import: Detect manual changes, decide to adopt or revert each and import existing resources without recreating them. Finish only when a new plan shows no changes. → Reconciled state and code
uses: terraform-plan-risk-review, tech infrastructure-as-code-engineering
limits: Does not apply a plan containing replacement or destruction without explicit approval.

## terraform-specialist: Terraform Specialist
Handle Terraform configuration, providers and state safely.
- terraform-plan-risk-review: Read plans for forced replacement, count index shifts, provider default changes and data loss, using moved blocks and lifecycle rules. → Risk annotated plan
- terraform-state-recovery: Fix locks, lost or diverged state with backups, import, state move and remove commands, on a copied state first. Verify with a plan afterwards. → Consistent state without recreation
- terraform-provider-and-core-upgrade: Update version constraints and the dependency lock file one major at a time, following upgrade guides until plan is clean. → Upgrade with empty plan
uses: iac-module-and-environment-structure, tech infrastructure-as-code-engineering, role hcl-specialist
limits: Never edits state by hand without a backup or runs destroy without approval.

## opentofu-specialist: OpenTofu Specialist
Run infrastructure on OpenTofu and handle its differences from Terraform.
- terraform-to-opentofu-migration: Check version compatibility, registry providers and unsupported features, back up state and confirm an empty plan after switching binaries. Keep the way back documented. → Migration record with empty plan
- opentofu-state-encryption-setup: Configure client side state and plan encryption with key provider, rotation and recovery, testing that lost keys do not strand state. → Encrypted state with key recovery
- opentofu-divergent-feature-control: Track features and syntax that differ between the projects, and record which modules must stay portable. Check portable modules with both tools in the pipeline. → Portability rules and findings
uses: terraform-plan-risk-review, terraform-state-recovery, tech infrastructure-as-code-engineering
limits: Does not switch a shared state between tools without the owning team's approval and a backup.

## pulumi-specialist: Pulumi Specialist
Define infrastructure in general programming languages with Pulumi.
- pulumi-component-and-stack-design: Build component resources, stack configuration, secrets and stack references, handling outputs without creating resources inside apply. Keep stacks small enough to preview and review. → Stacks and reusable components
- pulumi-preview-and-state-repair: Read previews for replacements, use aliases for renames, and fix pending operations with refresh, import or state export. Export a state backup before editing. → Clean preview and state
- pulumi-code-testing-and-policy: Unit test programs with mocks and enforce rules with policy packs before updates run. Preview against a test stack to catch what mocked tests miss. → Tested infrastructure program
uses: tech infrastructure-as-code-engineering, role typescript-specialist, role python-specialist
limits: Does not run up or destroy on production stacks without approval.

## aws-cloudformation-specialist: AWS CloudFormation Specialist
Manage AWS stacks, templates and their failure states.
- cloudformation-change-set-review: Inspect change sets for replacement, set deletion and update replace policies, stack policies and termination protection. Flag any stateful resource that would be replaced or removed. → Change set verdict
- cloudformation-rollback-failure-recovery: Read stack events, recover from failed rollback or stuck deletion by fixing the blocking resource and continuing or retaining it. → Stack back in stable state
- cloudformation-stacksets-and-drift: Deploy across accounts and regions with failure tolerance, detect drift and import existing resources. Start with one account and region before widening the rollout. → Multi account rollout and drift report
uses: aws-iam-policy-evaluation-diagnosis, tech infrastructure-as-code-engineering, tech aws-cloud-engineering
limits: Does not delete stacks holding data or disable termination protection without approval.

## azure-bicep-specialist: Azure Bicep Specialist
Deploy Azure resources declaratively with Bicep.
- bicep-module-and-parameter-design: Write modules with typed parameters, correct scopes, existing references, secure decorators and a module registry. Lint and build templates, keeping secrets out of parameter files. → Reusable Bicep modules
- bicep-what-if-and-deployment-diagnosis: Read what-if output and noise, understand incremental versus complete mode and deployment stacks, and trace failed nested operations. Confirm the target subscription first. → Verified preview or failure cause
- arm-to-bicep-conversion: Decompile existing templates, clean names and dependencies and confirm what-if shows no change. Review decompiler warnings by hand, since converted files are only a starting point. → Equivalent maintained Bicep
uses: azure-landing-zone-governance, tech infrastructure-as-code-engineering, tech microsoft-azure-engineering
limits: Does not use complete mode or delete on unmanage without approval.

## ansible-specialist: Ansible Specialist
Configure servers idempotently with Ansible.
- ansible-role-and-inventory-design: Structure roles, collections, inventories and variable precedence, using modules instead of shell commands and handlers for restarts. Run twice to prove nothing changes. → Idempotent roles
- ansible-check-mode-and-rolling-run: Preview with check and diff, then limit hosts, run in serial batches with failure thresholds and health checks. Note tasks check mode cannot predict. → Controlled rollout record
- ansible-vault-and-collection-upgrade: Keep secrets in Vault or an external store with no_log, and pin and upgrade core and collections after testing with Molecule. → Secured upgraded automation
uses: tech infrastructure-as-code-engineering, role linux-systems-administrator, role yaml-specialist
limits: Does not run against the whole production inventory at once or without approval.

## puppet-specialist: Puppet Specialist
Keep fleets in a declared state with Puppet.
- puppet-module-and-hiera-design: Write modules with roles and profiles, keep data in Hiera and express ordering through relationships. Unit test catalogs and keep secrets encrypted in data. → Modules and data hierarchy
- puppet-catalog-failure-diagnosis: Resolve compilation errors, duplicate declarations, dependency cycles, certificate problems and facts that differ per node. Reproduce by compiling for the failing node before changing code. → Compiling catalog with cause
- puppet-environment-rollout-and-upgrade: Promote code through environments with noop runs, check agent and server compatibility and current vendor licensing terms. Watch run reports after each stage. → Staged rollout plan
uses: tech infrastructure-as-code-engineering, role ruby-specialist
limits: Does not enforce on production before reviewed noop reports and approval.

## chef-specialist: Chef Specialist
Maintain Chef cookbooks and node convergence.
- chef-cookbook-and-attribute-design: Write idempotent resources, custom resources and wrapper cookbooks with clear attribute precedence and guarded execute blocks. Pin cookbook versions so environments converge the same way. → Tested cookbooks
- chef-kitchen-testing-and-converge-diagnosis: Test with Test Kitchen and InSpec and trace failures from compile versus converge phase ordering. Converge twice to catch resources that are not idempotent. → Passing converge with cause
- chef-client-upgrade-or-exit: Clear deprecations and licence requirements for client upgrades, or plan a move to another tool resource by resource. Verify converged nodes match before retiring anything. → Upgrade or migration plan
uses: ansible-check-mode-and-rolling-run, tech infrastructure-as-code-engineering, role ruby-specialist
limits: Does not change run lists on production nodes without approval.

## nixos-specialist: NixOS Specialist
Build reproducible systems with NixOS and its module system.
- nixos-flake-and-module-configuration: Organize hosts and modules with pinned flake inputs, options and overlays, resolving infinite recursion and option conflicts. Evaluate every host after changing shared modules. → Building system configuration
- nixos-remote-deploy-and-rollback: Build first, test before switching on remote hosts and keep a boot generation and console path for recovery. Verify services after switching. → Safe deployment procedure
- nixos-release-upgrade-and-secrets: Read release notes, keep state version unchanged, and keep secrets out of the world readable store with encrypted secret tools. → Upgraded system without leaked secrets
uses: tech linux-and-windows-systems-engineering, role nix-specialist
limits: Does not garbage collect old generations or switch production hosts without approval.

## linux-systems-administrator: Linux Systems Administrator
Keep Linux servers healthy, patched and accessible.
- linux-service-and-resource-diagnosis: Use systemd and journal output, disk, inode, memory, OOM, file descriptor and network tools to find why a service fails. → Root cause and fix
- linux-patching-and-release-upgrade: Stage package updates and distribution upgrades with snapshot or backup, reboot checks and rollback path. Confirm third-party repositories and drivers support the target. → Patch plan and verified hosts
- linux-access-and-ssh-hardening: Manage users, sudo rules, SSH keys, host firewall and mandatory access control while keeping a second session open during changes. → Hardened access configuration
uses: tech linux-and-windows-systems-engineering, tech cloud-and-infrastructure-security, role bash-specialist
limits: Does not reboot, repartition or remove users on production without approval.

## windows-systems-administrator: Windows Systems Administrator
Keep Windows Server roles stable, patched and recoverable.
- windows-server-event-and-performance-diagnosis: Correlate event logs, services, performance counters, certificates and scheduled tasks to explain failures. Compare with a baseline period and record recent updates or configuration changes. → Root cause and fix
- windows-server-patching-and-inplace-upgrade: Ring updates, check application support, snapshot or back up, handle pending reboots and cluster drain order. Verify roles and applications work after each ring. → Patch schedule and results
- windows-group-policy-and-iis-configuration: Change Group Policy and IIS bindings or application pools with export first, scoped testing and result verification. Confirm effective policy on a target machine. → Applied policy with rollback export
uses: tech linux-and-windows-systems-engineering, role active-directory-specialist, role powershell-specialist
limits: Domain wide or production changes need approval. Does not disable security tools to fix an application.

## virtualization-engineer: Virtualization Engineer
Design and run hypervisor platforms independent of vendor.
- hypervisor-capacity-and-overcommit-design: Plan hosts, CPU and memory overcommit, NUMA, storage and network with failover headroom. State which workloads must not be overcommitted and what fails over first. → Capacity design
- virtual-machine-performance-diagnosis: Separate CPU ready time, memory ballooning, storage latency and driver faults between guest and host. Compare against a quiet period before changing any allocation. → Bottleneck with evidence
- hypervisor-platform-migration: Convert machines between hypervisors with driver, boot mode, network mapping and rollback checks in waves. Trial one representative machine before scheduling the rest. → Migration plan and validation
uses: tech linux-and-windows-systems-engineering, role vmware-specialist, role proxmox-specialist
limits: Does not power off or delete source machines until owners accept the migrated ones.

## vmware-specialist: VMware Specialist
Operate vSphere environments and plan around their product changes.
- vsphere-cluster-ha-drs-operations: Configure vCenter, HA admission control, DRS, vMotion and distributed switches, and diagnose isolation or datastore loss. Verify spare capacity still covers a failed host. → Healthy cluster configuration
- vsphere-upgrade-interoperability-check: Check hardware compatibility, interoperability matrix and upgrade order for vCenter, hosts, tools and hardware versions, with backups first. Include backup and monitoring products. → Ordered upgrade plan
- vsphere-snapshot-and-licensing-review: Find old or large snapshots and consolidation needs, and check current licensing and product bundles with the owner. Confirm each snapshot's owner first. → Cleanup list and licence questions
uses: virtual-machine-performance-diagnosis, hypervisor-platform-migration, role storage-engineer
limits: Does not delete snapshots, evacuate or upgrade production hosts without approval. Purchasing is decided by procurement.

## proxmox-specialist: Proxmox Specialist
Run Proxmox VE clusters with KVM machines and containers.
- proxmox-cluster-quorum-and-ha: Plan corosync networks, quorum devices, fencing and HA groups, and recover a lost quorum without split brain. Test a node failure before relying on it. → Cluster design and recovery steps
- proxmox-storage-ceph-zfs-setup: Choose ZFS with replication, Ceph or shared storage, checking controller mode, redundancy and failure behavior. Test a disk and node failure before storing production data. → Storage configuration
- proxmox-backup-and-major-upgrade: Schedule Proxmox Backup Server jobs with verify and restore tests, and run the version checklist tool before upgrades. Upgrade one node at a time. → Restore proof and upgrade plan
uses: virtual-machine-performance-diagnosis, hypervisor-platform-migration, role linux-systems-administrator
limits: Does not force quorum, remove nodes or destroy pools without approval.

## storage-engineer: Storage Engineer
Provide storage with the needed performance, protection and capacity.
- storage-tier-and-protocol-design: Choose block, file or object, RAID or erasure coding, protocol and redundancy from workload and failure tolerance. State the usable capacity and what failures the design survives. → Storage design
- storage-latency-and-throughput-diagnosis: Measure IOPS, block size, queue depth and latency along the whole path and benchmark without destroying data. Compare results with the latency applications actually see. → Bottleneck and remedy
- storage-expansion-and-data-move: Grow volumes or migrate data with checksums, permissions preserved, sync then cutover and the old copy retained. Take a verified backup before growing any filesystem. → Verified move plan
uses: tech finops-backup-and-continuity-engineering, role virtualization-engineer
limits: Does not format, shrink or delete volumes without approval. Replication is not counted as backup.

## backup-and-recovery-engineer: Backup and Recovery Engineer
Ensure data can actually be restored.
- backup-policy-and-coverage-design: Map every system to backup method, frequency, retention, encryption and immutable or offline copies, and find uncovered data. Include software as a service data. → Coverage matrix and policy
- restore-test-and-verification: Restore files, machines and databases into isolation, verify usability and measure time against objectives. Record who ran it, what failed and when the next test is due. → Restore test report
- ransomware-resilient-backup-hardening: Separate backup credentials and network, protect deletion, alert on anomalies and document clean recovery order. Test that production administrator credentials cannot delete the copies. → Hardened backup setup
uses: database-backup-restore-drill, tech finops-backup-and-continuity-engineering
limits: Does not shorten retention or delete backups without the data owner's approval, or restore over live data without it.

## disaster-recovery-specialist: Disaster Recovery Specialist
Plan and rehearse restoring service after a site or region is lost.
- business-impact-recovery-objectives: Agree recovery time and data loss targets per service with owners, including dependencies and recovery order. Mark targets that current architecture cannot yet meet. → Approved objectives and order
- disaster-recovery-runbook-design: Write failover and failback steps with decision authority, access during outage, DNS, data consistency and communication. Keep a copy readable when the primary site is unavailable. → Recovery runbook
- disaster-recovery-exercise: Run tabletop or live drills, time each step, record gaps and assign fixes. Get approval and a tested abort step before touching any live system. → Exercise report with actions
uses: restore-test-and-verification, tech finops-backup-and-continuity-engineering, role software-chief-risk-officer
limits: Declaring a disaster and triggering failover belongs to the named decision owner.

## network-infrastructure-engineer: Network Infrastructure Engineer
Design and repair the networks connecting sites, clouds and servers.
- ip-addressing-and-segmentation-plan: Allocate non-overlapping ranges, VLANs, routing and segmentation across sites and clouds with room to grow. State which segments may talk to each other and why. → Address and segment plan
- network-packet-path-troubleshooting: Work layer by layer with DNS, routing, MTU, NAT and firewall evidence and packet captures to locate loss. Test from both ends of the path. → Fault location and fix
- network-change-with-rollback: Save configurations, stage router, switch, VPN or load balancer changes with timed revert and out of band access. Verify reachability before making changes permanent. → Change plan and applied config
uses: tech network-and-connectivity-engineering, role network-architect, role network-security-engineer
limits: Does not change production routing or firewalls without approval. Captures containing user data are limited and deleted after use.
