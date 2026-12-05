// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title BeneficiaryRegistry
 * @dev Manages beneficiary merkle roots for ZK selective disclosure proofs in Relief Fund Transparency.
 */
contract BeneficiaryRegistry {
    // ==================== State Variables ====================
    address public immutable vault;

    // version => merkle root
    mapping(uint32 => bytes32) public registryRoots;
    // version => revoked status
    mapping(uint32 => bool) public revokedRoots;

    // ==================== Events ====================
    event RegistryRootSet(uint32 indexed version, bytes32 root);
    event RegistryRootRevoked(uint32 indexed version);

    // ==================== Constructor ====================
    constructor(address _vault) {
        require(_vault != address(0), "ZeroAddress");
        vault = _vault;
    }

    // ==================== External Functions ====================

    /**
     * @dev Set or update registry root for a version. Can only be called by Vault.
     */
    function setRegistryRoot(uint32 version, bytes32 root) external {
        require(msg.sender == vault, "NotVault");
        require(root != bytes32(0), "ZeroRoot");
        registryRoots[version] = root;
        revokedRoots[version] = false;
        emit RegistryRootSet(version, root);
    }

    /**
     * @dev Revoke a registry root by version. Can only be called by Vault.
     */
    function revokeRegistryRoot(uint32 version) external {
        require(msg.sender == vault, "NotVault");
        require(registryRoots[version] != bytes32(0), "RootNotExists");
        revokedRoots[version] = true;
        emit RegistryRootRevoked(version);
    }

    // ==================== View Functions ====================

    /**
     * @dev Check if a given version and root is valid (matches stored root and not revoked).
     */
    function isRootValid(uint32 version, bytes32 root) external view returns (bool) {
        bytes32 storedRoot = registryRoots[version];
        if (storedRoot == bytes32(0)) {
            return false;
        }
        if (revokedRoots[version]) {
            return false;
        }
        return storedRoot == root;
    }
}
