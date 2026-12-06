import { poseidonHash, generateMerkleProof } from "@relief/shared";
import { keccak256, encodePacked } from "viem";

export class PoseidonMerkleTree {
  private depth: number;
  private leaves: Map<number, bigint> = new Map();

  constructor(depth = 16) {
    this.depth = depth;
  }

  async insert(index: number, leaf: bigint | string) {
    this.leaves.set(index, BigInt(leaf));
  }

  async getProof(index: number) {
    return generateMerkleProof(this.leaves, index, this.depth);
  }
}

// Keccak sorted-pair tree matching OpenZeppelin MerkleProof.sol
export function hashSortedPair(a: `0x${string}`, b: `0x${string}`): `0x${string}` {
  const aBig = BigInt(a);
  const bBig = BigInt(b);
  const [left, right] = aBig <= bBig ? [a, b] : [b, a];
  return keccak256(encodePacked(["bytes32", "bytes32"], [left, right]));
}

export function computeKeccakMerkleRoot(leaves: `0x${string}`[]): `0x${string}` {
  if (leaves.length === 0)
    return "0x0000000000000000000000000000000000000000000000000000000000000000";
  let layer: `0x${string}`[] = [...leaves];
  while (layer.length > 1) {
    const nextLayer: `0x${string}`[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      if (i + 1 < layer.length) {
        const item = layer[i];
        const nextItem = layer[i + 1];
        if (item && nextItem) {
          nextLayer.push(hashSortedPair(item, nextItem));
        }
      } else {
        const item = layer[i];
        if (item) {
          nextLayer.push(item);
        }
      }
    }
    layer = nextLayer;
  }
  const root = layer[0];
  if (!root) {
    throw new Error("Failed to compute Keccak Merkle root");
  }
  return root;
}
