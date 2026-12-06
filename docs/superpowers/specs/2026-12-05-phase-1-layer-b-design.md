# Design Doc: Phase 1 Layer B — Beneficiary Registry, Campaigns, Donations, Proposals & Timelock

## 1. Intent & Why

Following the successful completion of Phase 1 Layer A (`MockVND` and `ReliefVault` roles, signer management, org limits, and `signerSetVersion`), Phase 1 Layer B implements the core business logic of the Relief Fund Transparency smart contracts:

- **BeneficiaryRegistry.sol**: Managing Merkle roots and versioning of verified beneficiaries (revocation support, only updatable via Vault proposals).
- **ReliefVault.sol Extensions**: Campaigns, donations (`MockVND` transfers + donor commitments), internal accounting ledger (Invariants I1 and I10), full proposal lifecycle (creation, multi-sig approval with `proposerCannotApprove`, tier-based quorum and timelock queue/execute, cancellation, expiration, auditor flagging, guardian veto).
- **EIP-712 Off-Chain Approvals**: `approveBySig` supporting EOA and EIP-1271 signatures via OpenZeppelin `SignatureChecker`.

## 2. Goals, Non-Goals, and Anti-Goals

- **Goals**:
  - Implement `BeneficiaryRegistry.sol` with versioning, Merkle roots, and revocation.
  - Extend `ReliefVault.sol` to support campaigns, donations, proposals (`DISBURSE`, `SET_REGISTRY_ROOT`, etc.), tier-based quorum, timelock queue/execute, and internal balance invariants.
  - Implement EIP-712 typed signing for `approveBySig`.
  - Comprehensive unit and integration test suite achieving ≥90% coverage and passing all specified security checks.
- **Non-Goals**:
  - ZKP circuit generation/integration (Phase 2).
  - Backend indexer and API (Phase 3).
  - Frontend UI (Phase 4-5).
- **Anti-Goals**:
  - Upgradeable proxy patterns (non-negotiable: contracts are immutable/non-upgradeable).
  - Storing PII on-chain (only Merkle roots, nullifiers, and hashes).

## 3. Approaches Considered

- **Approach 1: Monolithic ReliefVault containing all logic** (Selected / existing direction). `ReliefVault` handles roles, proposals, campaigns, donations, and execution directly, keeping state tightly coupled and avoiding complex cross-contract reentrancy risks, while separating `BeneficiaryRegistry` as a dedicated contract.
- **Approach 2: Modular diamond or library-heavy architecture**. Rejected to keep contracts transparent, auditable, and compliant with OpenZeppelin 5.x standards.

## 4. Detailed Design

### 4.1. BeneficiaryRegistry.sol

- State:
  - `mapping(uint32 => bytes32) public registryRoots;` (version => root)
  - `mapping(uint32 => bool) public registryRevoked;` (version => revoked)
  - `address public vault;`
- Functions:
  - `setRegistryRoot(uint32 version, bytes32 root)` (only Vault)
  - `revokeRegistryRoot(uint32 version)` (only Vault)
  - `isEligible(uint32 version, ...)` or validation view checked by Vault.

### 4.2. ReliefVault.sol Layer B Additions

- **Campaigns**:
  - `struct Campaign { uint32 id; address token; uint256 budget; bool active; string metadataURI; }`
  - `mapping(uint32 => Campaign) public campaigns;`
  - `mapping(uint32 => uint256) public campaignSpent;`
- **Donations**:
  - `donate(uint32 campaignId, uint256 amount, bytes32 donorCommitment)`: Transfers `MockVND` from donor to Vault, updates campaign balance / internal accounting (Invariants I1, I10).
- **Proposals & Tiers (`ProposalLib`, `TierLib`)**:
  - Proposal types: `DISBURSE`, `SET_REGISTRY_ROOT`, `ADD_SIGNER`, `REMOVE_SIGNER`, `SET_THRESHOLD_TABLE`, `SET_LIMITS`, `SET_GUARDIAN`, `UNPAUSE`, `SWEEP`.
  - Tiers for DISBURSE: T1 (≤200M VND, 3/5, 60s delay), T2 (≤1B VND, 4/5, 120s delay), T3 (>1B VND, 5/5, 180s delay) in demo profile.
  - `createProposal`, `approve`, `approveBySig` (EIP-712), `revokeApproval`, `queue`, `execute`, `cancel`, `veto`, `flag`.
  - Invariants: `proposerCannotApprove`, nullifier tracking, budget checks, timelock enforcement (`eta`, `GRACE_PERIOD`).

## 5. Verification Plan

- Write comprehensive unit tests in `contracts/test/ReliefVault/LayerB_proposals.test.ts` and `BeneficiaryRegistry.test.ts`.
- Run `npm run contracts:test` and `npm run contracts:coverage`.
- Run Slither static analysis.
