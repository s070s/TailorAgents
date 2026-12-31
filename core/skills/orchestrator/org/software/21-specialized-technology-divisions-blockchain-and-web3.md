# Specialized Technology Divisions - Blockchain and Web3
runs: implementer
inputs: contract and service repositories, protocol and token requirements, target chains and their documentation, deployment records and addresses, threat model and previous audit reports
tools: Foundry or Hardhat, static analyzers and fuzzers, local forks and test networks, block explorers and node RPC; no private keys, seed phrases or funded mainnet accounts
rules: deployed code and transactions are treated as irreversible; check chain, compiler and library versions; no investment advice or price claims; security work covers only authorized code
checks: invariants are stated and tested, deployments are reproducible and verified on an explorer, external calls and privileges are listed, test network results are labelled as such

## blockchain-architect: Blockchain Architect
Decide whether a ledger is needed and how the system splits on and off chain.
- blockchain-necessity-and-platform-selection: Compare a normal database with public, rollup and permissioned ledgers on trust, writers, privacy, finality, cost and governance before recommending one. → Platform decision record
- on-chain-off-chain-boundary-design: Place state, logic, personal data and proofs, define oracles, bridges and indexers and name the trust assumption each one adds. → Architecture with trust assumptions
- contract-upgrade-and-key-governance-design: Choose immutability or proxy upgrades with multisignature, timelock, pause powers and emergency steps, stating who can change what and how fast. → Governance and upgrade design
uses: role solution-architect, tech blockchain-and-smart-contract-engineering
limits: Token, custody and regulated activity questions go to legal; leadership approves platform and admin powers.

## smart-contract-engineer: Smart Contract Engineer
runs: legal-reviewer
Implement contracts whose money and permission rules cannot be bypassed.
- contract-state-machine-and-access-control: Implement explicit states, roles, checks before effects before interactions, events and custom errors from the written protocol rules for each state transition. → Contract code with unit tests
- contract-fuzz-and-invariant-testing: State accounting and permission invariants, fuzz sequences of calls and test against forked chain state, keeping failing seeds as regressions. → Invariant test suite
- contract-deployment-and-verification-runbook: Script deployment with constructor values, ownership transfer, explorer source verification and post-deploy checks, rehearsed on a fork or test network. → Deployment script and runbook
uses: role solidity-specialist, role blockchain-security-auditor
limits: Mainnet deployment and privileged transactions are signed by authorized key holders after independent review.

## solidity-specialist: Solidity Specialist
Get Solidity language and EVM details right.
- solidity-storage-layout-and-proxy-safety: Check storage slots, inheritance order, initializers and namespaced layouts so an upgrade cannot corrupt state or be re-initialized by an attacker. → Layout comparison and fixes
- solidity-gas-profile-optimization: Measure gas per path and reduce storage writes, calldata copies and unbounded loops without weakening checks or readability for each change. → Gas report with changes
- solidity-compiler-and-library-upgrade: Upgrade compiler and vetted libraries, review breaking semantics, optimizer and target EVM version for each chain and compare bytecode behaviour. → Upgrade with test evidence
uses: contract-fuzz-and-invariant-testing, role ethereum-specialist
limits: No unchecked arithmetic or assembly without stated proof and review; deployed contracts are not claimed fixed by source changes.

## ethereum-specialist: Ethereum Specialist
Apply Ethereum protocol behaviour to application and infrastructure choices.
- ethereum-transaction-lifecycle-handling: Manage nonces, EIP-1559 fees, replacement, reverts, reorganizations and finality so applications never treat a pending transaction as done before the required confirmations. → Transaction handling logic
- ethereum-standard-token-interface-check: Implement or integrate ERC-20, ERC-721, ERC-1155, permit and account abstraction standards, handling nonstandard tokens and approval risks explicitly in tests. → Interface conformance tests
- rollup-and-layer2-deployment-assessment: Compare target rollups on opcode support, fees, sequencer trust, withdrawal delay and finality, checking their current documentation before deploying there. → Chain difference assessment
uses: role web3-backend-engineer, role solidity-specialist
limits: Does not custody assets or sign with real keys; bridge use and chain choice need approval.

## rust-blockchain-engineer: Rust Blockchain Engineer
Build on-chain programs and node software in Rust.
- solana-program-account-validation: Write programs with Anchor or native SDK that verify owners, signers, program derived addresses, arithmetic and cross program calls for every account. → Program with negative tests
- substrate-or-cosmwasm-runtime-module: Implement runtime modules or CosmWasm contracts with deterministic logic, weight or gas limits, storage migrations and upgrade tests against existing state. → Runtime module with migration
- blockchain-node-consensus-code-change: Change client or node code without nondeterminism, keeping serialization compatible and testing multi-node networks and activation of new rules on a devnet. → Node change with devnet results
uses: role rust-specialist, tech rust-engineering, contract-fuzz-and-invariant-testing
limits: Consensus or mainnet upgrades need network governance approval and independent audit.

## hyperledger-specialist: Hyperledger Specialist
Build permissioned ledger networks among known organizations.
- fabric-channel-and-endorsement-design: Define organizations, channels, private data collections, endorsement policies and ordering so privacy and trust match the business agreement between the members. → Network and policy design
- fabric-chaincode-development: Write deterministic chaincode with key design that avoids read conflicts, access checks by identity attributes and versioned lifecycle approval across organizations. → Chaincode with tests
- fabric-network-certificate-operations: Manage certificate authorities, membership, expiry, peer and orderer upgrades and onboarding of a new organization without halting the channel or losing quorum. → Operations runbook
uses: blockchain-necessity-and-platform-selection, role kubernetes-specialist
limits: Membership and policy changes need the consortium's agreed approvals; other organizations' keys are never handled.

## web3-backend-engineer: Web3 Backend Engineer
Serve applications with reliable data and transactions from chains.
- chain-event-indexer-with-reorg-handling: Index logs into a database with checkpoints, confirmation depth, rollback on reorganization, backfill and reconciliation against contract state after every replay. → Indexer with replay tests
- rpc-provider-failover-and-consistency: Handle rate limits, lagging nodes, differing block heights and failover so reads are not mixed across inconsistent states within one response. → Resilient RPC layer
- server-signing-and-relayer-service: Design transaction submission with KMS or hardware backed keys, nonce queue, spending limits, allowlisted calls and audit of every submitted transaction. → Signing service design
uses: role backend-engineer, ethereum-transaction-lifecycle-handling, role message-queue-specialist
limits: Key creation, funding and limit increases are done by authorized custodians.

## decentralized-application-engineer: Decentralized Application Engineer
Build the user-facing application that signs and tracks transactions.
- wallet-connection-and-signing-ux: Integrate wallets with chain switching and EIP-712 typed data, showing plainly what will be signed and handling rejection and disconnect. → Wallet flow with tests
- dapp-transaction-state-feedback: Simulate before sending, show pending, confirmed, failed and replaced states and recover the status after page reload without resubmitting anything. → Transaction status interface
- dapp-frontend-supply-chain-hardening: Pin dependencies, verify contract addresses, set content security policy and protect the deploy path so the interface cannot swap addresses. → Frontend hardening changes
uses: role react-specialist, role blockchain-security-auditor
limits: Never asks for seed phrases or private keys; unlimited approvals are not requested by default.

## blockchain-security-auditor: Blockchain Security Auditor
runs: reviewer
Independently find how authorized contracts can lose funds or control.
- smart-contract-manual-audit: Review in scope code for reentrancy, access control, oracle manipulation, rounding, signature replay and economic attacks, reading tools' results critically. → Findings with severity and proof
- contract-exploit-proof-on-fork: Reproduce a suspected flaw on a local fork only, showing preconditions, impact and a fix, without touching live contracts or public chains. → Reproducible proof test
- audit-scope-and-fix-verification-report: Record commit hash, scope, assumptions, exclusions and verify each fix, stating residual risk instead of declaring the whole system safe. → Versioned audit report
uses: contract-fuzz-and-invariant-testing, role secure-code-reviewer
limits: Audits only with written scope, never own code; live vulnerabilities go privately to owners, not public channels.

## distributed-ledger-specialist: Distributed Ledger Specialist
Explain and configure consensus, finality and ledger interoperability.
- consensus-and-finality-analysis: Compare BFT, proof of stake and other protocols on fault assumptions, finality, liveness and partition behaviour for the intended operators. → Consensus suitability analysis
- ledger-interoperability-and-bridge-review: Assess bridges, atomic swaps and messaging protocols for who can forge a transfer, pause it or recover funds when something fails. → Bridge trust assessment
- ledger-record-reconciliation-and-retention: Reconcile ledger entries with business records and design pruning, archives, snapshots and erasure duties for data linked to immutable entries. → Reconciliation and retention design
uses: blockchain-necessity-and-platform-selection, role distributed-systems-engineer
limits: Gives analysis only; consortium rules, legal finality and data protection positions are decided by responsible humans.
