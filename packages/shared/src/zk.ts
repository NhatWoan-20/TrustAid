import { buildPoseidon } from "circomlibjs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let poseidonFn: any = null;

async function getPoseidon() {
  if (!poseidonFn) {
    poseidonFn = await buildPoseidon();
  }
  return poseidonFn;
}

export async function poseidonHash(inputs: (bigint | string | number)[]): Promise<bigint> {
  const p = await getPoseidon();
  const bigIntInputs = inputs.map((x) => BigInt(x));
  const res = p(bigIntInputs);
  return p.F.toObject(res);
}

export async function computeIdSecret(
  cccd: bigint | string | number,
  salt: bigint | string | number,
): Promise<bigint> {
  return poseidonHash([BigInt(cccd), BigInt(salt)]);
}

export async function computeLeaf(
  idSecret: bigint | string | number,
  entitlementCap: bigint | string | number,
  regionCode: bigint | string | number,
): Promise<bigint> {
  return poseidonHash([BigInt(idSecret), BigInt(entitlementCap), BigInt(regionCode)]);
}

export async function computeNullifier(
  idSecret: bigint | string | number,
  campaignId: bigint | string | number,
  roundId: bigint | string | number,
): Promise<bigint> {
  return poseidonHash([BigInt(idSecret), BigInt(campaignId), BigInt(roundId)]);
}

export interface MerkleProofResult {
  root: bigint;
  pathElements: bigint[];
  pathIndices: number[];
}

export async function generateMerkleProof(
  leaves: (bigint | string | number)[] | Map<number, bigint | string | number>,
  index: number,
  depth: number = 16,
): Promise<MerkleProofResult> {
  const treeSize = 1 << depth;
  if (index < 0 || index >= treeSize) {
    throw new Error(`Leaf index ${index} out of bounds for tree depth ${depth} (size ${treeSize})`);
  }

  const leavesMap = new Map<number, bigint>();
  if (Array.isArray(leaves)) {
    for (let i = 0; i < leaves.length; i++) {
      const val = leaves[i];
      if (val !== undefined && val !== 0n && val !== "0") {
        leavesMap.set(i, BigInt(val));
      }
    }
  } else {
    for (const [k, v] of leaves.entries()) {
      if (v !== undefined) {
        leavesMap.set(k, BigInt(v));
      }
    }
  }

  // Precompute zero hashes for sparse Merkle tree
  const zeroHashes: bigint[] = [0n];
  for (let i = 1; i <= depth; i++) {
    const prev = zeroHashes[i - 1];
    if (prev === undefined) {
      throw new Error(`Previous zero hash undefined at level ${i - 1}`);
    }
    zeroHashes[i] = await poseidonHash([prev, prev]);
  }

  let currentNode: bigint = leavesMap.get(index) ?? 0n;
  const pathElements: bigint[] = [];
  const pathIndices: number[] = [];
  let currentIndex = index;

  for (let i = 0; i < depth; i++) {
    const isOdd = (currentIndex & 1) === 1;
    const siblingIndex = isOdd ? currentIndex - 1 : currentIndex + 1;
    const zeroHash = zeroHashes[i];
    if (zeroHash === undefined) {
      throw new Error(`Zero hash not found at level ${i}`);
    }
    const sibling: bigint = leavesMap.get(siblingIndex) ?? zeroHash;

    pathElements.push(sibling);
    pathIndices.push(isOdd ? 1 : 0);

    const left = isOdd ? sibling : currentNode;
    const right = isOdd ? currentNode : sibling;
    currentNode = await poseidonHash([left, right]);
    currentIndex = Math.floor(currentIndex / 2);
  }

  return {
    root: currentNode,
    pathElements,
    pathIndices,
  };
}

export interface DisbursementInputParams {
  cccd: bigint | string | number;
  salt: bigint | string | number;
  entitlementCap: bigint | string | number;
  regionCode: bigint | string | number;
  campaignId: bigint | string | number;
  roundId: bigint | string | number;
  amount: bigint | string | number;
  payout: bigint | string | number;
  evidenceRoot: bigint | string | number;
  leaves: (bigint | string | number)[] | Map<number, bigint | string | number>;
  leafIndex: number;
  depth?: number;
}

export async function generateWitnessInputs(params: DisbursementInputParams) {
  const depth = params.depth ?? 16;
  const idSecret = await computeIdSecret(params.cccd, params.salt);
  const leaf = await computeLeaf(idSecret, params.entitlementCap, params.regionCode);
  const nullifierHash = await computeNullifier(idSecret, params.campaignId, params.roundId);

  const leavesMap = new Map<number, bigint | string | number>();
  if (Array.isArray(params.leaves)) {
    params.leaves.forEach((l, idx) => {
      if (l !== undefined) {
        leavesMap.set(idx, l);
      }
    });
  } else {
    for (const [k, v] of params.leaves.entries()) {
      if (v !== undefined) {
        leavesMap.set(k, v);
      }
    }
  }
  leavesMap.set(params.leafIndex, leaf);

  const proof = await generateMerkleProof(leavesMap, params.leafIndex, depth);

  const p = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
  const evidenceRootF = BigInt(params.evidenceRoot) % p;

  return {
    root: proof.root.toString(),
    nullifierHash: nullifierHash.toString(),
    campaignId: BigInt(params.campaignId).toString(),
    roundId: BigInt(params.roundId).toString(),
    amount: BigInt(params.amount).toString(),
    payout: BigInt(params.payout).toString(),
    evidenceRootF: evidenceRootF.toString(),
    cccdField: BigInt(params.cccd).toString(),
    salt: BigInt(params.salt).toString(),
    entitlementCap: BigInt(params.entitlementCap).toString(),
    regionCode: BigInt(params.regionCode).toString(),
    pathElements: proof.pathElements.map((x) => x.toString()),
    pathIndices: proof.pathIndices.map((x) => x.toString()),
  };
}
