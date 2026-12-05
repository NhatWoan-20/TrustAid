// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockVND
 * @dev ERC20 token với decimals = 0, dùng cho testing local/testnet
 * Có faucet với cooldown và cap
 */
contract MockVND is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 1_000_000_000; // 1 tỷ VND
    uint256 public constant FAUCET_COOLDOWN = 86400; // 24h
    uint256 public constant FAUCET_CAP = 1_000_000_000_000; // 1 nghìn tỷ VND total

    mapping(address => uint256) public lastFaucetTime;
    uint256 public totalFaucetMinted;

    constructor() ERC20("Mock VND", "MVND") Ownable(msg.sender) {
        _mint(msg.sender, 10_000_000_000_000); // 10 nghìn tỷ VND cho deployer
    }

    function decimals() public view override returns (uint8) {
        return 0;
    }

    function faucet() external {
        require(block.timestamp >= lastFaucetTime[msg.sender] + FAUCET_COOLDOWN, "CooldownActive");
        require(totalFaucetMinted + FAUCET_AMOUNT <= FAUCET_CAP, "FaucetCapExceeded");

        lastFaucetTime[msg.sender] = block.timestamp;
        totalFaucetMinted += FAUCET_AMOUNT;
        _mint(msg.sender, FAUCET_AMOUNT);
    }

    // Helper cho testing - mint arbitrary amount
    function testMint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}