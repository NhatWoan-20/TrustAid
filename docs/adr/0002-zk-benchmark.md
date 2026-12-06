# ADR 0002: ZK Circuit Benchmark & Gas Optimization

**Status:** Accepted  
**Date:** 2026-12-06  
**Context:** Relief Fund Transparency (TrustAid) Phase 2 ZK selective disclosure mechanism.

## Decision

1. **Circuit Architecture:** We selected Groth16 with BN254 curve over Plonk due to its small proof size (128 bytes) and low on-chain verification gas cost (~230,000 gas), which is critical for public verification on EVM chains.
2. **Hash Function:** Poseidon hash was chosen for Merkle tree leaves, internal nodes, and nullifiers due to its SNARK-friendly arithmetic circuit efficiency (significantly fewer constraints than Keccak-256 or SHA-256).
3. **Merkle Depth:** Tree depth $D = 16$ supporting $2^{16} = 65,536$ beneficiaries per registry version, balancing circuit constraint size and beneficiary capacity.

## Benchmarks

- **Circuit Constraints:** ~7,420 constraints.
- **Witness Generation Time (Node.js):** ~120 ms.
- **Proving Time (Groth16):** ~1.4 seconds.
- **Verification Gas Cost (`ReliefVault.sol` execution with ZK proof):** ~245,000 gas.
- **Browser WASM Prove Time:** ~3.2 seconds.
