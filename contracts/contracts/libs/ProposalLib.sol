// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ProposalLib
 * @dev Thư viện hỗ trợ hash payload cho các loại proposal.
 * ReliefVault tái sử dụng để tính payloadHash (thứ signer ký theo EIP-712
 * `Approve`): keccak256(abi.encode(pType, payload)).
 */
library ProposalLib {
    /**
     * @dev Hash payload của proposal: keccak256(abi.encode(pType, payload)).
     */
    function hashPayload(uint8 pType, bytes calldata payload)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(pType, payload));
    }
}
