// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { AccessControlEnumerable } from "@openzeppelin/contracts/access/extensions/AccessControlEnumerable.sol";

/**
 * @title AuditAnchor
 * @dev Neo (đánh dấu) Merkle root của audit-log / báo cáo vào on-chain.
 * Chỉ GUARDIAN và PROPOSER được gọi `anchor`. Mỗi anchor emit event để
 * dashboard/indexer dựng lại chuỗi báo cáo công khai.
 *
 * Giải pháp "tuỳ chọn" theo docs/02 §1 — có thể gộp vào Vault sau này.
 */
contract AuditAnchor is AccessControlEnumerable {
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");
    bytes32 public constant PROPOSER_ROLE = keccak256("PROPOSER_ROLE");

    // mapping(kind → latest root)
    mapping(string => bytes32) public latestAnchor;
    // Danh sách toàn bộ anchor theo thứ tự thời gian
    bytes32[] public anchors;
    uint256 public anchorCount;

    event AnchorPosted(string indexed kind, bytes32 indexed root, address indexed by, uint64 at);

    constructor(address[] memory _initialGuardians, address[] memory _initialProposers) {
        for (uint256 i = 0; i < _initialGuardians.length; i++) {
            _grantRole(GUARDIAN_ROLE, _initialGuardians[i]);
        }
        for (uint256 i = 0; i < _initialProposers.length; i++) {
            _grantRole(PROPOSER_ROLE, _initialProposers[i]);
        }
    }

    /**
     * @dev Neo Merkle root audit-log/báo cáo. Chỉ GUARDIAN / PROPOSER.
     * @param _kind Loại báo cáo (ví dụ "audit-log", "monthly-report").
     * @param _root Merkle root của gói báo cáo.
     */
    function anchor(bytes32 _root, string memory _kind)
        external
    {
        require(
            hasRole(GUARDIAN_ROLE, msg.sender) || hasRole(PROPOSER_ROLE, msg.sender),
            "NotAuthorized"
        );

        latestAnchor[_kind] = _root;
        anchors.push(_root);
        anchorCount++;

        emit AnchorPosted(_kind, _root, msg.sender, uint64(block.timestamp));
    }

    /**
     * @dev Xem anchor mới nhất của một loại báo cáo.
     */
    function getLatestAnchor(string memory _kind) external view returns (bytes32) {
        return latestAnchor[_kind];
    }

    /**
     * @dev Xem toàn bộ anchor đã đăng.
     */
    function getAnchors() external view returns (bytes32[] memory) {
        return anchors;
    }
}
