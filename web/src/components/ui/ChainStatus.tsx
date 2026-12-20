"use client";

import { useEffect, useState } from "react";
import { publicClient } from "@/lib/viem";

/** Trạng thái đồng bộ chain: block số, lag. Đọc trực tiếp từ publicClient. */
export function ChainStatus() {
  const [block, setBlock] = useState<number | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let mounted = true;
    publicClient
      .getBlockNumber()
      .then((n) => {
        if (mounted) setBlock(Number(n));
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (error) {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-danger/10 px-2 py-0.5 text-xs text-danger">
        Chuỗi không khả dụng
      </span>
    );
  }
  if (block === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-warn/10 px-2 py-0.5 text-xs text-warn">
        Đồng bộ chuỗi…
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded bg-verified/10 px-2 py-0.5 text-xs text-verified">
      Khối {block.toLocaleString("vi-VN")}
    </span>
  );
}
