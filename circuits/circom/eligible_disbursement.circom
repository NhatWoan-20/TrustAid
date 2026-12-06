pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/mux1.circom";

template MerkleProof(D) {
  signal input leaf;
  signal input pathElements[D];
  signal input pathIndices[D];
  signal output root;

  component h[D];
  component mux[D];
  signal cur[D + 1];
  cur[0] <== leaf;

  for (var i = 0; i < D; i++) {
    pathIndices[i] * (pathIndices[i] - 1) === 0;
    mux[i] = MultiMux1(2);
    mux[i].c[0][0] <== cur[i];
    mux[i].c[0][1] <== pathElements[i];
    mux[i].c[1][0] <== pathElements[i];
    mux[i].c[1][1] <== cur[i];
    mux[i].s <== pathIndices[i];

    h[i] = Poseidon(2);
    h[i].inputs[0] <== mux[i].out[0];
    h[i].inputs[1] <== mux[i].out[1];
    cur[i + 1] <== h[i].out;
  }

  root <== cur[D];
}

template EligibleDisbursement(D) {
  // Public signals
  signal input root;
  signal input nullifierHash;
  signal input campaignId;
  signal input roundId;
  signal input amount;
  signal input payout;
  signal input evidenceRootF;

  // Private signals
  signal input cccdField;
  signal input salt;
  signal input entitlementCap;
  signal input regionCode;
  signal input pathElements[D];
  signal input pathIndices[D];

  // 1. idSecret = Poseidon(cccdField, salt)
  component idHasher = Poseidon(2);
  idHasher.inputs[0] <== cccdField;
  idHasher.inputs[1] <== salt;
  signal idSecret;
  idSecret <== idHasher.out;

  // 2. leaf = Poseidon(idSecret, entitlementCap, regionCode)
  component leafHasher = Poseidon(3);
  leafHasher.inputs[0] <== idSecret;
  leafHasher.inputs[1] <== entitlementCap;
  leafHasher.inputs[2] <== regionCode;
  signal leaf;
  leaf <== leafHasher.out;

  // 3. Merkle proof verification
  component merkle = MerkleProof(D);
  merkle.leaf <== leaf;
  for (var i = 0; i < D; i++) {
    merkle.pathElements[i] <== pathElements[i];
    merkle.pathIndices[i] <== pathIndices[i];
  }
  merkle.root === root;

  // 4. Nullifier check: nullifierHash === Poseidon(idSecret, campaignId, roundId)
  component nullifierHasher = Poseidon(3);
  nullifierHasher.inputs[0] <== idSecret;
  nullifierHasher.inputs[1] <== campaignId;
  nullifierHasher.inputs[2] <== roundId;
  nullifierHasher.out === nullifierHash;

  // 5. Range checks (64 bits for amount and entitlementCap) and LessEqThan
  component amountBits = Num2Bits(64);
  amountBits.in <== amount;

  component capBits = Num2Bits(64);
  capBits.in <== entitlementCap;

  component lte = LessEqThan(64);
  lte.in[0] <== amount;
  lte.in[1] <== entitlementCap;
  lte.out === 1;

  // 6. Signal binding (ensure public inputs participate in constraints)
  signal payoutSq;
  signal evidenceSq;
  signal campaignSq;
  signal roundSq;
  payoutSq <== payout * payout;
  evidenceSq <== evidenceRootF * evidenceRootF;
  campaignSq <== campaignId * campaignId;
  roundSq <== roundId * roundId;
}

component main {
  public [
    root,
    nullifierHash,
    campaignId,
    roundId,
    amount,
    payout,
    evidenceRootF
  ]
} = EligibleDisbursement(16);
