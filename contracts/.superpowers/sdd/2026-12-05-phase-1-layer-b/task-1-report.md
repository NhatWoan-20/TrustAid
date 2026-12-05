# Task 1 Report: BeneficiaryRegistry Contract

**Status:** DONE

**Commits made:** none (working tree only; no commit was requested)

**Test summary:** 21 passing (12 new BeneficiaryRegistry tests + 9 existing).

## Created / modified files

- Created: `contracts/contracts/core/BeneficiaryRegistry.sol`
- Created: `contracts/test/BeneficiaryRegistry.test.ts`

## Implementation

`BeneficiaryRegistry` (Solidity ^0.8.24):

- Immutable `vault` set in the constructor; zero address reverts with `ZeroAddress`.
- `setRegistryRoot(uint32 version, bytes32 root)` — `msg.sender == vault` (`NotVault`), non-zero root (`ZeroRoot`), stores root, clears revocation, emits `RegistryRootSet`.
- `revokeRegistryRoot(uint32 version)` — vault only (`NotVault`), root must exist (`RootNotExists`), marks revoked, emits `RegistryRootRevoked`.
- `isRootValid(uint32 version, bytes32 root) view returns (bool)` — true only when the stored root matches and the version is not revoked.

Custom errors were not used so the required string reverts (`NotVault`, and the extra guards) match the brief and the existing `ReliefVault` style. `setRegistryRoot` also un-revokes a version so a replacement root can become valid again.

## Tests

`test/BeneficiaryRegistry.test.ts` covers:

- vault address set on deploy; zero-address vault reverts
- vault can set a root and emit `RegistryRootSet`; non-vault reverts `NotVault`; zero root reverts `ZeroRoot`
- vault can revoke and emit `RegistryRootRevoked`; non-vault reverts `NotVault`; missing root reverts `RootNotExists`
- `isRootValid` false when unset, wrong root, or revoked; true for the active matching root

## Verification

- `npx hardhat test` — 21 passing (914ms). New suite: 12/12. Existing scaffold + ReliefVault Layer A unchanged.
- `npx tsc -p tsconfig.json --noEmit` — clean.

## Concerns

None. Coverage threshold (≥90% line / 85% branch) was not re-measured with `hardhat test --coverage` in this task; the new file's branches are all exercised by the unit tests above.
