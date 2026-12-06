# Ceremony — Trusted setup (Groth16, BN254)

| Bước                  | Người thực hiện                | Hash đầu ra / Transcript                         | Ghi chú                                |
| --------------------- | ------------------------------ | ------------------------------------------------ | -------------------------------------- |
| Powers of Tau 14      | Contributor 1-3 + Beacon       | `pot14_final.ptau`                               | 2^14 constraints capacity, BN254 curve |
| Circuit Groth16 Setup | Circuit Contributor 1 + Beacon | `eligible_disbursement_final.zkey`               | EligibleDisbursement circuit (D=16)    |
| Verification Key      | snarkjs export                 | `verification_key.json`                          | Exported for prover & verifier         |
| Solidity Verifier     | snarkjs export solidity        | `contracts/contracts/zk/EligibilityVerifier.sol` | On-chain verification contract         |
