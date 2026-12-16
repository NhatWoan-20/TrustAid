/** ABI rút gọn của BeneficiaryRegistry (chỉ các hàm đọc dùng trên trang công khai), cắt từ packages/shared/abis/BeneficiaryRegistry.json. */
export const beneficiaryRegistryAbi = [
  {
    inputs: [{ internalType: "uint32", name: "version", type: "uint32" }],
    name: "registryRoots",
    outputs: [{ internalType: "bytes32", name: "", type: "bytes32" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [
      { internalType: "uint32", name: "version", type: "uint32" },
      { internalType: "bytes32", name: "root", type: "bytes32" },
    ],
    name: "isRootValid",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint32", name: "", type: "uint32" }],
    name: "revokedRoots",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
] as const;
