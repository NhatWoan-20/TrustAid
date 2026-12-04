/** MockVND không có đơn vị nhỏ hơn đồng (docs/01, ADR A5). */
export const MOCKVND_DECIMALS = 0;

export const CHAIN_IDS = {
  /** Hardhat local node. */
  local: 31337,
  /** Sepolia — chỉ dùng cho demo, không mainnet. */
  sepolia: 11155111,
} as const;

/** Domain EIP-712 dùng chung cho mọi chữ ký phê duyệt chi. */
export const EIP712_DOMAIN_NAME = "ReliefFundTransparency";
export const EIP712_DOMAIN_VERSION = "1";
