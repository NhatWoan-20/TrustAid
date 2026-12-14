// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @dev Mock Groth16 verifier for testing. Always returns true.
 * Chỉ dùng trong test, không dùng trong production.
 */
contract MockGroth16Verifier {
    function verifyProof(
        uint256[2] calldata,
        uint256[2][2] calldata,
        uint256[2] calldata,
        uint256[7] calldata
    ) external pure returns (bool) {
        return true;
    }
}
