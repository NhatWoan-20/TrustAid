"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { Button } from "@/components/ui/Button";

/** Kết nối ví wagmi/viem, role-aware (không hard-code role). */
export function ConnectGate({
  onConnect,
  onDisconnect,
}: {
  onConnect?: () => void;
  onDisconnect?: () => void;
}) {
  const { address, isConnected, isReconnecting } = useAccount();
  const { connect, connectors, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const connector = connectors[0];

  const handleConnect = async () => {
    if (!connector) return;
    await connect({ connector });
    onConnect?.();
  };

  const handleDisconnect = async () => {
    await disconnect();
    onDisconnect?.();
  };

  if (!isConnected) {
    return (
      <Button
        onClick={handleConnect}
        disabled={isPending || isReconnecting || !connector}
        className="w-full"
      >
        {isPending || isReconnecting ? "Đang kết nối…" : "Kết nối ví"}
      </Button>
    );
  }

  return (
    <Button variant="outline" onClick={handleDisconnect} className="w-full">
      {address} · Ngắt kết nối
    </Button>
  );
}
