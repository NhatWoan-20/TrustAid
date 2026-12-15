"use client";

import { WagmiProvider, createConfig, cookieStorage, createStorage, http } from "wagmi";
import { foundry, sepolia } from "viem/chains";

export const chains = [foundry, sepolia] as const;

export const projectId = process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID ?? "demo-local";

export const wagmiConfig = createConfig({
  chains,
  transports: {
    [foundry.id]: http("http://127.0.0.1:8545"),
    [sepolia.id]: http(process.env.NEXT_PUBLIC_SEPOLIA_RPC ?? ""),
  },
  storage: createStorage({
    storage: cookieStorage,
  }),
});

export function Wagmi({ children }: { children: React.ReactNode }) {
  return <WagmiProvider config={wagmiConfig}>{children}</WagmiProvider>;
}
