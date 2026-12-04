import { keccak256 } from "viem";
import { type CanonicalInput, canonicalJson } from "./canonical-json.js";

/** keccak256 của dạng canonical. Kết quả `0x` + 64 hex, khớp `keccak256(bytes)` trên Solidity. */
export function contentHash(value: CanonicalInput): `0x${string}` {
  return keccak256(new TextEncoder().encode(canonicalJson(value)));
}
