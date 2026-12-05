# Task 1 Brief: BeneficiaryRegistry Contract

**Goal:** Implement `BeneficiaryRegistry.sol` and its unit test suite `BeneficiaryRegistry.test.ts`.

**Files:**
- Create: `contracts/contracts/core/BeneficiaryRegistry.sol`
- Create: `contracts/test/BeneficiaryRegistry.test.ts`

**Requirements:**
- Solidity ^0.8.24.
- Constructor sets `vault` address (immutable or state variable).
- `setRegistryRoot(uint32 version, bytes32 root)`: can only be called by `vault` (`require(msg.sender == vault, "NotVault")`). Emits `RegistryRootSet` or custom event.
- `revokeRegistryRoot(uint32 version)`: can only be called by `vault`. Emits `RegistryRootRevoked`.
- `isRootValid(uint32 version, bytes32 root) external view returns (bool)`: returns true if root matches and not revoked.
- Unit tests must achieve 100% pass rate.
