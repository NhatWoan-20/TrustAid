"use client";

import {
  QueryClient,
  QueryClientProvider as TanStackQueryClientProvider,
} from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

/** Wrapper cung cấp TanStack Query Client cho toàn bộ app (wagmi v2 cần nó cho useWalletClient/useAccount). */
export function QueryClientProvider({ children }: { children: React.ReactNode }) {
  return <TanStackQueryClientProvider client={queryClient}>{children}</TanStackQueryClientProvider>;
}
