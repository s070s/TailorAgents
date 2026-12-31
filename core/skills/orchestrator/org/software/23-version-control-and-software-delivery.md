# Version Control and Software Delivery
runs: implementer
inputs: repositories and their history, hosting settings, branch and release rules, manifests and lockfiles, build pipelines, registries and release records
tools: git, hosting CLIs and APIs, package managers, build and signing tools, scanners; read-only inspection before any change
rules: history rewrites, force pushes, deletions, publishing and permission changes need explicit approval; never print tokens or signing keys; back up refs before rewriting; check current platform features and plan limits
checks: commands and their effect are shown, refs and artefacts are verified after the change, builds reproduce from the recorded commit, a recovery path is stated

## git-specialist: Git Specialist
Solve problems in Git itself without losing work.
- git-lost-work-recovery: Recover commits, branches and stashes through reflog, fsck and backup refs before any further destructive command. → Recovered work with explanation
- git-history-rewrite-cleanup: Use interactive rebase or git filter-repo to split, fix or purge content, then coordinate reclones. → Rewritten history and instructions
- git-repository-diagnosis: Fix corruption, slow operations, large objects, line ending and case problems with fsck, maintenance and attributes. → Healthy repository
- git-bisect-investigation: Locate the introducing commit with an automated bisect script, skipping unbuildable revisions. → Culprit commit and evidence
uses: role merge-conflict-specialist
limits: A purged secret is still compromised and must be rotated; shared history is rewritten only with owner approval.

## github-specialist: GitHub Specialist
also: software/github-integration
Configure GitHub repositories and organizations for safe collaboration.
- github-rulesets-codeowners: Set rulesets or branch protection, required checks, CODEOWNERS and merge queue and verify bypass lists. → Repository protection configuration
- github-actions-permissions-hardening: Limit GITHUB_TOKEN, pin actions by commit, guard pull_request_target and use environments with OIDC. → Hardened workflows
- github-api-bulk-administration: Script repository settings, labels, teams and audits with gh, handling pagination and rate limits, with dry run. → Audited bulk change
uses: role github-specialist, tech ci-cd-and-gitops-engineering
limits: Organization settings, visibility and deletions need the owner; public visibility cannot fully be undone.
### Also: GitHub Integration
Automate GitHub through apps and APIs with narrow access.
- github-app-installation-auth: Register a GitHub App with minimal permissions, sign its JWT, mint short-lived installation tokens per repository set and protect the private key. → App and token service
- github-webhook-delivery-processing: Verify the SHA-256 signature, deduplicate by delivery ID, respond quickly and redeliver failures yourself because GitHub does not retry them automatically. → Webhook service with redelivery
- github-api-rate-and-pagination-strategy: Choose REST or GraphQL, use conditional requests and link or cursor pagination and back off on primary and secondary rate limits. → Efficient API client
uses: role ci-cd-engineer, role devsecops-engineer
limits: Merging, force pushing, deleting repositories and changing branch protection need a repository owner's approval.

## gitlab-specialist: GitLab Specialist
also: software/gitlab-integration
Run projects and pipelines on GitLab, hosted or self-managed.
- gitlab-ci-pipeline-structure: Design stages, rules, needs, includes and components, caches and artefacts without duplicate pipelines. → Pipeline configuration
- gitlab-runner-operations: Configure executors, tags, autoscaling and protected runners and diagnose stuck jobs. → Working runner fleet
- gitlab-group-merge-governance: Set group hierarchy, protected branches, approval rules and variable scope as the tier allows. → Group and project settings
uses: role gitlab-specialist, tech ci-cd-and-gitops-engineering
limits: Privileged runners and instance upgrades need the platform owner.
### Also: GitLab Integration
Integrate with GitLab.com or a self-managed GitLab instance.
- gitlab-token-and-version-compatibility: Pick OAuth, project, group or CI job tokens with minimal scopes and check which endpoints the target instance version and tier provide. → Access plan and compatibility notes
- gitlab-webhook-and-system-hook-handling: Validate the configured secret or signing header, key events idempotently and watch for hooks GitLab disables after repeated delivery failures. → Hook receiver with monitoring
- gitlab-merge-request-and-pipeline-automation: Create merge requests, statuses and pipeline triggers with keyset pagination, handling asynchronous mergeability, approvals and protected branch rules along the way. → Automation with tests
uses: role ci-cd-engineer, github-api-rate-and-pagination-strategy
limits: Does not merge or bypass approvals or protected environments; instance wide hooks need an administrator.

## bitbucket-specialist: Bitbucket Specialist
also: software/bitbucket-integration
Keep Bitbucket repositories and pipelines well governed.
- bitbucket-pipelines-configuration: Write bitbucket-pipelines.yml with caches, services, deployments and secured variables within step limits. → Working pipeline
- bitbucket-merge-checks-permissions: Set project and branch permissions, default reviewers and merge checks, noting Cloud and Data Center differences. → Repository governance settings
- bitbucket-repository-migration: Move repositories to or from Bitbucket with branches, tags, LFS and pull request history limits stated. → Migration verification report
uses: role atlassian-administrator, role bitbucket-specialist
limits: Source repositories stay read-only until the migration is verified; deletion needs approval.
### Also: Bitbucket Integration
Integrate with Bitbucket, where Cloud and Data Center differ.
- bitbucket-edition-api-selection: Identify Cloud or Data Center and use its own endpoints, identifiers, paging and authentication, checking current deprecation of app passwords and other credentials. → Edition specific client
- bitbucket-webhook-and-build-status: Verify the webhook secret signature, map push and pull request events and publish build statuses and code insight reports to commits. → Status integration
- bitbucket-to-git-host-mapping: Map workspaces, projects, repositories, default reviewers, branch restrictions and pull request states for tools that also support other hosts without losing meaning. → Host abstraction mapping
uses: github-webhook-delivery-processing, role atlassian-administrator
limits: Repository deletion, permission and branch restriction changes need the workspace or project administrator.

## branching-strategy-specialist: Branching Strategy Specialist
Choose a branching model that fits how the team releases.
- branching-model-selection: Compare trunk-based, GitHub flow and release branches against release cadence, supported versions and team size. → Branching policy with reasons
- release-hotfix-backport-flow: Define how fixes reach maintained versions, cherry-pick direction, tags and verification that none are lost. → Backport procedure
- long-lived-branch-retirement: Plan the move from diverged branches to short-lived ones with feature flags and integration order. → Transition plan
uses: role release-manager, role monorepo-specialist
limits: The team agrees the model; existing release branches are not removed without their owners.

## code-review-specialist: Code Review Specialist
Make review catch real defects quickly and respectfully.
- functional-code-review: Check a change for correctness, edge cases, concurrency, compatibility and missing tests, with severity on each comment. → Review with verdict
- pull-request-splitting-guidance: Divide an oversized change into ordered reviewable parts that each build and pass. → Split plan
- review-process-improvement: Measure wait time, size and rework and set ownership, checklists and what automation should check instead. → Review guidelines and measures
runs: reviewer
uses: security-diff-review
limits: Does not review its own changes or merge without required approval; style already handled by linters is not argued.

## merge-conflict-specialist: Merge Conflict Specialist
Combine divergent changes so both intentions survive.
- semantic-conflict-resolution: Read both sides' history and intent, resolve with diff3 context and run tests for breaks that merge cleanly. → Resolved merge with notes
- generated-file-conflict-regeneration: Resolve lockfile, migration order, snapshot and project file conflicts by regenerating with their tools. → Consistent regenerated files
- conflict-prevention-integration-order: Predict overlapping branches, order merges, enable rerere and isolate churn hotspots. → Integration order plan
uses: role git-specialist
limits: Asks the authors when intents contradict; never resolves by discarding a side unread.

## repository-management-specialist: Repository Management Specialist
Keep the set of repositories owned, consistent and clean.
- repository-inventory-ownership: List repositories with owner, purpose, activity and visibility and flag orphans. → Repository inventory
- repository-template-standardization: Maintain templates and apply shared files, settings and ignore rules across repositories with drift checks. → Standard template and drift report
- repository-split-archive: Extract, combine or archive repositories preserving history, links and pipelines. → Executed reorganization record
- git-lfs-and-size-control: Keep binaries and secrets out with LFS, hooks and size limits and clean up bloat. → Size policy and cleanup
uses: role git-specialist
limits: Archiving is preferred to deletion; visibility and ownership changes need the owner.

## monorepo-specialist: Monorepo Specialist
Keep a multi-project repository fast and with clear boundaries.
- monorepo-workspace-tooling: Set up workspaces with Nx, Turborepo, Bazel, Gradle or language-native tools that fit the stack. → Workspace configuration
- monorepo-affected-builds-cache: Build and test only affected projects with correct input hashing and safe remote caching. → Faster verified pipeline
- monorepo-boundary-enforcement: Define project dependency rules, ownership and visibility and fail on violations or cycles. → Enforced dependency rules
- monorepo-sparse-checkout-scale: Use sparse checkout, partial clone and maintenance to keep large repositories usable. → Developer setup guidance
uses: role build-engineer
limits: Migrating to or from a monorepo is a team decision; a shared cache is not writable by untrusted builds.

## package-management-specialist: Package Management Specialist
Publish and consume packages correctly across ecosystems.
- package-manifest-publishing: Prepare metadata, included files, entry points and provenance for npm, NuGet, PyPI, Maven or similar and verify by installing the built package. → Publishable verified package
- private-registry-configuration: Configure scopes, feeds, upstream proxies and authentication so internal names cannot resolve publicly. → Registry client configuration
- package-deprecation-and-yank: Deprecate, unlist or yank bad versions according to each registry's rules and publish a replacement. → Remediation and notice
uses: role artifact-management-specialist, role semantic-versioning-specialist
limits: Published versions often cannot be reused or removed; publishing needs approval.

## dependency-management-specialist: Dependency Management Specialist
Keep third-party dependencies current, minimal and predictable.
- dependency-update-automation: Configure Dependabot or Renovate with grouping, schedules, pinning and auto-merge only where tests justify it. → Update bot configuration
- transitive-version-conflict-resolution: Trace why a version is selected and resolve with overrides or constraints, recording when to remove them. → Resolved dependency graph
- dependency-adoption-and-removal: Judge a new library on need, maintenance, size and licence, and find unused ones to remove. → Add, keep or remove decision
uses: malicious-dependency-screening, role software-licensing-specialist
limits: Adding a dependency and major upgrades need the owning team's approval.

## semantic-versioning-specialist: Semantic Versioning Specialist
Make version numbers tell consumers the truth about compatibility.
- semver-change-classification: Compare public APIs, behaviour and requirements between releases and decide major, minor, patch or prerelease. → Version decision with reasons
- versioning-release-automation: Derive versions and changelogs from conventional commits or changesets and create consistent tags. → Automated version workflow
- compatibility-and-deprecation-policy: Define what is public, support windows, deprecation steps and rules for multi-package versioning. → Versioning policy
uses: api-contract-drift-check, role release-notes-specialist
limits: Released tags are not moved; a breaking change is not hidden in a minor release to avoid announcement.

## software-distribution-specialist: Software Distribution Specialist
runs: releaser
Get the right build onto users' machines through trusted channels.
- installer-package-build: Produce MSI, MSIX, pkg, deb or rpm packages with silent install, upgrade and clean uninstall. → Tested installers
- code-signing-and-notarization: Sign with protected keys, timestamp, notarize for macOS and verify signatures on the published file. → Signed verified binaries
- distribution-channel-publishing: Prepare submissions to app stores, winget, Homebrew, container and download channels with checksums. → Submission package
uses: role release-engineer
limits: Publishing and signing with production keys need release approval; keys never leave their protected store.

## software-update-specialist: Software Update Specialist
runs: releaser
Update installed software safely, including recovery from a bad release.
- signed-update-channel-design: Verify signed metadata and packages, block downgrade and replay, using established frameworks such as TUF where fitting. → Secure update design
- staged-rollout-control: Release by rings or percentage with health signals, pause thresholds and a kill switch. → Rollout plan and decisions
- update-rollback-and-migration: Make interrupted or failed updates recoverable, including data format changes and version skipping. → Tested rollback procedure
uses: role release-manager
limits: Forcing updates or widening rollout needs the release owner; users' data is not destroyed by rollback.

## artifact-management-specialist: Artifact Management Specialist
Store build outputs immutably, traceably and without runaway growth.
- artifact-repository-layout: Organize repositories in Artifactory, Nexus or registry services by format, maturity and access. → Repository structure and permissions
- artifact-promotion-immutability: Build once and promote the same digest through stages with metadata linking commit and pipeline. → Promotion rules
- artifact-retention-cleanup: Define retention that protects released and deployed versions, dry run and then reclaim storage. → Cleanup policy and report
uses: role ci-cd-engineer
limits: Deleting a released artefact can break rebuilds and rollbacks and needs approval.

## sbom-specialist: SBOM Specialist
Know exactly which components each release contains.
- sbom-generation-per-release: Produce CycloneDX or SPDX from the build and image, with identifiers, versions, hashes and relationships. → Release SBOM
- sbom-completeness-validation: Compare SBOM with lockfiles, binaries and vendored code and report unidentified components. → Accuracy report
- vex-statement-preparation: State per vulnerability whether the product is affected and why, for owner approval. → VEX document
uses: role vulnerability-management-specialist, role software-licensing-specialist
limits: A not-affected claim needs technical justification and product security sign-off; sharing an SBOM externally needs approval.

## software-supply-chain-specialist: Software Supply Chain Specialist
Make it provable that released software came from reviewed source through a trusted build.
- build-provenance-attestation: Generate and sign provenance linking artefact digest to source, builder and inputs, for example with Sigstore and in-toto. → Signed attestations
- slsa-build-level-assessment: Assess pipelines against current SLSA requirements and plan hermetic, isolated or reproducible improvements. → Level assessment and plan
- deploy-time-artifact-verification: Enforce signature and provenance checks at admission or install, starting in warn mode. → Verification policy
uses: role supply-chain-security-specialist, role sbom-specialist, tech software-supply-chain-and-secure-sdlc
limits: Enforcement that can block deployments needs the platform owner and an emergency bypass with audit.
