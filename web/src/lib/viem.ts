import { createPublicClient, createWalletClient, http, type PublicClient } from "viem";
import { foundry, sepolia } from "viem/chains";
import { wagmiConfig } from "@/lib/wagmi";

/** Viem clients cấu hình theo chain đang chạy (Hardhat local 31337 / Sepolia 11155111). */

const CHAIN_RPC: Record<number, string> = {
  [foundry.id]: "http://127.0.0.1:8545",
  [sepolia.id]: process.env.NEXT_PUBLIC_SEPOLIA_RPC ?? "",
};

/** Tạo publicClient (doc-only, không cần ví) theo chainId. */
export function createClientByChainId(chainId: number): PublicClient {
  return createPublicClient({
    chain: chainId === foundry.id ? foundry : sepolia,
    transport: http(CHAIN_RPC[chainId]),
  });
}

/** Default publicClient (local Hardhat). */
export const publicClient: PublicClient = createClientByChainId(foundry.id);
