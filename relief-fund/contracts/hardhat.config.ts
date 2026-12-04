import { configVariable, defineConfig } from "hardhat/config";
import hardhatToolbox from "@nomicfoundation/hardhat-toolbox-mocha-ethers";

/**
 * Hardhat 3. Gas reporter và coverage đã tích hợp sẵn trong toolbox
 * (`hardhat test --gas-stats`, `hardhat test --coverage`), không cần plugin riêng.
 * Xem docs/adr/0001-stack.md.
 */
export default defineConfig({
  plugins: [hardhatToolbox],
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    hardhat: { type: "edr-simulated", chainId: 31337 },
    localhost: { type: "http", url: "http://127.0.0.1:8545", chainId: 31337 },
    sepolia: {
      type: "http",
      url: configVariable("SEPOLIA_RPC_URL"),
      chainId: 11155111,
      accounts: [configVariable("DEPLOYER_PRIVATE_KEY")],
    },
  },
});
