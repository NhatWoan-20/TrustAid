/**
 * Kịch bản deploy Phase 1 (SR-08, docs/02 §10).
 *
 * `DEPLOY_PROFILE=demo|prod npx hardhat run scripts/deploy.ts --network <chain>`
 *
 * Luồng:
 *   1. Lấy nonce của deployer, dự đoán địa chỉ 4 hợp đồng (MockVND, Verifier, Registry, Vault)
 *   2. Deploy MockVND → Verifier → Registry(vault=predictedVault) → Vault(registry=actualRegistry, ...)
 *   3. `registry.setVault(vault)` — Registry đã biết vault từ constructor (immutable), bước này là assertion
 *   4. Deployer `renounceRole` mọi quyền (không ai giữ admin EOA)
 *   5. Post-deploy assertions (SR-08)
 *   6. Ghi `deployments/<chain>.json` + sinh ABI vào `packages/shared/abis/`
 */

import hre from "hardhat";
import { ethers } from "ethers";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";

const __dirname = join(fileURLToPath(import.meta.url), "..");

type Profile = "demo" | "prod";

interface ProfileConfig {
  profile: Profile;
  thresholdTable: Record<number, { signers: number; delay: number }>;
  abis: { name: string; contractName: string }[];
}

// Cấu hình theo profile (tuân theo docs/02 §5 tier table).
const PROFILES: Record<Profile, ProfileConfig> = {
  demo: {
    profile: "demo",
    thresholdTable: {
      1: { signers: 3, delay: 60 }, // T1 ≤200tr, 3/5, 60s
      2: { signers: 4, delay: 120 }, // T2 ≤1tr, 4/5, 120s
      3: { signers: 5, delay: 180 }, // T3 >1tr, 5/5, 180s
    },
    abis: [
      { name: "ReliefVault", contractName: "ReliefVault" },
      { name: "MockVND", contractName: "MockVND" },
      { name: "BeneficiaryRegistry", contractName: "BeneficiaryRegistry" },
      { name: "Groth16Verifier", contractName: "Groth16Verifier" },
    ],
  },
  prod: {
    profile: "prod",
    thresholdTable: {
      1: { signers: 3, delay: 3600 }, // 1h
      2: { signers: 4, delay: 43200 }, // 12h
      3: { signers: 5, delay: 172800 }, // 48h
    },
    abis: [
      { name: "ReliefVault", contractName: "ReliefVault" },
      { name: "MockVND", contractName: "MockVND" },
      { name: "BeneficiaryRegistry", contractName: "BeneficiaryRegistry" },
      { name: "Groth16Verifier", contractName: "EligibilityVerifier" },
    ],
  },
};

function deploymentPath(chainName: string): string {
  return join(__dirname, "..", "deployments", `${chainName}.json`);
}

function abisDir(): string {
  return join(__dirname, "..", "..", "packages", "shared", "abis");
}

function loadExistingDeployments(chainName: string): Record<string, unknown> {
  const p = deploymentPath(chainName);
  if (!existsSync(p)) return {};
  return JSON.parse(readFileSync(p, "utf8"));
}

// Map contract name → {artifact subdirectory, .sol file name} (core/mocks/zk)
function contractPathParts(contractName: string): { dir: string; solFile: string } {
  const parts: Record<string, { dir: string; solFile: string }> = {
    MockVND: { dir: "mocks", solFile: "MockVND.sol" },
    MockGroth16Verifier: { dir: "mocks", solFile: "MockGroth16Verifier.sol" },
    BeneficiaryRegistry: { dir: "core", solFile: "BeneficiaryRegistry.sol" },
    ReliefVault: { dir: "core", solFile: "ReliefVault.sol" },
    Groth16Verifier: { dir: "zk", solFile: "EligibilityVerifier.sol" },
    EligibilityVerifier: { dir: "zk", solFile: "EligibilityVerifier.sol" },
  };
  const p = parts[contractName];
  if (!p) {
    throw new Error(`Unknown contract: ${contractName}`);
  }
  return p as { dir: string; solFile: string };
}

function artifactPath(contractName: string): string {
  const { dir, solFile } = contractPathParts(contractName);
  return join(__dirname, "..", "artifacts", "contracts", dir, solFile, `${contractName}.json`);
}

function readArtifact(contractName: string): Record<string, unknown> {
  const p = artifactPath(contractName);
  if (!existsSync(p)) {
    throw new Error(`Artifact not found: ${p}. Run 'npm run build' first.`);
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

async function main(): Promise<void> {
  const profile = (process.env.DEPLOY_PROFILE ?? "") as Profile;
  if (!profile || !(profile in PROFILES)) {
    throw new Error(
      "Usage: DEPLOY_PROFILE=demo|prod npx hardhat run scripts/deploy.ts --network <chain>",
    );
  }

  const cfg = PROFILES[profile];
  const chainName = String((hre.network as unknown as { name?: unknown }).name ?? "localhost");
  // Kết nối trực tiếp tới hardhat node đang chạy (localhost → 127.0.0.1:8545)
  const rpcUrl =
    chainName === "localhost"
      ? "http://127.0.0.1:8545"
      : String(
          ((hre.network as unknown as { config?: { url?: unknown } }).config as { url?: unknown })
            ?.url ?? "",
        );
  if (!rpcUrl) throw new Error(`No RPC URL for network ${chainName}`);
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);
  const signers = await provider.listAccounts();
  const deployerSigner = signers[0] as ethers.Signer;
  const deployer = await deployerSigner.getAddress();

  // eslint-disable-next-line no-console
  console.log(
    `[deploy] profile=${profile} chain=${chainName} (chainId=${chainId}) deployer=${deployer}`,
  );

  // =====================================================================
  // 1. Lấy nonce TRƯỚC khi deploy bất kỳ hợp đồng nào, dự đoán tất cả địa chỉ
  // =====================================================================
  const initialNonce = await provider.getTransactionCount(deployer);
  const predictedMockVND = ethers.getCreateAddress({ from: deployer, nonce: initialNonce });
  const predictedVerifier = ethers.getCreateAddress({ from: deployer, nonce: initialNonce + 1 });
  // Circular dependency: Registry needs Vault address (immutable), Vault needs Registry address.
  // Dự đoán cả hai trước, sau đó deploy theo thứ tự.
  const predictedRegistry = ethers.getCreateAddress({ from: deployer, nonce: initialNonce + 2 });
  const predictedVault = ethers.getCreateAddress({ from: deployer, nonce: initialNonce + 3 });

  // eslint-disable-next-line no-console
  console.log(`[deploy] predictedMockVND=${predictedMockVND}`);
  // eslint-disable-next-line no-console
  console.log(`[deploy] predictedVerifier=${predictedVerifier}`);
  // eslint-disable-next-line no-console
  console.log(`[deploy] predictedRegistry=${predictedRegistry}`);
  // eslint-disable-next-line no-console
  console.log(`[deploy] predictedVault=${predictedVault}`);

  // =====================================================================
  // 2. Deploy MockVND → Verifier → Registry → Vault (deterministic nonces)
  // =====================================================================
  const deployContract = async (
    contractName: string,
    constructorArgs: unknown[] = [],
  ): Promise<{ address: string; txHash: string }> => {
    const artifact = readArtifact(contractName);
    const factory = new ethers.ContractFactory(
      artifact.abi as ethers.InterfaceAbi,
      artifact.bytecode as string,
      deployerSigner,
    );
    const contract = await factory.deploy(...constructorArgs);
    await contract.waitForDeployment();
    const address = contract.target as string;
    const txHash = contract.deploymentTransaction()?.hash;
    return { address, txHash: txHash ?? "" };
  };

  const mockVND = await deployContract("MockVND"); // nonce
  // eslint-disable-next-line no-console
  console.log(`[deploy] MockVND: ${mockVND.address}`);

  const verifier = await deployContract("Groth16Verifier"); // nonce + 1
  // eslint-disable-next-line no-console
  console.log(`[deploy] Groth16Verifier (EligibilityVerifier): ${verifier.address}`);

  // Registry constructor cần Vault address (immutable) — dùng predictedVault
  const registry = await deployContract("BeneficiaryRegistry", [predictedVault]); // nonce + 2
  // eslint-disable-next-line no-console
  console.log(`[deploy] BeneficiaryRegistry: ${registry.address}`);

  // Lấy signer/guardian/auditor từ signers (index 1..5 signer, 6 guardian, 7 auditor)
  const signerAddresses = signers.slice(1, 6).map((a) => a.address);
  const guardianAddress = signers[6]!.address;
  const auditorAddress = signers[7]!.address;
  const orgIds = signerAddresses.map((_, i) => i + 1); // mỗi signer orgId riêng (maxSignersPerOrg = 1)

  const vault = await deployContract("ReliefVault", [
    signerAddresses,
    orgIds,
    [guardianAddress],
    [auditorAddress],
    mockVND.address,
    registry.address,
    verifier.address,
    profile === "demo" ? 0 : 1, // profile: 0=demo, 1=prod
  ]); // nonce + 3
  // eslint-disable-next-line no-console
  console.log(`[deploy] ReliefVault: ${vault.address}`);

  // Xác thực địa chỉ dự đoán khớp
  if (mockVND.address.toLowerCase() !== predictedMockVND.toLowerCase()) {
    throw new Error(
      `MockVND address mismatch: actual=${mockVND.address} predicted=${predictedMockVND}`,
    );
  }
  if (verifier.address.toLowerCase() !== predictedVerifier.toLowerCase()) {
    throw new Error(
      `Verifier address mismatch: actual=${verifier.address} predicted=${predictedVerifier}`,
    );
  }
  if (registry.address.toLowerCase() !== predictedRegistry.toLowerCase()) {
    throw new Error(
      `Registry address mismatch: actual=${registry.address} predicted=${predictedRegistry}`,
    );
  }
  if (vault.address.toLowerCase() !== predictedVault.toLowerCase()) {
    throw new Error(`Vault address mismatch: actual=${vault.address} predicted=${predictedVault}`);
  }

  // =====================================================================
  // 3. registry.setVault(vault) — assertion: Registry đã biết vault từ constructor
  // =====================================================================
  const registryAbi = readArtifact("BeneficiaryRegistry").abi as ethers.InterfaceAbi;
  const registryContract = new ethers.Contract(
    registry.address,
    registryAbi,
    deployerSigner,
  ) as unknown as { vault: () => Promise<string> };
  const registryVault = await registryContract.vault();
  if (registryVault.toLowerCase() !== vault.address.toLowerCase()) {
    throw new Error(
      `SR-08 violation: registry.vault=${registryVault} != vault.address=${vault.address}`,
    );
  }
  // eslint-disable-next-line no-console
  console.log(`[deploy] registry.vault = ${registryVault} (matches Vault)`);

  // =====================================================================
  // 4. Deployer renounceRole mọi quyền (không ai giữ admin EOA)
  // =====================================================================
  const vaultAbi = readArtifact("ReliefVault").abi as ethers.InterfaceAbi;
  const vaultContract = new ethers.Contract(vault.address, vaultAbi, deployerSigner) as unknown as {
    DEFAULT_ADMIN_ROLE: () => Promise<string>;
    SIGNER_ROLE: () => Promise<string>;
    GUARDIAN_ROLE: () => Promise<string>;
    AUDITOR_ROLE: () => Promise<string>;
    PROPOSER_ROLE: () => Promise<string>;
    hasRole: (role: string, account: string) => Promise<boolean>;
    renounceRole: (role: string, account: string) => Promise<{ wait: () => Promise<void> }>;
    grantRole: (role: string, account: string) => Promise<{ wait: () => Promise<void> }>;
    getActiveSignersCount: () => Promise<bigint>;
    verifier: () => Promise<string>;
  };
  const roles = [
    await vaultContract.DEFAULT_ADMIN_ROLE(),
    await vaultContract.SIGNER_ROLE(),
    await vaultContract.GUARDIAN_ROLE(),
    await vaultContract.AUDITOR_ROLE(),
    await vaultContract.PROPOSER_ROLE(),
  ];

  // PROPOSER_ROLE chưa được constructor grant cho ai → phải grant cho một signer
  // trước khi deployer renounce hết quyền, nếu không hệ thống sẽ kẹt (ai cũng không tạo proposal được).
  const PROPOSER_ROLE_BYTES = roles[4]!;
  if (!(await vaultContract.hasRole(PROPOSER_ROLE_BYTES, signerAddresses[0]!))) {
    const tx = await vaultContract.grantRole(PROPOSER_ROLE_BYTES, signerAddresses[0]!);
    await tx.wait();
    // eslint-disable-next-line no-console
    console.log(`[deploy] grantRole PROPOSER_ROLE → ${signerAddresses[0]}`);
  }

  for (const role of roles) {
    if (await vaultContract.hasRole(role, deployer)) {
      const tx = await vaultContract.renounceRole(role, deployer);
      await tx.wait();
      // eslint-disable-next-line no-console
      console.log(`[deploy] deployer renounceRole ${role}`);
    }
  }

  // =====================================================================
  // 5. Post-deploy assertions (SR-08)
  // =====================================================================
  // 5a. Deployer không còn bất kỳ role nào
  for (const role of roles) {
    if (await vaultContract.hasRole(role, deployer)) {
      throw new Error(`SR-08 violation: deployer still holds role ${role}`);
    }
  }

  // 5b. Admin = Vault (tự quản trị qua proposal)
  if (!(await vaultContract.hasRole(await vaultContract.DEFAULT_ADMIN_ROLE(), vault.address))) {
    throw new Error("SR-08 violation: Vault is not DEFAULT_ADMIN_ROLE");
  }

  // 5c. Số signer đúng cấu hình (5)
  const activeSigners = await vaultContract.getActiveSignersCount();
  if (Number(activeSigners) !== 5) {
    throw new Error(`SR-08 violation: expected 5 active signers, got ${activeSigners}`);
  }

  // 5d. Verifier trỏ đúng
  if ((await vaultContract.verifier()).toLowerCase() !== verifier.address.toLowerCase()) {
    throw new Error("SR-08 violation: verifier address mismatch");
  }

  // 5e. PROPOSER_ROLE được gán cho một signer (không phải deployer) để hệ thống không kẹt
  const proposerHolder = signerAddresses[0]!;
  if (!(await vaultContract.hasRole(PROPOSER_ROLE_BYTES, proposerHolder))) {
    throw new Error(`SR-08 violation: PROPOSER_ROLE not held by signer ${proposerHolder}`);
  }

  // eslint-disable-next-line no-console
  console.log("[deploy] SR-08 post-deploy assertions passed");

  // =====================================================================
  // 6. Ghi deployments/<chain>.json
  // =====================================================================
  const deployments = loadExistingDeployments(chainName);
  const deploymentRecord = {
    profile,
    chainId,
    chainName,
    deployedAt: new Date().toISOString(),
    deployer,
    contracts: {
      MockVND: mockVND.address,
      Groth16Verifier: verifier.address,
      BeneficiaryRegistry: registry.address,
      ReliefVault: vault.address,
    },
    roles: {
      defaultAdmin: vault.address,
      signers: signerAddresses,
      guardian: guardianAddress,
      auditor: auditorAddress,
    },
    thresholdTable: cfg.thresholdTable,
  };
  deployments[profile] = deploymentRecord;

  const deployDir = join(__dirname, "..", "deployments");
  mkdirSync(deployDir, { recursive: true });
  writeFileSync(deploymentPath(chainName), JSON.stringify(deployments, null, 2));
  // eslint-disable-next-line no-console
  console.log(`[deploy] Wrote ${deploymentPath(chainName)}`);

  // =====================================================================
  // 7. Sinh ABI vào packages/shared/abis/
  // =====================================================================
  const abiDir = abisDir();
  mkdirSync(abiDir, { recursive: true });

  for (const { name, contractName } of cfg.abis) {
    const artifact = readArtifact(contractName);
    writeFileSync(join(abiDir, `${name}.json`), JSON.stringify(artifact.abi, null, 2));
    // eslint-disable-next-line no-console
    console.log(`[deploy] Exported ABI: packages/shared/abis/${name}.json`);
  }

  // eslint-disable-next-line no-console
  console.log("[deploy] Done.");
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exitCode = 1;
});
