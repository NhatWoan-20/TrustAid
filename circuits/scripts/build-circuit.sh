#!/usr/bin/env bash
# Build circuit, powers of tau ceremony simulation, Groth16 setup, contributions, beacon, and export verifier.
set -euo pipefail

echo "==> Building circuit eligible_disbursement.circom..."
mkdir -p circuits/build
mkdir -p contracts/contracts/zk
mkdir -p web/public/zk

npx circom circuits/circom/eligible_disbursement.circom --r1cs --wasm --sym --output circuits/build --include circuits/node_modules --include node_modules

echo "==> Generating Powers of Tau (pot14)..."
if [ ! -f "circuits/build/pot14_final.ptau" ]; then
    npx snarkjs powersoftau new bn254 14 circuits/build/pot14_0000.ptau -v
    npx snarkjs powersoftau contribute circuits/build/pot14_0000.ptau circuits/build/pot14_0001.ptau --name="Contributor 1" -v -e="entropy1"
    npx snarkjs powersoftau contribute circuits/build/pot14_0001.ptau circuits/build/pot14_0002.ptau --name="Contributor 2" -v -e="entropy2"
    npx snarkjs powersoftau contribute circuits/build/pot14_0002.ptau circuits/build/pot14_0003.ptau --name="Contributor 3" -v -e="entropy3"
    npx snarkjs powersoftau prepare phase2 circuits/build/pot14_0003.ptau circuits/build/pot14_prepared.ptau -v
    npx snarkjs powersoftau beacon circuits/build/pot14_prepared.ptau circuits/build/pot14_final.ptau 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20 10 -v
fi

echo "==> Running Groth16 setup..."
npx snarkjs groth16 setup circuits/build/eligible_disbursement.r1cs circuits/build/pot14_final.ptau circuits/build/eligible_disbursement_0000.zkey
npx snarkjs zkey contribute circuits/build/eligible_disbursement_0000.zkey circuits/build/eligible_disbursement_0001.zkey --name="Circuit Contributor 1" -v -e="circuit_entropy1"
npx snarkjs zkey beacon circuits/build/eligible_disbursement_0001.zkey circuits/build/eligible_disbursement_final.zkey 0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20 10 -v

echo "==> Exporting verification key and Solidity verifier..."
npx snarkjs zkey export verificationkey circuits/build/eligible_disbursement_final.zkey circuits/build/verification_key.json
npx snarkjs zkesv circuits/build/eligible_disbursement_final.zkey contracts/contracts/zk/EligibilityVerifier.sol

echo "==> Copying web assets..."
cp circuits/build/eligible_disbursement_js/eligible_disbursement.wasm web/public/zk/
cp circuits/build/eligible_disbursement_final.zkey web/public/zk/
cp circuits/build/verification_key.json web/public/zk/

echo "==> Build circuit completed successfully!"
