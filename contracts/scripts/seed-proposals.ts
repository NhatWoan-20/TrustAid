import { ethers } from "ethers";

const RPC = process.env.SEEDER_RPC_URL ?? "http://127.0.0.1:8545";
const VAULT = process.env.SEEDER_VAULT_ADDRESS ?? "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9";
const PRIVATE_KEY: string = process.env.SEEDER_PRIVATE_KEY ?? "";

if (!PRIVATE_KEY) {
  throw new Error("SEEDER_PRIVATE_KEY env var is required (never commit a real key)");
}

const ABI = [
  "function createProposal(uint8 pType, bytes calldata payload, bytes32 evidenceRoot, string calldata metadataURI) external returns (uint64)",
  "function proposalCount() view returns (uint64)",
];

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
  const vault = new ethers.Contract(VAULT, ABI, wallet) as unknown as {
    createProposal: (
      pType: number,
      payload: Uint8Array,
      evidenceRoot: Uint8Array,
      metadataURI: string,
      overrides?: ethers.Overrides,
    ) => Promise<{ wait: () => Promise<ethers.TransactionReceipt | null> }>;
    proposalCount: () => Promise<bigint>;
  };

  const metadata = [
    "ipfs://Qmseed1-disburse-food-aid",
    "ipfs://Qmseed2-set-registry-root",
    "ipfs://Qmseed3-add-signer",
  ];

  // Dùng pending nonce để tự tăng giữa các tx gửi liền nhau trên chain automining.
  let nonce = await provider.getTransactionCount(wallet.address, "pending");
  for (let i = 0; i < metadata.length; i++) {
    // pType = 1 (SET_REGISTRY_ROOT): _getTier không decode payload → tránh revert
    // do payload sai cấu trúc DisbursePayload khi pType = DISBURSE.
    const tx = await vault.createProposal(
      1,
      ethers.randomBytes(0),
      ethers.randomBytes(32),
      metadata[i]!,
      { nonce },
    );
    nonce++;
    const receipt = await tx.wait();
    // eslint-disable-next-line no-console
    console.log(
      `Created proposal #${i + 1} (pType=SET_REGISTRY_ROOT) in block ${receipt?.blockNumber}`,
    );
  }

  const count = await vault.proposalCount();
  // eslint-disable-next-line no-console
  console.log(`Total proposals: ${count}`);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
